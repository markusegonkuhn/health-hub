import { Request, Response } from 'express';
import { appConfig } from '../../config/app.config';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest } from './auth.middleware';
import { loginUser, revokeAllSessions, toAuthenticatedUserPayload } from './auth.service';
import { completeGoogleSignIn, createGoogleSignInUrl } from './google-sign-in.service';

const LOGIN_PAGE = '/login';

export const login = async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
        sendErrorKey(res, 400, 'auth.emailAndPasswordRequired');
        return;
    }
    try {
        res.json(await loginUser(email, password));
    } catch (error) {
        sendError(res, error, 'Login failed');
    }
};

export const getCurrentUser = (req: AuthenticatedRequest, res: Response): void => {
    res.json({ user: toAuthenticatedUserPayload(req.currentUser!) });
};

export const logout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await revokeAllSessions(req.currentUser!);
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Logout failed');
    }
};

/** A plain link target: the browser goes straight on to Google. */
export const startGoogleSignIn = (_req: Request, res: Response): void => {
    try {
        res.redirect(createGoogleSignInUrl());
    } catch (error) {
        const messageKey = error instanceof AppError ? error.messageKey : 'auth.googleSignInFailed';
        res.redirect(`${appConfig.appUrl}${LOGIN_PAGE}?error=${encodeURIComponent(messageKey)}`);
    }
};

/**
 * Google redirects the browser here. The session token travels back in the
 * URL fragment, which browsers never send to a server or write to its logs.
 */
export const handleGoogleSignInCallback = async (req: Request, res: Response): Promise<void> => {
    const { code, state, error } = req.query;
    const redirectWithError = (messageKey: string): void =>
        res.redirect(`${appConfig.appUrl}${LOGIN_PAGE}?error=${encodeURIComponent(messageKey)}`);

    if (typeof code !== 'string' || typeof state !== 'string') {
        redirectWithError(error === 'access_denied' ? 'auth.googleSignInCancelled' : 'auth.googleSignInFailed');
        return;
    }
    try {
        const { token } = await completeGoogleSignIn(code, state);
        res.redirect(`${appConfig.appUrl}${LOGIN_PAGE}#token=${encodeURIComponent(token)}`);
    } catch (signInError) {
        if (signInError instanceof AppError) {
            redirectWithError(signInError.messageKey);
            return;
        }
        logger.error('Google sign-in failed', signInError);
        redirectWithError('auth.googleSignInFailed');
    }
};
