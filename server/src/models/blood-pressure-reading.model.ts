import { HydratedDocument, model, Schema, Types } from 'mongoose';

export const MEASUREMENT_SLOTS = ['morning', 'evening', 'other'] as const;
export type MeasurementSlot = (typeof MEASUREMENT_SLOTS)[number];

export const ARMS = ['left', 'right'] as const;
export type Arm = (typeof ARMS)[number];

export const READING_SOURCES = ['manual', 'photo'] as const;
export type ReadingSource = (typeof READING_SOURCES)[number];

export interface RecognizedValues {
    systolic: number | null;
    diastolic: number | null;
    pulse: number | null;
}

export interface BloodPressureReadingRecord {
    userId: Types.ObjectId;
    measuredAt: Date;
    /** Calendar day in the app's timezone, `YYYY-MM-DD`. */
    measuredOn: string;
    slot: MeasurementSlot;
    systolic: number;
    diastolic: number;
    pulse?: number;
    arm?: Arm;
    source: ReadingSource;
    /** File name inside the photo directory, never a path. */
    photoFile?: string;
    /** What the recognition read before the user confirmed or corrected it. */
    recognizedValues?: RecognizedValues;
    note?: string;
    /** False when measured against the ESH rules (e.g. right after coffee); kept, but left out of the average. */
    followsProtocol: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const recognizedValuesSchema = new Schema<RecognizedValues>(
    {
        systolic: { type: Number, default: null },
        diastolic: { type: Number, default: null },
        pulse: { type: Number, default: null }
    },
    { _id: false }
);

const bloodPressureReadingSchema = new Schema<BloodPressureReadingRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        measuredAt: { type: Date, required: true },
        measuredOn: { type: String, required: true },
        slot: { type: String, enum: MEASUREMENT_SLOTS, required: true },
        systolic: { type: Number, required: true },
        diastolic: { type: Number, required: true },
        pulse: { type: Number },
        arm: { type: String, enum: ARMS },
        source: { type: String, enum: READING_SOURCES, required: true },
        photoFile: { type: String },
        recognizedValues: { type: recognizedValuesSchema },
        note: { type: String, maxlength: 500 },
        followsProtocol: { type: Boolean, default: true }
    },
    { timestamps: true, collection: 'bp_readings' }
);

bloodPressureReadingSchema.index({ userId: 1, measuredAt: -1 });

export type BloodPressureReadingDocument = HydratedDocument<BloodPressureReadingRecord>;

export const BloodPressureReading = model<BloodPressureReadingRecord>(
    'BloodPressureReading',
    bloodPressureReadingSchema
);
