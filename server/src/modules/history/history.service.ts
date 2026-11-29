import { HealthSample, SampleType } from '../../models/health-sample.model';
import { RawDayBucket } from '../../models/raw-day-bucket.model';
import { AppError } from '../../utilities/app-error';
import { addDays, todayCalendarDay } from '../../utilities/calendar-date';
import { readPath } from '../google-health/archive/raw-archive.sources';
import { GoogleDataPoint } from '../google-health/google-health.client';
import { BASELINE_DAYS, NormalRange, normalRangeFor, OVERVIEW_TYPES } from '../metrics/metrics.service';

const MILLISECONDS_PER_SECOND = 1000;
/** A workout's recovery curve: heart rate keeps falling for minutes after the effort. */
const WORKOUT_RECOVERY_TAIL_MS = 5 * 60 * 1000;
const RECOVERY_WINDOW_MS = 60 * 1000;
/** A sample this close to the 60 s mark still counts as "after 60 s". */
const RECOVERY_TOLERANCE_MS = 10 * 1000;
const MAX_TREND_DAYS = 730;
const DEFAULT_WORKOUT_LIMIT = 500;
const MAX_WORKOUT_LIMIT = 1000;
/**
 * Auto-detected workouts often end minutes after the effort did. A recovery
 * value only means something if the heart rate at the marked end was still
 * near the workout's peak; otherwise none is shown (concept §5.6).
 */
const MIN_END_SHARE_OF_PEAK = 0.85;
const MILLIMETERS_PER_METER = 1000;

// ---------- small readers for Google's point shapes ----------

const asNumber = (value: unknown): number | null => {
    const parsed = typeof value === 'string' ? Number(value) : value;
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
};

const asTime = (value: unknown): number | null => (typeof value === 'string' ? new Date(value).getTime() : null);

const readBuckets = async (userId: string, source: string, days: string[]): Promise<GoogleDataPoint[]> => {
    const buckets = await RawDayBucket.find({ userId, source, day: { $in: days } }).select('points').lean();
    return buckets.flatMap((bucket) => bucket.points as GoogleDataPoint[]);
};

// ---------- trends ----------

export interface TrendPoint {
    day: string;
    value: number;
}

export interface TrendBandPoint {
    day: string;
    low: number;
    high: number;
}

export interface MetricTrend {
    type: SampleType;
    unit: string | null;
    points: TrendPoint[];
    /** For each day, the normal range of the 60 days before it. */
    band: TrendBandPoint[];
}

const bandFor = (type: SampleType, points: TrendPoint[], fromDay: string): TrendBandPoint[] => {
    const band: TrendBandPoint[] = [];
    for (let index = 0; index < points.length; index += 1) {
        const { day } = points[index];
        if (day < fromDay) {
            continue;
        }
        const windowStart = addDays(day, -BASELINE_DAYS);
        const baseline = points.filter((point) => point.day >= windowStart && point.day < day).map((point) => point.value);
        const range: NormalRange | null = normalRangeFor(type, baseline);
        if (range) {
            band.push({ day, low: range.low, high: range.high });
        }
    }
    return band;
};

export const getTrends = async (userId: string, days: number): Promise<MetricTrend[]> => {
    const span = Math.min(Math.max(days, 7), MAX_TREND_DAYS);
    const fromDay = addDays(todayCalendarDay(), -span);
    const baselineStart = addDays(fromDay, -BASELINE_DAYS);
    const samples = await HealthSample.find({ userId, type: { $in: OVERVIEW_TYPES }, day: { $gte: baselineStart } })
        .sort({ day: 1 })
        .select('type day value unit')
        .lean();

    return OVERVIEW_TYPES.map((type) => {
        const ofType = samples.filter((sample) => sample.type === type);
        const all = ofType.map((sample) => ({ day: sample.day, value: sample.value }));
        return {
            type,
            unit: ofType[0]?.unit ?? null,
            points: all.filter((point) => point.day >= fromDay),
            band: bandFor(type, all, fromDay)
        };
    });
};

// ---------- workouts ----------

export interface WorkoutSummary {
    id: string;
    day: string;
    exerciseType: string;
    displayName: string | null;
    startTime: string;
    endTime: string;
    durationSeconds: number;
    averageHeartRate: number | null;
    calories: number | null;
    distanceMeters: number | null;
    sourceName: string | null;
}

export interface WorkoutDetail extends WorkoutSummary {
    heartRate: { t: number; bpm: number }[];
    maxHeartRate: number | null;
    heartRateRecovery: { heartRateAtEnd: number; heartRateAfter60s: number; drop: number } | null;
}

const workoutId = (point: GoogleDataPoint): string => String(point.name ?? '').split('/').pop() ?? '';

