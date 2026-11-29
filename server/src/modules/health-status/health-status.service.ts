import { appConfig } from '../../config/app.config';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { HealthSample, SampleType } from '../../models/health-sample.model';
import { PolarSession, SessionType } from '../../models/polar-session.model';
import { mean } from '../../utilities/baseline';
import { addDays, daysBetween, toCalendarDay, todayCalendarDay } from '../../utilities/calendar-date';
import { LabResultDocument } from '../../models/lab-result.model';
import { getLatestLabResult, valueOf } from '../lab-results/lab-results.service';
import { calculatePrematureBeatShare } from '../../utilities/rr-analysis';
import { estimatedMaxHeartRate } from '../../utilities/training-load';
import { getSummary as getBloodPressureSummary } from '../blood-pressure/blood-pressure.service';
import { getLoadOverview } from '../load/load.service';
import { buildMetricOverview, detectFlags, MetricOverview } from '../metrics/metrics.service';
import { getEarlyWarning } from '../metrics/early-warning.service';
import {
    assessCardiovascular,
    assessEarlyDetection,
    assessFitness,
    assessLongTerm,
    CardiovascularInput,
    estimateVo2max,
    FitnessInput,
    LabInput,
    LONG_TERM_HORIZONS_MONTHS,
    LongTermComparison,
    LongTermSignal,
    minimumVo2maxForAge,
    PendingSignal,
    SleepInput,
    StatusAnswer,
} from './health-status.rules';
import { bedtimeVariability, lastNightsWindow, loadSleepOnsets, SleepOnset } from './sleep-timing';

export interface HealthStatus {
    cardiovascular: StatusAnswer;
    fitness: StatusAnswer;
    earlyDetection: StatusAnswer;
    longTerm: StatusAnswer;
}

/** VO2max now = estimate from the last two weeks of resting heart rate; "before" = the same span a month earlier. */
const VO2MAX_WINDOW_DAYS = 14;
const VO2MAX_COMPARE_OFFSET_DAYS = 28;
const MIN_RESTING_VALUES = 7;
const LOAD_WINDOW_DAYS = 7;
const RECOVERY_LOOKBACK_DAYS = 90;
const RHYTHM_LOOKBACK_DAYS = 90;
const RESTING_SESSION_TYPES: SessionType[] = ['resting', 'morning'];
/** Fewer beats than this (about 2 minutes) says nothing about the rhythm. */
const MIN_RHYTHM_BEATS = 120;
const WEIGHT_COMPARE_DAYS = 30;
/** Zones 2–3 count as moderate, 4–5 as vigorous and twice (WHO equivalence). */
const MODERATE_ZONE_INDEXES = [1, 2];
const VIGOROUS_ZONE_INDEXES = [3, 4];

const ownerAge = (): number | null => {
    const birthYear = appConfig.owner.birthYear;
    return birthYear ? new Date().getFullYear() - birthYear : null;
};

const restingHeartRateMean = async (userId: string, fromDay: string, toDay: string): Promise<number | null> => {
    const samples = await HealthSample.find({ userId, type: 'resting-heart-rate', day: { $gte: fromDay, $lte: toDay } })
        .select('value')
        .lean();
    return samples.length >= MIN_RESTING_VALUES ? mean(samples.map((sample) => sample.value)) : null;
};

/** A cycle test counts for half a year; after that the estimate takes over again. */
const CYCLE_TEST_VALID_DAYS = 180;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const loadMeasuredVo2max = async (userId: string): Promise<FitnessInput['vo2max']> => {
    const tests = await PolarSession.find({
        userId,
        type: 'cycle-test',
        'summary.cycleTest.vo2maxMlPerKgMin': { $ne: null },
    })
        .sort({ startedAt: -1 })
        .limit(2)
        .select('startedAt summary.cycleTest.vo2maxMlPerKgMin')
        .lean();
    const [latest, previous] = tests;
    if (!latest || Date.now() - latest.startedAt.getTime() > CYCLE_TEST_VALID_DAYS * MS_PER_DAY) {
        return null;
    }
    return {
        current: latest.summary.cycleTest!.vo2maxMlPerKgMin!,
        previous: previous?.summary.cycleTest?.vo2maxMlPerKgMin ?? null,
        measuredOn: toCalendarDay(latest.startedAt),
    };
};

