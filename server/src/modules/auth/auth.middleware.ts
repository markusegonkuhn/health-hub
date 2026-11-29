import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { appConfig } from '../../config/app.config';
import { User, UserDocument } from '../../models/user.model';
import { sendErrorKey } from '../../utilities/send-error';

export interface AuthenticatedRequest extends Request {
    currentUser?: UserDocument;
}

const BEARER_PREFIX = 'Bearer ';
const MILLISECONDS_PER_SECOND = 1000;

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
        const decoded = jwt.verify(header.slice(BEARER_PREFIX.length), appConfig.jwtSecret) as {
            sub?: string;
            iat?: number;
        };
        const user = decoded.sub ? await User.findById(decoded.sub) : null;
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
        req.currentUser = user;
        next();
    } catch {
        sendErrorKey(res, 401, 'error.sessionExpired');
    }
};

/** The authenticated user's id; only call behind `requireAuth`. */
export const currentUserId = (req: AuthenticatedRequest): string => String(req.currentUser!._id);
