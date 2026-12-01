import { Request, Response } from 'express';
import { appConfig } from '../../config/app.config';
import { AppError } from '../../utilities/app-error';
import { createFlowCookie } from '../../utilities/flow-cookie';
import { logger } from '../../utilities/logger';
import { createNonce } from '../../utilities/oauth-state';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest } from './auth.middleware';
import { loginUser, revokeAllSessions, toAuthenticatedUserPayload } from './auth.service';
import { completeGoogleSignIn, createGoogleSignInUrl, redeemSignInCode, SIGN_IN_STATE_LIFETIME_MS } from './google-sign-in.service';

const LOGIN_PAGE = '/login';
const signInCookie = createFlowCookie('hh-sign-in', SIGN_IN_STATE_LIFETIME_MS);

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
        const nonce = createNonce();
        const url = createGoogleSignInUrl(nonce);
        signInCookie.set(res, nonce);
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(url);
    } catch (error) {
        const messageKey = error instanceof AppError ? error.messageKey : 'auth.googleSignInFailed';
        res.redirect(`${appConfig.appUrl}${LOGIN_PAGE}?error=${encodeURIComponent(messageKey)}`);
    }
};

/**
 * Google redirects the browser here. A one-time code travels on in the URL
 * fragment, which browsers never send to a server or write to its logs. It is
 * worthless without the cookie of the browser that started the sign-in.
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
        const signInCode = await completeGoogleSignIn(code, state, signInCookie.read(req));
        res.redirect(`${appConfig.appUrl}${LOGIN_PAGE}#signInCode=${encodeURIComponent(signInCode)}`);
    } catch (signInError) {
        if (signInError instanceof AppError) {
            redirectWithError(signInError.messageKey);
            return;
        }
        logger.error('Google sign-in failed', signInError);
        redirectWithError('auth.googleSignInFailed');
    }
};

export const exchangeGoogleSignIn = async (req: Request, res: Response): Promise<void> => {
    const { signInCode } = req.body ?? {};
    res.setHeader('Cache-Control', 'no-store');
    if (typeof signInCode !== 'string') {
        sendErrorKey(res, 400, 'googleHealth.invalidState');
        return;
    }
    try {
        const result = await redeemSignInCode(signInCode, signInCookie.read(req));
        // Only now: a failed attempt must not break a sign-in pending in another tab.
        signInCookie.clear(res);
        res.json(result);
    } catch (error) {
        sendError(res, error, 'Google sign-in exchange failed');
    }
};
