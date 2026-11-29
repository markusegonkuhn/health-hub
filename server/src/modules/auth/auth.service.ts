import { randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';
import { appConfig, isPhotoRecognitionEnabled } from '../../config/app.config';
import { Invitation } from '../../models/invitation.model';
import { User, UserDocument, UserRole } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';
import { needsConsent } from '../account/consent';
import { JWT_ALGORITHM } from './auth.middleware';
import { decideGoogleSignIn } from './sign-in-policy';

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 10;
const UNUSABLE_PASSWORD_BYTES = 48;
/** Compared against for unknown emails, so a miss takes as long as a wrong password. */
const TIMING_EQUALISER_HASH = bcrypt.hashSync(randomBytes(UNUSABLE_PASSWORD_BYTES).toString('hex'), BCRYPT_ROUNDS);

export interface AuthenticatedUserPayload {
    id: string;
    email: string;
    role: UserRole;
    /** The PWA shows the consent page first and the API refuses data access until then. */
    needsConsent: boolean;
    /** Photo recognition sends images to the Claude API in the USA; only the operator uses it. */
    canRecognizePhotos: boolean;
}

/** Members type their values in, so nobody else's health data leaves the server. */
export const canRecognizePhotos = (user: Pick<UserDocument, 'role'>): boolean =>
    user.role === 'admin' && isPhotoRecognitionEnabled();

export interface AuthResult {
    token: string;
    user: AuthenticatedUserPayload;
}

export const toAuthenticatedUserPayload = (user: UserDocument): AuthenticatedUserPayload => ({
    id: String(user._id),
    email: user.email,
    role: user.role,
    needsConsent: needsConsent(user),
    canRecognizePhotos: canRecognizePhotos(user)
});

/** Accounts created through Google never get a password that could be guessed. */
const createUnusablePasswordHash = (): Promise<string> =>
    bcrypt.hash(randomBytes(UNUSABLE_PASSWORD_BYTES).toString('hex'), BCRYPT_ROUNDS);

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
 * The owner account comes from OWNER_EMAIL: created on the first start, and
 * kept as admin afterwards. Without OWNER_PASSWORD it gets an unusable random
 * hash and can only sign in with Google. OWNER_BIRTH_YEAR seeds the profile once.
 */
export const ensureOwnerAccount = async (): Promise<void> => {
    const { email, password, birthYear } = appConfig.owner;
    if (!email) {
        logger.warn('Set OWNER_EMAIL to create the owner account.');
        return;
    }
    const existing = await User.findOne({ email });
    if (existing) {
        await promoteToOwner(existing, birthYear);
        return;
    }
    const hasUsablePassword = password.length >= MIN_PASSWORD_LENGTH;
    const passwordHash = hasUsablePassword ? await bcrypt.hash(password, BCRYPT_ROUNDS) : await createUnusablePasswordHash();
    await User.create({ email, passwordHash, role: 'admin', birthYear });
    logger.info(hasUsablePassword ? 'Owner account created' : 'Owner account created (Google sign-in only)');
};

const promoteToOwner = async (owner: UserDocument, birthYear: number | null): Promise<void> => {
    let changed = false;
    if (owner.role !== 'admin') {
        owner.role = 'admin';
        changed = true;
    }
    if (owner.birthYear == null && birthYear) {
        owner.birthYear = birthYear;
        changed = true;
    }
    if (changed) {
        await owner.save();
    }
};

/** The account for a Google-verified address, created on first sign-in where the mode allows it. */
export const resolveGoogleUser = async (email: string, googleSubject: string): Promise<UserDocument> => {
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    const invitation = existingUser ? null : await Invitation.findOne({ email: normalizedEmail, acceptedAt: null });
    const decision = decideGoogleSignIn({
        mode: appConfig.registrationMode,
        ownerEmail: appConfig.owner.email,
        email: normalizedEmail,
        googleSubject,
        existingUser,
        hasOpenInvitation: invitation !== null
    });
    if (decision === 'denied' || decision === 'otherGoogleAccount') {
        throw new AppError('auth.accountNotAllowed', 403);
    }
    if (decision === 'signInExisting') {
        if (!existingUser!.googleSubject) {
            existingUser!.googleSubject = googleSubject;
            await existingUser!.save();
        }
        return existingUser!;
    }
    const member = await User.create({
        email: normalizedEmail,
        passwordHash: await createUnusablePasswordHash(),
        role: 'member',
        googleSubject
    });
    if (invitation) {
        invitation.acceptedAt = new Date();
        await invitation.save();
    }
    logger.info('Member account created');
    return member;
};
