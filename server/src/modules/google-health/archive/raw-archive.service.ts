import { Types } from 'mongoose';
import { RawDayBucket } from '../../../models/raw-day-bucket.model';
import { addDays, daysBetween, startOfCalendarDay } from '../../../utilities/calendar-date';
import { logger } from '../../../utilities/logger';
import { dailyRollUp, GoogleAccess, GoogleDataPoint, listDataPoints, rollUp } from '../google-health.client';
import {
    ARCHIVE_SOURCES,
    ArchiveSource,
    buildListFilter,
    EXERCISE_HEART_RATE_SOURCE_KEY,
    EXERCISE_SOURCE_KEY,
    readCivilDay
} from './raw-archive.sources';

export interface ArchiveSourceResult {
    source: string;
    storedDays: number;
    pointCount: number;
    errorMessage?: string;
}

/** Heart rate keeps falling for a few minutes after a workout; the recovery belongs to it. */
const EXERCISE_RECOVERY_TAIL_MS = 5 * 60 * 1000;
/**
 * Rollup ranges are instants from local midnight to local midnight. Across the
 * autumn DST change such a range is one hour longer than its day count, and
 * Google rejects anything above the limit (INVALID_ROLLUP_QUERY_DURATION).
 */
const ROLLUP_DST_SLACK_DAYS = 1;
const ERROR_MESSAGE_LENGTH = 300;

interface DayRange {
    fromDay: string;
    toDayExclusive: string;
}

/** Splits [fromDay, toDayExclusive) into ranges Google accepts for this source. */
export const splitIntoRanges = (fromDay: string, toDayExclusive: string, maxDays: number): DayRange[] => {
    const ranges: DayRange[] = [];
    for (let start = fromDay; daysBetween(start, toDayExclusive) > 0; start = addDays(start, maxDays)) {
        const end = addDays(start, maxDays);
        ranges.push({ fromDay: start, toDayExclusive: daysBetween(end, toDayExclusive) > 0 ? end : toDayExclusive });
    }
    return ranges;
};

const fetchRange = (access: GoogleAccess, source: ArchiveSource, range: DayRange): Promise<GoogleDataPoint[]> => {
    switch (source.strategy.kind) {
        case 'rollup':
            return rollUp(
                access,
                source.dataType,
                startOfCalendarDay(range.fromDay),
                startOfCalendarDay(range.toDayExclusive),
                source.strategy.windowSeconds
            );
        case 'daily-rollup':
            return dailyRollUp(access, source.dataType, range.fromDay, range.toDayExclusive);
        default:
            return listDataPoints(access, source.dataType, buildListFilter(source, range.fromDay, range.toDayExclusive));
    }
};

export const groupByDay = (
    points: GoogleDataPoint[],
    dayOf: (point: GoogleDataPoint) => string | null,
    range: DayRange
): Map<string, GoogleDataPoint[]> => {
    const byDay = new Map<string, GoogleDataPoint[]>();
    for (const point of points) {
        const day = dayOf(point);
        // Points outside the requested days belong to a neighbouring range and are written there.
        if (!day || day < range.fromDay || day >= range.toDayExclusive) {
            continue;
        }
        byDay.set(day, [...(byDay.get(day) ?? []), point]);
    }
    return byDay;
};

/** Replaces each day's bucket; days without points are left untouched. */
const writeBuckets = async (
    userId: string,
    access: GoogleAccess,
    source: string,
    byDay: Map<string, GoogleDataPoint[]>
): Promise<number> => {
    // Nothing may be stored once the user has disconnected or deleted the account.
    await access.ensureActive();
    if (byDay.size === 0) {
        return 0;
    }
    const fetchedAt = new Date();
    await RawDayBucket.bulkWrite(
        [...byDay].map(([day, points]) => ({
            updateOne: {
                filter: { userId: new Types.ObjectId(userId), source, day },
                update: { $set: { points, pointCount: points.length, fetchedAt } },
                upsert: true
            }
        })),
        { ordered: false }
    );
    return [...byDay.values()].reduce((sum, points) => sum + points.length, 0);
};