const toWorkoutSummary = (point: GoogleDataPoint, day: string): WorkoutSummary | null => {
    const exercise = point.exercise as Record<string, unknown> | undefined;
    const start = readPath(exercise, 'interval.startTime');
    const end = readPath(exercise, 'interval.endTime');
    if (!exercise || typeof start !== 'string' || typeof end !== 'string') {
        return null;
    }
    const activeSeconds = asNumber(String(exercise.activeDuration ?? '').replace('s', ''));
    const distanceMillimeters = asNumber(readPath(exercise, 'metricsSummary.distanceMillimeters'));
    return {
        id: workoutId(point),
        day,
        exerciseType: String(exercise.exerciseType ?? 'OTHER'),
        displayName: typeof exercise.displayName === 'string' ? exercise.displayName : null,
        startTime: start,
        endTime: end,
        durationSeconds: Math.round(activeSeconds ?? (asTime(end)! - asTime(start)!) / MILLISECONDS_PER_SECOND),
        averageHeartRate: asNumber(readPath(exercise, 'metricsSummary.averageHeartRateBeatsPerMinute')),
        calories: asNumber(readPath(exercise, 'metricsSummary.caloriesKcal')),
        distanceMeters: distanceMillimeters === null ? null : distanceMillimeters / MILLIMETERS_PER_METER,
        sourceName:
            (readPath(point, 'dataSource.device.displayName') as string | undefined) ??
            (readPath(point, 'dataSource.device.manufacturer') as string | undefined) ??
            null
    };
};

const listWorkoutBuckets = (userId: string, query: Record<string, unknown> = {}) =>
    RawDayBucket.find({ userId, source: 'exercise', ...query }).sort({ day: -1 }).select('day points').lean();

export const listWorkouts = async (userId: string, limit = DEFAULT_WORKOUT_LIMIT): Promise<WorkoutSummary[]> => {
    const buckets = await listWorkoutBuckets(userId);
    const workouts = buckets.flatMap((bucket) =>
        (bucket.points as GoogleDataPoint[])
            .map((point) => toWorkoutSummary(point, bucket.day))
            .filter((workout): workout is WorkoutSummary => workout !== null)
    );
    return workouts
        .sort((left, right) => right.startTime.localeCompare(left.startTime))
        .slice(0, Math.min(limit, MAX_WORKOUT_LIMIT));
};

const nearestBefore = (samples: { t: number; bpm: number }[], time: number) =>
    [...samples].reverse().find((sample) => sample.t <= time) ?? null;

const nearestTo = (samples: { t: number; bpm: number }[], time: number) =>
    samples.reduce<{ t: number; bpm: number } | null>(
        (best, sample) => (!best || Math.abs(sample.t - time) < Math.abs(best.t - time) ? sample : best),
        null
    );

export const getWorkout = async (userId: string, id: string): Promise<WorkoutDetail> => {
    const buckets = await listWorkoutBuckets(userId);
    let summary: WorkoutSummary | null = null;
    for (const bucket of buckets) {
        const point = (bucket.points as GoogleDataPoint[]).find((candidate) => workoutId(candidate) === id);
        if (point) {
            summary = toWorkoutSummary(point, bucket.day);
            break;
        }
    }
    if (!summary) {
        throw new AppError('history.workoutNotFound', 404);
    }
    const start = new Date(summary.startTime).getTime();
    const end = new Date(summary.endTime).getTime();
    const samples = (await readBuckets(userId, 'heart-rate-exercise', [summary.day, addDays(summary.day, 1)]))
        .map((point) => ({
            t: asTime(readPath(point, 'heartRate.sampleTime.physicalTime')),
            bpm: asNumber(readPath(point, 'heartRate.beatsPerMinute'))
        }))
        .filter((sample): sample is { t: number; bpm: number } => sample.t !== null && sample.bpm !== null)
        .filter((sample) => sample.t >= start && sample.t <= end + WORKOUT_RECOVERY_TAIL_MS)
        .sort((left, right) => left.t - right.t);

    const duringWorkout = samples.filter((sample) => sample.t <= end).map((sample) => sample.bpm);
    const maxHeartRate = duringWorkout.length > 0 ? Math.max(...duringWorkout) : null;
    const atEnd = nearestBefore(samples, end);
    const after60s = nearestTo(samples, end + RECOVERY_WINDOW_MS);
    const hasRecovery =
        atEnd &&
        after60s &&
        maxHeartRate !== null &&
        atEnd.bpm >= maxHeartRate * MIN_END_SHARE_OF_PEAK &&
        Math.abs(after60s.t - (end + RECOVERY_WINDOW_MS)) <= RECOVERY_TOLERANCE_MS;

    return {
        ...summary,
        heartRate: samples,
        maxHeartRate,
        heartRateRecovery: hasRecovery
            ? { heartRateAtEnd: atEnd.bpm, heartRateAfter60s: after60s.bpm, drop: atEnd.bpm - after60s.bpm }
            : null
    };
};

// ---------- one day ----------

export interface SleepStage {
    type: string;
    start: number;
    end: number;
}

export interface DayView {
    day: string;
    heartRate: { t: number; avg: number; min: number; max: number }[];
    stepsPerHour: { t: number; steps: number }[];
    sleep: {
        start: number;
        end: number;
        minutesAsleep: number | null;
        stages: SleepStage[];
        stageMinutes: { type: string; minutes: number }[];
    } | null;
    oxygenSaturation: { t: number; value: number }[];
    heartRateVariability: { t: number; value: number }[];
    metrics: { type: SampleType; value: number; unit: string }[];
    workouts: WorkoutSummary[];
}

