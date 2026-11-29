import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { appConfig } from '../../config/app.config';
import { User, UserDocument } from '../../models/user.model';
import { sendErrorKey } from '../../utilities/send-error';
import { needsConsent } from '../account/consent';

export interface AuthenticatedRequest extends Request {
    currentUser?: UserDocument;
}

const BEARER_PREFIX = 'Bearer ';
const MILLISECONDS_PER_SECOND = 1000;
export const JWT_ALGORITHM = 'HS256';
/** Reachable before the health data consent: signing in, the account itself and its deletion. */
const ROUTES_BEFORE_CONSENT = new Set(['/api/auth', '/api/account']);

interface SessionClaims {
    sub?: unknown;
    iat?: number;
    /** Only set on short-lived OAuth state tokens, which must never open a session. */
    purpose?: unknown;
}

/** A session token names exactly one user id; anything else (objects, state tokens) is rejected. */
export const toSessionUserId = (claims: SessionClaims): string | null =>
    claims.purpose === undefined && typeof claims.sub === 'string' && Types.ObjectId.isValid(claims.sub)
        ? claims.sub
        : null;

export const requireAuth = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    const header = req.headers.authorization;
    if (!header?.startsWith(BEARER_PREFIX)) {
        sendErrorKey(res, 401, 'error.notLoggedIn');
        return;
    }

    try {
        const decoded = jwt.verify(header.slice(BEARER_PREFIX.length), appConfig.jwtSecret, {
            algorithms: [JWT_ALGORITHM]
        }) as SessionClaims;
        const userId = toSessionUserId(decoded);
        const user = userId ? await User.findById(userId) : null;
        if (!user) {
            sendErrorKey(res, 401, 'error.sessionExpired');
            return;
        }
        // Both sides in whole seconds: `iat` is second-granular.
        const validFromSeconds = user.tokensValidFrom
            ? Math.floor(user.tokensValidFrom.getTime() / MILLISECONDS_PER_SECOND)
            : 0;
        if ((decoded.iat ?? 0) < validFromSeconds) {
            sendErrorKey(res, 401, 'error.sessionExpired');
            return;
        }
        if (needsConsent(user) && !ROUTES_BEFORE_CONSENT.has(req.baseUrl)) {
            sendErrorKey(res, 403, 'error.consentRequired');
            return;
        }
        req.currentUser = user;
        next();
    } catch {
        sendErrorKey(res, 401, 'error.sessionExpired');
    }
};

/** Only behind `requireAuth`: instance administration such as invitations. */
export const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (req.currentUser?.role !== 'admin') {
        sendErrorKey(res, 403, 'error.adminOnly');
        return;
    }
    next();
};

/** The authenticated user's id; only call behind `requireAuth`. */
export const currentUserId = (req: AuthenticatedRequest): string => String(req.currentUser!._id);
