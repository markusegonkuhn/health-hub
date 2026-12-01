import { Request, Response } from 'express';
import { appConfig } from '../../config/app.config';
import { createFlowCookie } from '../../utilities/flow-cookie';
import { createNonce } from '../../utilities/oauth-state';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { completeConnection, createConnectUrl, disconnect, getStatus, startSync, OAUTH_STATE_LIFETIME_MS } from './google-health.service';

/** Where the browser lands after Google's consent screen. */
const CONNECTIONS_PAGE = '/connections';
const CODE_FRAGMENT_PARAM = 'healthCode';
const STATE_FRAGMENT_PARAM = 'healthState';
const connectCookie = createFlowCookie('hh-health-connect', OAUTH_STATE_LIFETIME_MS);

export const getGoogleHealthStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getStatus(currentUserId(req)));
    } catch (error) {
        sendError(res, error, 'Google Health status failed');
    }
};

export const getGoogleHealthConnectUrl = (req: AuthenticatedRequest, res: Response): void => {
    try {
        const nonce = createNonce();
        const url = createConnectUrl(currentUserId(req), nonce);
        connectCookie.set(res, nonce);
        res.setHeader('Cache-Control', 'no-store');
        res.json({ url });
    } catch (error) {
        sendError(res, error, 'Google Health connect URL failed');
    }
};

/**
 * Public: Google redirects the browser here, without our bearer token. Nothing
 * is exchanged or stored yet. Code and state go on to the PWA in the fragment,
 * and the signed-in user finishes with `POST /complete`.
 */
export const handleGoogleHealthCallback = (req: Request, res: Response): void => {
    const { code, state, error } = req.query;
    const page = `${appConfig.appUrl}${CONNECTIONS_PAGE}`;
    if (typeof code !== 'string' || typeof state !== 'string') {
        res.redirect(`${page}?google=${error === 'access_denied' ? 'denied' : 'failed'}`);
        return;
    }
    const fragment = new URLSearchParams({ [CODE_FRAGMENT_PARAM]: code, [STATE_FRAGMENT_PARAM]: state });
    res.redirect(`${page}?google=complete#${fragment.toString()}`);
};

export const completeGoogleHealthConnection = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { code, state } = req.body ?? {};
    if (typeof code !== 'string' || typeof state !== 'string') {
        sendErrorKey(res, 400, 'googleHealth.invalidState');
        return;
    }
    try {
        const userId = currentUserId(req);
        await completeConnection(userId, connectCookie.read(req), code, state);
        // Only now: a failed attempt must not break a flow pending in another tab.
        connectCookie.clear(res);
        // The first sync loads the full history; the page shows its progress via the status.
        startSync(userId);
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Google Health connection failed');
    }
};

export const triggerGoogleHealthSync = (req: AuthenticatedRequest, res: Response): void => {
    try {
        res.status(202).json({ started: startSync(currentUserId(req)) });
    } catch (error) {
        sendError(res, error, 'Google Health sync failed');
    }
};

export const disconnectGoogleHealth = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await disconnect(currentUserId(req));
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Google Health disconnect failed');
    }
};
