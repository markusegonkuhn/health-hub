import { startOfCalendarDay, toCalendarDay } from '../../../utilities/calendar-date';
import { GoogleDataPoint, toCamelCase, toSnakeCase } from '../google-health.client';

/**
 * What the archive keeps from Google Health, and at which resolution.
 *
 * Rule of thumb: everything small is stored as delivered; continuous
 * high-frequency signals are stored as aggregates. Heart rate arrives about
 * every 2.5 s (≈35,000 values a day); the archive keeps one min/avg/max value
 * per minute, plus full resolution inside detected workouts.
 */

/** How a source asks Google for one range of days. */
export type FetchStrategy =
    /** `list` with a filter on a daily type's civil date. */
    | { kind: 'list-by-date' }
    /** `list` with a filter on the physical sample time. */
    | { kind: 'list-by-sample-time' }
    /** `list` with a filter on the civil start or end of an interval. */
    | { kind: 'list-by-interval'; boundary: 'civil_start_time' | 'civil_end_time' }
    /** `rollUp` in fixed windows; ranges start at local midnight so windows align with local hours. */
    | { kind: 'rollup'; windowSeconds: number }
    /** `dailyRollUp`, one aggregate per calendar day. */
    | { kind: 'daily-rollup' };

export interface ArchiveSource {
    /** Stable key of the source in the archive. */
    key: string;
    dataType: string;
    strategy: FetchStrategy;
    /** Longest range Google accepts per request for this type and strategy. */
    maxDaysPerRequest: number;
    /** The calendar day a point belongs to. */
    dayOf: (point: GoogleDataPoint) => string | null;
}

const LONG_RANGE_DAYS = 90;
const SHORT_RANGE_DAYS = 14;
const SAMPLE_RANGE_DAYS = 30;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const MILLISECONDS_PER_SECOND = 1000;

export const readPath = (source: unknown, pathExpression: string): unknown =>
    pathExpression
        .split('.')
        .reduce<unknown>(
            (current, key) =>
                current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined,
            source
        );

const pad = (value: number): string => String(value).padStart(2, '0');

/** Accepts `"2026-11-01"` and Google's `{year, month, day}` date object. */
export const readCivilDay = (value: unknown): string | null => {
    if (typeof value === 'string') {
        return value.slice(0, 10);
    }
    const date = value as { year?: number; month?: number; day?: number } | undefined;
    if (date?.year && date.month && date.day) {
        return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
    }
    return null;
};

/** Local day of an instant, using the UTC offset Google recorded with it (`"3600s"`). */
const dayAtRecordedOffset = (instant: unknown, utcOffset: unknown): string | null => {
    if (typeof instant !== 'string') {
        return null;
    }
    const offsetSeconds = typeof utcOffset === 'string' ? Number.parseInt(utcOffset, 10) : NaN;
    if (Number.isNaN(offsetSeconds)) {
        return toCalendarDay(new Date(instant));
    }
    return new Date(new Date(instant).getTime() + offsetSeconds * MILLISECONDS_PER_SECOND).toISOString().slice(0, 10);
};

const dailyTypeDay = (dataType: string) => (point: GoogleDataPoint) =>
    readCivilDay(readPath(point[toCamelCase(dataType)], 'date'));

const sampleDay = (dataType: string) => (point: GoogleDataPoint) => {
    const sampleTime = readPath(point[toCamelCase(dataType)], 'sampleTime');
    return (
        readCivilDay(readPath(sampleTime, 'civilTime.date')) ??
        dayAtRecordedOffset(readPath(sampleTime, 'physicalTime'), readPath(sampleTime, 'utcOffset'))
    );
};

/** Sessions belong to the day they end on (a night) or start on (a workout). */
const sessionDay = (dataType: string, edge: 'start' | 'end') => (point: GoogleDataPoint) => {
    const interval = readPath(point[toCamelCase(dataType)], 'interval');
    return (
        readCivilDay(readPath(interval, `civil${edge === 'start' ? 'Start' : 'End'}Time.date`)) ??
        dayAtRecordedOffset(readPath(interval, `${edge}Time`), readPath(interval, `${edge}UtcOffset`))
    );
};

const rollupDay = (point: GoogleDataPoint) => {
    const startTime = point.startTime;
    return typeof startTime === 'string' ? toCalendarDay(new Date(startTime)) : null;
};

const dailyRollupDay = (point: GoogleDataPoint) => readCivilDay(readPath(point, 'civilStartTime.date'));

const dailyType = (dataType: string): ArchiveSource => ({
    key: dataType,
    dataType,
    strategy: { kind: 'list-by-date' },
    maxDaysPerRequest: LONG_RANGE_DAYS,
    dayOf: dailyTypeDay(dataType)
});

const sampleType = (dataType: string): ArchiveSource => ({
    key: dataType,
    dataType,
    strategy: { kind: 'list-by-sample-time' },
    maxDaysPerRequest: SAMPLE_RANGE_DAYS,
    dayOf: sampleDay(dataType)
});