const loadVo2max = async (userId: string, maxHeartRate: number | null): Promise<FitnessInput['vo2max']> => {
    const measured = await loadMeasuredVo2max(userId);
    if (measured || !maxHeartRate) {
        return measured;
    }
    const today = todayCalendarDay();
    const [current, previous] = await Promise.all([
        restingHeartRateMean(userId, addDays(today, -(VO2MAX_WINDOW_DAYS - 1)), today),
        restingHeartRateMean(
            userId,
            addDays(today, -(VO2MAX_COMPARE_OFFSET_DAYS + VO2MAX_WINDOW_DAYS - 1)),
            addDays(today, -VO2MAX_COMPARE_OFFSET_DAYS)
        ),
    ]);
    return current === null
        ? null
        : {
              current: estimateVo2max(maxHeartRate, current),
              previous: previous === null ? null : estimateVo2max(maxHeartRate, previous),
              measuredOn: null,
          };
};

const weightedActiveMinutes = (zoneMinutes: number[]): number =>
    MODERATE_ZONE_INDEXES.reduce((sum, index) => sum + (zoneMinutes[index] ?? 0), 0) +
    2 * VIGOROUS_ZONE_INDEXES.reduce((sum, index) => sum + (zoneMinutes[index] ?? 0), 0);

const loadRecovery = async (userId: string): Promise<FitnessInput['recovery']> => {
    const session = await PolarSession.findOne({
        userId,
        'summary.heartRateRecovery': { $ne: null },
        startedAt: { $gte: new Date(Date.now() - RECOVERY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000) },
    })
        .sort({ startedAt: -1 })
        .select('startedAt summary.heartRateRecovery')
        .lean();
    const recovery = session?.summary.heartRateRecovery;
    return session && recovery ? { drop: recovery.drop, day: toCalendarDay(session.startedAt) } : null;
};

const loadRhythm = async (userId: string): Promise<CardiovascularInput['rhythm']> => {
    const session = await PolarSession.findOne({
        userId,
        type: { $in: RESTING_SESSION_TYPES },
        'summary.beatCount': { $gte: MIN_RHYTHM_BEATS },
        startedAt: { $gte: new Date(Date.now() - RHYTHM_LOOKBACK_DAYS * 24 * 60 * 60 * 1000) },
    })
        .sort({ startedAt: -1 })
        .select('startedAt rrIntervalsMs')
        .lean();
    const prematureShare = session ? calculatePrematureBeatShare(session.rrIntervalsMs) : null;
    return session && prematureShare !== null ? { prematureShare, day: toCalendarDay(session.startedAt) } : null;
};

const loadBodyWeight = async (userId: string): Promise<CardiovascularInput['bodyWeight']> => {
    const latest = await HealthSample.findOne({ userId, type: 'body-weight' }).sort({ day: -1 }).select('day value').lean();
    if (!latest) {
        return null;
    }
    const earlier = await HealthSample.findOne({
        userId,
        type: 'body-weight',
        day: { $lte: addDays(latest.day, -WEIGHT_COMPARE_DAYS) },
    })
        .sort({ day: -1 })
        .select('value')
        .lean();
    return {
        latestKg: latest.value,
        day: latest.day,
        changeKg: earlier ? Math.round((latest.value - earlier.value) * 10) / 10 : null,
    };
};

const sumLastDays = (days: { day: string; zoneMinutes: number[] }[], fromDay: string): number | null => {
    const recent = days.filter((entry) => entry.day >= fromDay);
    return recent.length === 0 ? null : recent.reduce((sum, entry) => sum + weightedActiveMinutes(entry.zoneMinutes), 0);
};

const toLabInput = (lab: LabResultDocument | null, today: string): LabInput | null =>
    lab
        ? {
              takenOn: lab.takenOn,
              ageDays: daysBetween(lab.takenOn, today),
              ldl: valueOf(lab, 'ldl-cholesterol'),
              hdl: valueOf(lab, 'hdl-cholesterol'),
              totalCholesterol: valueOf(lab, 'total-cholesterol'),
              triglycerides: valueOf(lab, 'triglycerides'),
              fastingGlucose: valueOf(lab, 'fasting-glucose'),
              hba1c: valueOf(lab, 'hba1c'),
          }
        : null;

