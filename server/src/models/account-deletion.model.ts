import { HydratedDocument, model, Schema, Types } from 'mongoose';

/**
 * Marks an account whose erasure was requested. It holds nothing but the id, so
 * late writes and an interrupted deletion can be cleaned up afterwards.
 */
export interface AccountDeletionRecord {
    userId: Types.ObjectId;
    requestedAt: Date;
}

const accountDeletionSchema = new Schema<AccountDeletionRecord>({
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    requestedAt: { type: Date, required: true }
});

export type AccountDeletionDocument = HydratedDocument<AccountDeletionRecord>;

export const AccountDeletion = model<AccountDeletionRecord>('AccountDeletion', accountDeletionSchema);
