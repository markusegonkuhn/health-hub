import { Request, Response } from 'express';
import { appConfig } from '../../config/app.config';
import { logger } from '../../utilities/logger';
import { sendError } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { completeConnection, createConnectUrl, disconnect, getStatus, startSync } from './google-health.service';

/** Where the browser lands after Google's consent screen. */
const CONNECTIONS_PAGE = '/connections';

export const getGoogleHealthStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getStatus(currentUserId(req)));
    } catch (error) {
        sendError(res, error, 'Google Health status failed');
    }
};

export const getGoogleHealthConnectUrl = (req: AuthenticatedRequest, res: Response): void => {
    try {
        res.json({ url: createConnectUrl(currentUserId(req)) });
    } catch (error) {
        sendError(res, error, 'Google Health connect URL failed');
    }
};

/** Public: Google redirects the browser here, without our bearer token. */
export const handleGoogleHealthCallback = async (req: Request, res: Response): Promise<void> => {
    const { code, state, error } = req.query;
    const redirectWith = (result: string): void =>
        res.redirect(`${appConfig.appUrl}${CONNECTIONS_PAGE}?google=${result}`);

    if (typeof code !== 'string' || typeof state !== 'string') {
        redirectWith(error === 'access_denied' ? 'denied' : 'failed');
        return;
    }
    try {
        const userId = await completeConnection(code, state);
        // The first sync loads the full history; the page shows its progress via the status.
        startSync(userId);
        redirectWith('connected');
    } catch (callbackError) {
        logger.error('Google Health callback failed', callbackError);
        redirectWith('failed');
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
