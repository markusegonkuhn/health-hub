import { HydratedDocument, model, Schema } from 'mongoose';

export const USER_ROLES = ['admin', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface UserRecord {
    email: string;
    passwordHash: string;
    /** The owner from OWNER_EMAIL is admin and manages invitations; everyone else is a member. */
    role: UserRole;
    /** For age-based fitness thresholds; null leaves them out. */
    birthYear?: number | null;
    /** Google's stable account id, bound on the first Google sign-in. */
    googleSubject?: string;
    /** Version of the health data consent the user accepted (see account/consent.ts). */
    consentVersion?: string;
    consentAcceptedAt?: Date;
    /** Tokens issued before this moment are rejected (sign-out everywhere). */
    tokensValidFrom?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const userSchema = new Schema<UserRecord>(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        passwordHash: { type: String, required: true },
        role: { type: String, enum: USER_ROLES, default: 'member' },
        birthYear: { type: Number, default: null },
        googleSubject: { type: String, unique: true, sparse: true },
        consentVersion: { type: String },
        consentAcceptedAt: { type: Date },
        tokensValidFrom: { type: Date }
    },
    { timestamps: true }
);

export type UserDocument = HydratedDocument<UserRecord>;

export const User = model<UserRecord>('User', userSchema);
