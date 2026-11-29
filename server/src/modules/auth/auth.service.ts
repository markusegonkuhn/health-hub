import { randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';
import { appConfig } from '../../config/app.config';
import { User, UserDocument } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';
import { JWT_ALGORITHM } from './auth.middleware';

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 10;
const UNUSABLE_PASSWORD_BYTES = 48;
/** Compared against for unknown emails, so a miss takes as long as a wrong password. */
const TIMING_EQUALISER_HASH = bcrypt.hashSync(randomBytes(UNUSABLE_PASSWORD_BYTES).toString('hex'), BCRYPT_ROUNDS);

export interface AuthenticatedUserPayload {
    id: string;
    email: string;
}

export interface AuthResult {
    token: string;
    user: AuthenticatedUserPayload;
}

export const toAuthenticatedUserPayload = (user: UserDocument): AuthenticatedUserPayload => ({
    id: String(user._id),
    email: user.email
});

export const issueToken = (user: UserDocument): string =>
    jwt.sign({ sub: String(user._id) }, appConfig.jwtSecret, {
        algorithm: JWT_ALGORITHM,
        expiresIn: appConfig.jwtExpiresIn as SignOptions['expiresIn']
    });

export const loginUser = async (email: string, password: string): Promise<AuthResult> => {
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    const isValid = await bcrypt.compare(password, user?.passwordHash ?? TIMING_EQUALISER_HASH);
    if (!user || !isValid) {
        throw new AppError('auth.invalidCredentials', 401);
    }
    return { token: issueToken(user), user: toAuthenticatedUserPayload(user) };
};

/** Signing out ends every session of the user, not only the one on this device. */
export const revokeAllSessions = async (user: UserDocument): Promise<void> => {
    user.tokensValidFrom = new Date();
    await user.save();
};

/**
 * Single-user app: there is no registration. The owner account is created
 * from OWNER_EMAIL the first time the server starts. Without OWNER_PASSWORD
 * the account gets an unusable random hash and can only sign in with Google.
 */
export const ensureOwnerAccount = async (): Promise<void> => {
    if ((await User.estimatedDocumentCount()) > 0) {
        return;
    }
    const { email, password } = appConfig.owner;
    if (!email) {
        logger.warn('No user yet. Set OWNER_EMAIL to create one.');
        return;
    }
    const hasUsablePassword = password.length >= MIN_PASSWORD_LENGTH;
    const secret = hasUsablePassword ? password : randomBytes(UNUSABLE_PASSWORD_BYTES).toString('hex');
    await User.create({ email, passwordHash: await bcrypt.hash(secret, BCRYPT_ROUNDS) });
    logger.info(hasUsablePassword ? 'Owner account created' : 'Owner account created (Google sign-in only)');
};

/** Only the owner may sign in, whichever way they prove who they are. */
export const findOwnerByEmail = async (email: string): Promise<UserDocument> => {
    const normalizedEmail = email.trim().toLowerCase();
    const user = normalizedEmail === appConfig.owner.email ? await User.findOne({ email: normalizedEmail }) : null;
    if (!user) {
        throw new AppError('auth.accountNotAllowed', 403);
    }
    return user;
};
