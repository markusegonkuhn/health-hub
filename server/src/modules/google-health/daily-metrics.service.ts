import { Types } from 'mongoose';
import { HealthSample } from '../../models/health-sample.model';
import { RawDayBucket } from '../../models/raw-day-bucket.model';
import { logger } from '../../utilities/logger';
import { dailyLoadFromMinutes, observedMaxHeartRate } from '../../utilities/training-load';
import { readArchivedPoints } from './archive/raw-archive.service';
import { DAILY_METRIC_DEFINITIONS, DailyMetricDefinition } from './daily-metrics.definitions';

const MAX_SHAPE_DEPTH = 3;

/** Key structure of a provider object with every value replaced by its type, safe to log. */
const describeShape = (value: unknown, depth = 0): unknown => {
    if (Array.isArray(value)) {
        return depth < MAX_SHAPE_DEPTH && value.length > 0 ? [describeShape(value[0], depth + 1)] : 'array';
    }
    if (value && typeof value === 'object') {
        if (depth >= MAX_SHAPE_DEPTH) {
            return 'object';
        }
        return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, describeShape(entry, depth + 1)]));
    }
    return typeof value;
};

/** Several sleep sessions (naps) can end on the same day; their minutes add up. */
const ADDITIVE_SAMPLE_TYPES = new Set(['sleep-duration']);

const deriveMetric = async (
    userId: string,
    definition: DailyMetricDefinition,
    fromDay: string,
    ensureActive: () => Promise<void>
): Promise<number> => {
    const days = await readArchivedPoints(userId, definition.archiveSource, fromDay);
    const writes = [];
    for (const { day, points } of days) {
        const values = points
            .map((point) => definition.extract(point))
            .filter((extracted) => extracted !== null && extracted.day === day)
            .map((extracted) => extracted!.value);
        if (values.length === 0) {
            // "NaN" is Fitbit's way of saying "not computed yet" (e.g. no temperature baseline in the first weeks).
            if (points.length > 0 && !JSON.stringify(points[0]).includes('"NaN"')) {
                // The provider's shape changed; log the field names only, never the values.
                logger.warn(`Unrecognised ${definition.archiveSource} point`, describeShape(points[0]));
            }
            continue;
        }
        const value = ADDITIVE_SAMPLE_TYPES.has(definition.sampleType)
            ? values.reduce((sum, entry) => sum + entry, 0)
            : values[values.length - 1];
        writes.push({
            updateOne: {
                filter: { userId, source: 'google-health' as const, type: definition.sampleType, day },
                update: { $set: { value, unit: definition.unit } },
                upsert: true
            }
        });
    }
    if (writes.length > 0) {
        await ensureActive();
        await HealthSample.bulkWrite(writes, { ordered: false });
    }
    return writes.length;
};

/** Highest heart rate per day during workouts, from the full-resolution workout archive. */
const workoutDailyMaxima = async (userId: string): Promise<number[]> => {
    const rows = await RawDayBucket.aggregate<{ max: number }>([
        { $match: { userId: new Types.ObjectId(userId), source: 'heart-rate-exercise' } },
        { $unwind: '$points' },
        { $group: { _id: '$day', max: { $max: { $toDouble: '$points.heartRate.beatsPerMinute' } } } },
        { $project: { _id: 0, max: 1 } }
    ]);
    return rows.map((row) => row.max);
};

interface MinuteRollup {
    heartRate?: { beatsPerMinuteAvg?: number };
}

/** Daily training load from the per-minute heart rate, against the maximum actually reached. */
const deriveTrainingLoad = async (userId: string, fromDay: string, ensureActive: () => Promise<void>): Promise<void> => {
    const maxHeartRate = observedMaxHeartRate(await workoutDailyMaxima(userId));
    if (maxHeartRate === null) {
        logger.warn('Training load skipped: no workout heart rate to derive the maximum from');
        return;
    }
    const days = await readArchivedPoints(userId, 'heart-rate-1min', fromDay);
    const writes = days.map(({ day, points }) => {
        const minutes = (points as MinuteRollup[])
            .map((point) => point.heartRate?.beatsPerMinuteAvg)
            .filter((value): value is number => typeof value === 'number');
        const load = dailyLoadFromMinutes(minutes, maxHeartRate);
        return {
            updateOne: {
                filter: { userId, source: 'google-health' as const, type: 'training-load' as const, day },
                update: {
                    $set: { value: load.trimp, unit: 'TRIMP', raw: { zoneMinutes: load.zoneMinutes, maxHeartRate, minutesWithData: minutes.length } }
                },
                upsert: true
            }
        };
    });
    if (writes.length > 0) {
        await ensureActive();
        await HealthSample.bulkWrite(writes, { ordered: false });
    }
};

/** Recomputes the dashboard's daily metrics from the raw archive. */
export const deriveDailyMetrics = async (userId: string, fromDay: string, ensureActive: () => Promise<void>): Promise<void> => {
    for (const definition of DAILY_METRIC_DEFINITIONS) {
        await ensureActive();
        await deriveMetric(userId, definition, fromDay, ensureActive);
    }
    await deriveTrainingLoad(userId, fromDay, ensureActive);
};
