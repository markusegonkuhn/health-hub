import { HydratedDocument, model, Schema } from 'mongoose';

export interface UserRecord {
    email: string;
    passwordHash: string;
    /** Tokens issued before this moment are rejected (password change). */
    tokensValidFrom?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const userSchema = new Schema<UserRecord>(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        passwordHash: { type: String, required: true },
        tokensValidFrom: { type: Date }
    },
    { timestamps: true }
);

export type UserDocument = HydratedDocument<UserRecord>;

export const User = model<UserRecord>('User', userSchema);
