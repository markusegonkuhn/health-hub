import { HydratedDocument, model, Schema, Types } from 'mongoose';

/** What the person noted about a day; compared later with the night that followed. */
export const DAY_TAGS = [
    'alcohol',
    'late-meal',
    'late-training',
    'stress',
    'illness',
    'sauna',
    'late-caffeine',
    'travel'
] as const;
export type DayTag = (typeof DAY_TAGS)[number];

export interface DayNoteRecord {
    userId: Types.ObjectId;
    /** Calendar day `YYYY-MM-DD` the tags describe (the evening before the night). */
    day: string;
    tags: DayTag[];
    createdAt: Date;
    updatedAt: Date;
}

const dayNoteSchema = new Schema<DayNoteRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        day: { type: String, required: true },
        tags: { type: [String], enum: DAY_TAGS, default: [] }
    },
    { timestamps: true, collection: 'day_notes' }
);

dayNoteSchema.index({ userId: 1, day: 1 }, { unique: true });

export type DayNoteDocument = HydratedDocument<DayNoteRecord>;

export const DayNote = model<DayNoteRecord>('DayNote', dayNoteSchema);
