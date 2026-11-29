import { HydratedDocument, model, Schema } from 'mongoose';

/** Someone asked on the landing page to be invited; only open requests are kept. */
export interface AccessRequestRecord {
    email: string;
    message?: string;
    createdAt: Date;
    updatedAt: Date;
}

const accessRequestSchema = new Schema<AccessRequestRecord>(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        message: { type: String, maxlength: 500 }
    },
    { timestamps: true }
);

export type AccessRequestDocument = HydratedDocument<AccessRequestRecord>;

export const AccessRequest = model<AccessRequestRecord>('AccessRequest', accessRequestSchema);