const rollupSource = (dataType: string, windowSeconds: number, suffix: string, maxDays: number): ArchiveSource => ({
    key: `${dataType}-${suffix}`,
    dataType,
    strategy: { kind: 'rollup', windowSeconds },
    maxDaysPerRequest: maxDays,
    dayOf: rollupDay
});

const dailyRollupSource = (dataType: string, maxDays: number): ArchiveSource => ({
    key: `${dataType}-1d`,
    dataType,
    strategy: { kind: 'daily-rollup' },
    maxDaysPerRequest: maxDays,
    dayOf: dailyRollupDay
});

export const EXERCISE_SOURCE_KEY = 'exercise';
/** Full-resolution heart rate, fetched only for the time span of detected workouts. */
export const EXERCISE_HEART_RATE_SOURCE_KEY = 'heart-rate-exercise';

export const ARCHIVE_SOURCES: ArchiveSource[] = [
    // Daily summaries as computed by Fitbit
    dailyType('daily-resting-heart-rate'),
    dailyType('daily-heart-rate-variability'),
    dailyType('daily-oxygen-saturation'),
    dailyType('daily-respiratory-rate'),
    dailyType('daily-sleep-temperature-derivations'),
    dailyType('daily-heart-rate-zones'),
    dailyType('daily-vo2-max'),
    // Night and spot measurements, complete
    sampleType('heart-rate-variability'),
    sampleType('oxygen-saturation'),
    sampleType('respiratory-rate-sleep-summary'),
    sampleType('vo2-max'),
    sampleType('run-vo2-max'),
    // Sessions
    {
        key: 'sleep',
        dataType: 'sleep',
        strategy: { kind: 'list-by-interval', boundary: 'civil_end_time' },
        maxDaysPerRequest: SAMPLE_RANGE_DAYS,
        dayOf: sessionDay('sleep', 'end')
    },
    {
        key: EXERCISE_SOURCE_KEY,
        dataType: 'exercise',
        strategy: { kind: 'list-by-interval', boundary: 'civil_start_time' },
        maxDaysPerRequest: SAMPLE_RANGE_DAYS,
        dayOf: sessionDay('exercise', 'start')
    },
    // Continuous signals as aggregates
    rollupSource('heart-rate', SECONDS_PER_MINUTE, '1min', SHORT_RANGE_DAYS),
    rollupSource('steps', SECONDS_PER_HOUR, '1h', LONG_RANGE_DAYS),
    rollupSource('distance', SECONDS_PER_HOUR, '1h', LONG_RANGE_DAYS),
    rollupSource('active-energy-burned', SECONDS_PER_HOUR, '1h', LONG_RANGE_DAYS),
    rollupSource('total-calories', SECONDS_PER_HOUR, '1h', SHORT_RANGE_DAYS),
    rollupSource('active-minutes', SECONDS_PER_HOUR, '1h', SHORT_RANGE_DAYS),
    // Daily totals
    dailyRollupSource('steps', LONG_RANGE_DAYS),
    dailyRollupSource('distance', LONG_RANGE_DAYS),
    dailyRollupSource('active-energy-burned', LONG_RANGE_DAYS),
    dailyRollupSource('total-calories', SHORT_RANGE_DAYS),
    dailyRollupSource('active-minutes', SHORT_RANGE_DAYS),
    dailyRollupSource('active-zone-minutes', LONG_RANGE_DAYS),
    dailyRollupSource('time-in-heart-rate-zone', LONG_RANGE_DAYS),
    dailyRollupSource('calories-in-heart-rate-zone', SHORT_RANGE_DAYS),
    dailyRollupSource('floors', LONG_RANGE_DAYS),
    dailyRollupSource('sedentary-period', LONG_RANGE_DAYS)
];

/** The AIP-160 filter for one source and the day range [fromDay, toDayExclusive). */
export const buildListFilter = (source: ArchiveSource, fromDay: string, toDayExclusive: string): string => {
    const field = toSnakeCase(source.dataType);
    switch (source.strategy.kind) {
        case 'list-by-date':
            return `${field}.date >= "${fromDay}" AND ${field}.date < "${toDayExclusive}"`;
        case 'list-by-sample-time':
            return (
                `${field}.sample_time.physical_time >= "${startOfCalendarDay(fromDay).toISOString()}" AND ` +
                `${field}.sample_time.physical_time < "${startOfCalendarDay(toDayExclusive).toISOString()}"`
            );
        case 'list-by-interval': {
            const boundary = `${field}.interval.${source.strategy.boundary}`;
            return `${boundary} >= "${fromDay}T00:00:00" AND ${boundary} < "${toDayExclusive}T00:00:00"`;
        }
        default:
            throw new Error(`Source ${source.key} is not fetched with list`);
    }
};