const BEDTIME_NIGHTS = 14;
const MIN_BEDTIME_NIGHTS = 7;

const toSleepInput = (overview: MetricOverview, onsets: SleepOnset[]): SleepInput | null => {
    if (overview.recentMean === null) {
        return null;
    }
    const window = lastNightsWindow(BEDTIME_NIGHTS);
    return {
        lastNightMinutes: overview.latest?.value ?? null,
        weekMeanMinutes: overview.recentMean,
        usualMinutes: overview.normalRange?.center ?? null,
        bedtimeVariabilityMinutes: bedtimeVariability(onsets, window.from, window.to, MIN_BEDTIME_NIGHTS),
    };
};

export const getHealthStatus = async (userId: string): Promise<HealthStatus> => {
    const today = todayCalendarDay();
    const age = ownerAge();
    const [bloodPressure, overviews, earlyWarning, load, rhythm, recovery, bodyWeight, sleepOnsets, lab] = await Promise.all([
        getBloodPressureSummary(userId),
        Promise.all(
            (['resting-heart-rate', 'heart-rate-variability', 'skin-temperature-deviation', 'sleep-duration'] as const).map((type) =>
                buildMetricOverview(userId, type)
            )
        ),
        getEarlyWarning(userId),
        getLoadOverview(userId, LOAD_WINDOW_DAYS),
        loadRhythm(userId),
        loadRecovery(userId),
        loadBodyWeight(userId),
        loadSleepOnsets(userId, addDays(today, -LONG_TERM_LOOKBACK_DAYS)),
        getLatestLabResult(userId),
    ]);
    const restingHeartRate = overviews[0];
    const sleepOverview = overviews[3];
    const maxHeartRate = load.maxHeartRate ?? (age === null ? null : estimatedMaxHeartRate(age));

    return {
        cardiovascular: assessCardiovascular({
            bloodPressure: bloodPressure.lastSevenDays,
            measuringDays: bloodPressure.measuringDays,
            restingHeartRate:
                restingHeartRate.recentMean === null
                    ? null
                    : { recentMean: restingHeartRate.recentMean, normalRange: restingHeartRate.normalRange },
            rhythm,
            bodyWeight,
            lab: toLabInput(lab, today),
        }),
        fitness: assessFitness({
            vo2max: await loadVo2max(userId, maxHeartRate),
            minimumVo2max: age === null ? null : minimumVo2maxForAge(age),
            activeMinutes: sumLastDays(load.days, addDays(today, -(LOAD_WINDOW_DAYS - 1))),
            loadTrend: load.trend,
            recovery,
        }),
        earlyDetection: assessEarlyDetection(earlyWarning, detectFlags(overviews), toSleepInput(sleepOverview, sleepOnsets)),
        longTerm: await getLongTermStatus(userId, maxHeartRate, sleepOnsets),
    };
};

// ---------- long-term development ----------

const DAYS_PER_MONTH = 30;
/** Enough history for the longest long-term horizon plus half a window. */
const LONG_TERM_LOOKBACK_DAYS = 12 * DAYS_PER_MONTH + 15;
const MINUTES_PER_HOUR = 60;
const LONG_TERM_WINDOW_DAYS = 30;
const HALF_WINDOW_DAYS = LONG_TERM_WINDOW_DAYS / 2;
const MIN_DAILY_VALUES_PER_WINDOW = 10;
const MIN_READINGS_PER_WINDOW = 4;
const SHORTEST_HORIZON_MONTHS = Math.min(...LONG_TERM_HORIZONS_MONTHS);

interface DatedValue {
    day: string;
    value: number;
}

/** The last 30 days against a 30-day window centred `months` back. */
const windowsFor = (today: string, months: number) => {
    const center = addDays(today, -months * DAYS_PER_MONTH);
    return {
        recent: { from: addDays(today, -(LONG_TERM_WINDOW_DAYS - 1)), to: today },
        before: { from: addDays(center, -HALF_WINDOW_DAYS), to: addDays(center, HALF_WINDOW_DAYS - 1) },
    };
};

const meanInWindow = (values: DatedValue[], window: { from: string; to: string }, minimumCount: number): number | null => {
    const inside = values.filter((entry) => entry.day >= window.from && entry.day <= window.to).map((entry) => entry.value);
    return inside.length >= minimumCount ? mean(inside) : null;
};

