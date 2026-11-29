import { HydratedDocument, model, Schema, Types } from 'mongoose';

export interface InvitationRecord {
    email: string;
    invitedBy: Types.ObjectId;
    /** Set when the invited person signs in for the first time. */
    acceptedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const invitationSchema = new Schema<InvitationRecord>(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        acceptedAt: { type: Date }
    },
    { timestamps: true }
);

export type InvitationDocument = HydratedDocument<InvitationRecord>;

export const Invitation = model<InvitationRecord>('Invitation', invitationSchema);
