import { HydratedDocument, model, Schema, Types } from 'mongoose';

export const SAMPLE_SOURCES = ['google-health', 'polar-h10', 'manual'] as const;
export type SampleSource = (typeof SAMPLE_SOURCES)[number];

/**
 * Metric names inside the app. They are deliberately independent of the
 * provider's data type ids so a second source (Health Connect, export import)
 * can write the same metric.
 */
export const SAMPLE_TYPES = [
    'resting-heart-rate',
    'heart-rate-variability',
    'sleep-duration',
    'skin-temperature-deviation',
    'oxygen-saturation',
    'respiratory-rate',
    'steps',
    /** Edwards TRIMP from minute heart rates; zone minutes and the max HR used sit in `raw`. */
    'training-load',
    /** Morning weight from the scale, entered by hand. */
    'body-weight'
] as const;
export type SampleType = (typeof SAMPLE_TYPES)[number];

export interface HealthSampleRecord {
    userId: Types.ObjectId;
    source: SampleSource;
    type: SampleType;
    /** Calendar day `YYYY-MM-DD` the value belongs to (daily metrics). */
    day: string;
    value: number;
    unit: string;
    /** Provider payload kept for later re-interpretation. */
    raw?: unknown;
    createdAt: Date;
    updatedAt: Date;
}

/**
 * A regular collection instead of a time series one: syncs re-fetch
 * overlapping ranges, and time series collections cannot enforce the unique
 * key that makes those re-fetches idempotent upserts.
 */
const healthSampleSchema = new Schema<HealthSampleRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        source: { type: String, enum: SAMPLE_SOURCES, required: true },
        type: { type: String, enum: SAMPLE_TYPES, required: true },
        day: { type: String, required: true },
        value: { type: Number, required: true },
        unit: { type: String, required: true },
        raw: { type: Schema.Types.Mixed }
    },
    { timestamps: true, collection: 'samples' }
);

healthSampleSchema.index({ userId: 1, source: 1, type: 1, day: 1 }, { unique: true });
healthSampleSchema.index({ userId: 1, type: 1, day: -1 });

export type HealthSampleDocument = HydratedDocument<HealthSampleRecord>;

export const HealthSample = model<HealthSampleRecord>('HealthSample', healthSampleSchema);