const compareSeries = (
    signal: LongTermSignal,
    values: DatedValue[],
    today: string,
    minimumCount: number
): LongTermComparison | PendingSignal | null => {
    for (const months of LONG_TERM_HORIZONS_MONTHS) {
        const windows = windowsFor(today, months);
        const now = meanInWindow(values, windows.recent, minimumCount);
        const before = meanInWindow(values, windows.before, minimumCount);
        if (now !== null && before !== null) {
            return { signal, months, now, before };
        }
    }
    const firstDay = values.map((entry) => entry.day).sort()[0];
    return firstDay ? { signal, fromDay: addDays(firstDay, SHORTEST_HORIZON_MONTHS * DAYS_PER_MONTH + HALF_WINDOW_DAYS) } : null;
};

const dailyValues = async (userId: string, type: SampleType, fromDay: string): Promise<DatedValue[]> =>
    (await HealthSample.find({ userId, type, day: { $gte: fromDay } }).select('day value').lean()).map((sample) => ({
        day: sample.day,
        value: sample.value,
    }));

/** Bedtime variability of the last 30 nights against a 30-night window months back. */
const compareBedtime = (onsets: SleepOnset[], today: string): LongTermComparison | PendingSignal | null => {
    for (const months of LONG_TERM_HORIZONS_MONTHS) {
        const windows = windowsFor(today, months);
        const now = bedtimeVariability(onsets, windows.recent.from, windows.recent.to, MIN_DAILY_VALUES_PER_WINDOW);
        const before = bedtimeVariability(onsets, windows.before.from, windows.before.to, MIN_DAILY_VALUES_PER_WINDOW);
        if (now !== null && before !== null) {
            return { signal: 'bedtime-variability', months, now, before };
        }
    }
    const firstDay = onsets.map((onset) => onset.day).sort()[0];
    return firstDay
        ? { signal: 'bedtime-variability', fromDay: addDays(firstDay, SHORTEST_HORIZON_MONTHS * DAYS_PER_MONTH + HALF_WINDOW_DAYS) }
        : null;
};

export const getLongTermStatus = async (
    userId: string,
    maxHeartRate: number | null,
    sleepOnsets: SleepOnset[]
): Promise<StatusAnswer> => {
    const today = todayCalendarDay();
    const fromDay = addDays(today, -(Math.max(...LONG_TERM_HORIZONS_MONTHS) * DAYS_PER_MONTH + HALF_WINDOW_DAYS));
    const [restingHeartRates, heartRateVariability, bodyWeight, sleepMinutes, readings] = await Promise.all([
        dailyValues(userId, 'resting-heart-rate', fromDay),
        dailyValues(userId, 'heart-rate-variability', fromDay),
        dailyValues(userId, 'body-weight', fromDay),
        dailyValues(userId, 'sleep-duration', fromDay),
        BloodPressureReading.find({ userId, measuredOn: { $gte: fromDay }, followsProtocol: { $ne: false } })
            .select('measuredOn systolic')
            .lean(),
    ]);
    const vo2max = maxHeartRate
        ? restingHeartRates.map((entry) => ({ day: entry.day, value: estimateVo2max(maxHeartRate, entry.value) }))
        : [];
    const systolic = readings.map((reading) => ({ day: reading.measuredOn, value: reading.systolic }));

    const results = [
        compareSeries('systolic-blood-pressure', systolic, today, MIN_READINGS_PER_WINDOW),
        compareSeries('vo2max', vo2max, today, MIN_DAILY_VALUES_PER_WINDOW),
        compareSeries('heart-rate-variability', heartRateVariability, today, MIN_DAILY_VALUES_PER_WINDOW),
        compareSeries('body-weight', bodyWeight, today, MIN_DAILY_VALUES_PER_WINDOW / 2),
        compareSeries(
            'sleep-duration',
            sleepMinutes.map((entry) => ({ day: entry.day, value: entry.value / MINUTES_PER_HOUR })),
            today,
            MIN_DAILY_VALUES_PER_WINDOW
        ),
        compareBedtime(sleepOnsets, today),
    ].filter((result): result is LongTermComparison | PendingSignal => result !== null);

    return assessLongTerm(
        results.filter((result): result is LongTermComparison => 'months' in result),
        results.filter((result): result is PendingSignal => 'fromDay' in result)
    );
};