const readInterval = (exercise: GoogleDataPoint): { start: Date; end: Date } | null => {
    const interval = (exercise.exercise as { interval?: { startTime?: string; endTime?: string } } | undefined)?.interval;
    return interval?.startTime && interval.endTime
        ? { start: new Date(interval.startTime), end: new Date(interval.endTime) }
        : null;
};

const heartRateSampleDay = (point: GoogleDataPoint): string | null => {
    const sampleTime = (point.heartRate as { sampleTime?: { civilTime?: { date?: unknown } } } | undefined)?.sampleTime;
    return readCivilDay(sampleTime?.civilTime?.date);
};

/** Full-resolution heart rate for every workout, so training curves keep their detail. */
const archiveExerciseHeartRate = async (
    userId: string,
    access: GoogleAccess,
    exercises: GoogleDataPoint[],
    range: DayRange
): Promise<{ days: number; points: number }> => {
    const samples: GoogleDataPoint[] = [];
    for (const exercise of exercises) {
        const interval = readInterval(exercise);
        if (!interval) {
            continue;
        }
        const end = new Date(interval.end.getTime() + EXERCISE_RECOVERY_TAIL_MS);
        samples.push(
            ...(await listDataPoints(
                access,
                'heart-rate',
                `heart_rate.sample_time.physical_time >= "${interval.start.toISOString()}" AND ` +
                    `heart_rate.sample_time.physical_time < "${end.toISOString()}"`
            ))
        );
    }
    const byDay = groupByDay(samples, heartRateSampleDay, range);
    return { days: byDay.size, points: await writeBuckets(userId, access, EXERCISE_HEART_RATE_SOURCE_KEY, byDay) };
};

const syncSource = async (
    userId: string,
    access: GoogleAccess,
    source: ArchiveSource,
    fromDay: string,
    toDayExclusive: string
): Promise<ArchiveSourceResult[]> => {
    const result: ArchiveSourceResult = { source: source.key, storedDays: 0, pointCount: 0 };
    const exerciseResult: ArchiveSourceResult = { source: EXERCISE_HEART_RATE_SOURCE_KEY, storedDays: 0, pointCount: 0 };
    try {
        const daysPerRequest =
            source.strategy.kind === 'rollup' ? source.maxDaysPerRequest - ROLLUP_DST_SLACK_DAYS : source.maxDaysPerRequest;
        for (const range of splitIntoRanges(fromDay, toDayExclusive, daysPerRequest)) {
            const points = await fetchRange(access, source, range);
            const byDay = groupByDay(points, source.dayOf, range);
            result.storedDays += byDay.size;
            result.pointCount += await writeBuckets(userId, access, source.key, byDay);
            if (source.key === EXERCISE_SOURCE_KEY && points.length > 0) {
                const exerciseHeartRate = await archiveExerciseHeartRate(userId, access, points, range);
                exerciseResult.storedDays += exerciseHeartRate.days;
                exerciseResult.pointCount += exerciseHeartRate.points;
            }
        }
    } catch (error) {
        // A stopped sync is not a failed source: end it instead of going on with the next one.
        access.signal.throwIfAborted();
        result.errorMessage = (error instanceof Error ? error.message : String(error)).slice(0, ERROR_MESSAGE_LENGTH);
        logger.warn(`Archive sync of ${source.key} failed`, result.errorMessage);
    }
    return source.key === EXERCISE_SOURCE_KEY ? [result, exerciseResult] : [result];
};

/** Fetches every archive source for the day range; one failing source does not stop the others. */
export const syncArchive = async (
    userId: string,
    access: GoogleAccess,
    fromDay: string,
    toDayExclusive: string
): Promise<ArchiveSourceResult[]> => {
    const results: ArchiveSourceResult[] = [];
    for (const source of ARCHIVE_SOURCES) {
        results.push(...(await syncSource(userId, access, source, fromDay, toDayExclusive)));
    }
    return results;
};

/** Raw points of one source for a day range, oldest day first. */
export const readArchivedPoints = async (
    userId: string,
    source: string,
    fromDay: string
): Promise<{ day: string; points: GoogleDataPoint[] }[]> => {
    const buckets = await RawDayBucket.find({ userId, source, day: { $gte: fromDay } })
        .sort({ day: 1 })
        .select('day points')
        .lean();
    return buckets.map((bucket) => ({ day: bucket.day, points: bucket.points as GoogleDataPoint[] }));
};