/** The night that ends on this day: Fitbit's main sleep, else the longest. */
export const pickMainSleep = (points: GoogleDataPoint[]): GoogleDataPoint | null => {
    const main = points.find((point) => readPath(point, 'sleep.metadata.mainSleep') === true);
    if (main) {
        return main;
    }
    return points.reduce<GoogleDataPoint | null>((best, point) => {
        const minutes = asNumber(readPath(point, 'sleep.summary.minutesAsleep')) ?? 0;
        const bestMinutes = best ? (asNumber(readPath(best, 'sleep.summary.minutesAsleep')) ?? 0) : -1;
        return minutes > bestMinutes ? point : best;
    }, null);
};

const toSleep = (point: GoogleDataPoint | null): DayView['sleep'] => {
    if (!point) {
        return null;
    }
    const start = asTime(readPath(point, 'sleep.interval.startTime'));
    const end = asTime(readPath(point, 'sleep.interval.endTime'));
    if (start === null || end === null) {
        return null;
    }
    const stages = ((readPath(point, 'sleep.stages') as Record<string, unknown>[] | undefined) ?? [])
        .map((stage) => ({ type: String(stage.type), start: asTime(stage.startTime), end: asTime(stage.endTime) }))
        .filter((stage): stage is SleepStage => stage.start !== null && stage.end !== null);
    const stageMinutes = ((readPath(point, 'sleep.summary.stagesSummary') as Record<string, unknown>[] | undefined) ?? []).map(
        (entry) => ({ type: String(entry.type), minutes: asNumber(entry.minutes) ?? 0 })
    );
    return {
        start,
        end,
        minutesAsleep: asNumber(readPath(point, 'sleep.summary.minutesAsleep')),
        stages,
        stageMinutes
    };
};

const samplesWithin = (
    points: GoogleDataPoint[],
    key: string,
    valuePath: string,
    window: { start: number; end: number }
): { t: number; value: number }[] =>
    points
        .map((point) => ({
            t: asTime(readPath(point, `${key}.sampleTime.physicalTime`)),
            value: asNumber(readPath(point, `${key}.${valuePath}`))
        }))
        .filter((sample): sample is { t: number; value: number } => sample.t !== null && sample.value !== null)
        .filter((sample) => sample.t >= window.start && sample.t <= window.end)
        .sort((left, right) => left.t - right.t);

export const getDay = async (userId: string, day: string): Promise<DayView> => {
    const previousDay = addDays(day, -1);
    const [heartRatePoints, stepPoints, sleepPoints, oxygenPoints, hrvPoints, samples, workoutBuckets] = await Promise.all([
        readBuckets(userId, 'heart-rate-1min', [day]),
        readBuckets(userId, 'steps-1h', [day]),
        readBuckets(userId, 'sleep', [day]),
        // A night starts on the evening before, so its samples sit in two day buckets.
        readBuckets(userId, 'oxygen-saturation', [previousDay, day]),
        readBuckets(userId, 'heart-rate-variability', [previousDay, day]),
        HealthSample.find({ userId, day }).select('type value unit').lean(),
        listWorkoutBuckets(userId, { day })
    ]);

    const sleep = toSleep(pickMainSleep(sleepPoints));
    const night = sleep ? { start: sleep.start, end: sleep.end } : null;

    return {
        day,
        heartRate: heartRatePoints
            .map((point) => ({
                t: asTime(point.startTime),
                avg: asNumber(readPath(point, 'heartRate.beatsPerMinuteAvg')),
                min: asNumber(readPath(point, 'heartRate.beatsPerMinuteMin')),
                max: asNumber(readPath(point, 'heartRate.beatsPerMinuteMax'))
            }))
            .filter((entry): entry is { t: number; avg: number; min: number; max: number } =>
                entry.t !== null && entry.avg !== null && entry.min !== null && entry.max !== null
            )
            .sort((left, right) => left.t - right.t),
        stepsPerHour: stepPoints
            .map((point) => ({ t: asTime(point.startTime), steps: asNumber(readPath(point, 'steps.countSum')) }))
            .filter((entry): entry is { t: number; steps: number } => entry.t !== null && entry.steps !== null)
            .sort((left, right) => left.t - right.t),
        sleep,
        oxygenSaturation: night ? samplesWithin(oxygenPoints, 'oxygenSaturation', 'percentage', night) : [],
        heartRateVariability: night
            ? samplesWithin(hrvPoints, 'heartRateVariability', 'rootMeanSquareOfSuccessiveDifferencesMilliseconds', night)
            : [],
        metrics: samples.map((sample) => ({ type: sample.type, value: sample.value, unit: sample.unit })),
        workouts: workoutBuckets
            .flatMap((bucket) => (bucket.points as GoogleDataPoint[]).map((point) => toWorkoutSummary(point, bucket.day)))
            .filter((workout): workout is WorkoutSummary => workout !== null)
            .sort((left, right) => left.startTime.localeCompare(right.startTime))
    };
};
