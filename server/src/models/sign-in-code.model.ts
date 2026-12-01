import { HydratedDocument, model, Schema, Types } from 'mongoose';

/**
 * One-time code between the Google callback and the PWA. Only hashes are
 * stored, and it can be redeemed once, by the browser that started the sign-in.
 */
export interface SignInCodeRecord {
    codeHash: string;
    nonceHash: string;
    userId: Types.ObjectId;
    expiresAt: Date;
}

const signInCodeSchema = new Schema<SignInCodeRecord>({
    codeHash: { type: String, required: true, unique: true },
    nonceHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // MongoDB removes leftovers; redeeming checks the time itself as well.
    expiresAt: { type: Date, required: true, expires: 0 }
});

export type SignInCodeDocument = HydratedDocument<SignInCodeRecord>;

export const SignInCode = model<SignInCodeRecord>('SignInCode', signInCodeSchema);
