import { HydratedDocument, model, Schema, Types } from 'mongoose';

/**
 * Raw provider data, one document per source and calendar day. The points are
 * stored exactly as the provider returned them, so metrics can be recomputed
 * later without asking the provider again. A re-sync replaces the whole day,
 * which keeps re-fetches idempotent and picks up late-arriving values.
 */
export interface RawDayBucketRecord {
    userId: Types.ObjectId;
    /** Archive source key, e.g. `heart-rate-1min` or `sleep`. */
    source: string;
    /** Calendar day `YYYY-MM-DD` in the app's timezone. */
    day: string;
    points: unknown[];
    pointCount: number;
    fetchedAt: Date;
}

const rawDayBucketSchema = new Schema<RawDayBucketRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        source: { type: String, required: true },
        day: { type: String, required: true },
        points: { type: [Schema.Types.Mixed], default: [] },
        pointCount: { type: Number, required: true },
        fetchedAt: { type: Date, required: true }
    },
    { collection: 'raw_day_buckets' }
);

rawDayBucketSchema.index({ userId: 1, source: 1, day: 1 }, { unique: true });

export type RawDayBucketDocument = HydratedDocument<RawDayBucketRecord>;

export const RawDayBucket = model<RawDayBucketRecord>('RawDayBucket', rawDayBucketSchema);
