import { HydratedDocument, model, Schema, Types } from 'mongoose';

/**
 * Lab values the app judges itself (AHA Life's Essential 8 and ADA thresholds);
 * every other line of a report is kept with its name so nothing is lost.
 */
export const LAB_CODES = [
    'ldl-cholesterol',
    'hdl-cholesterol',
    'total-cholesterol',
    'triglycerides',
    'fasting-glucose',
    'hba1c',
    'egfr',
    'creatinine',
    'vitamin-d',
    'vitamin-b12',
    'other'
] as const;
export type LabCode = (typeof LAB_CODES)[number];

export interface LabValue {
    code: LabCode;
    /** Name as printed on the report, e.g. "Vitamin D3 (25-OH)". */
    name: string;
    value: number;
    unit: string;
    /** Reference range as printed, e.g. "0-160". */
    reference?: string;
}

export interface LabResultRecord {
    userId: Types.ObjectId;
    /** Day the blood was taken, `YYYY-MM-DD`. */
    takenOn: string;
    values: LabValue[];
    source: 'manual' | 'photo';
    createdAt: Date;
    updatedAt: Date;
}

const labValueSchema = new Schema<LabValue>(
    {
        code: { type: String, enum: LAB_CODES, required: true },
        name: { type: String, required: true, maxlength: 80 },
        value: { type: Number, required: true },
        unit: { type: String, required: true, maxlength: 20 },
        reference: { type: String, maxlength: 80 }
    },
    { _id: false }
);

const labResultSchema = new Schema<LabResultRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        takenOn: { type: String, required: true },
        values: { type: [labValueSchema], default: [] },
        source: { type: String, enum: ['manual', 'photo'], required: true }
    },
    { timestamps: true, collection: 'lab_results' }
);

labResultSchema.index({ userId: 1, takenOn: -1 });

export type LabResultDocument = HydratedDocument<LabResultRecord>;

export const LabResult = model<LabResultRecord>('LabResult', labResultSchema);
