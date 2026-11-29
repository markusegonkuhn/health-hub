import { Response } from 'express';
import { logger } from '../../utilities/logger';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { createSession, deleteSession, getSession, listSessions, sessionInputSchema } from './polar-sessions.service';

export const listPolarSessions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ sessions: await listSessions(currentUserId(req)) });
    } catch (error) {
        sendError(res, error, 'Listing sessions failed');
    }
};

export const getPolarSession = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ session: await getSession(currentUserId(req), String(req.params.sessionId)) });
    } catch (error) {
        sendError(res, error, 'Loading session failed');
    }
};

export const createPolarSession = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsedInput = sessionInputSchema.safeParse(req.body);
    if (!parsedInput.success) {
        // Field paths and rule names only, never the measured values.
        const issues = parsedInput.error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')}: ${issue.code}`);
        logger.warn('Rejected H10 session', issues.join('; '));
        sendErrorKey(res, 400, 'polarSession.invalidData');
        return;
    }
    try {
        const session = await createSession(currentUserId(req), parsedInput.data);
        // Same shape as a list item: everything except the raw arrays.
        const { rrIntervalsMs: _rrIntervals, heartRateSamples: _samples, ...listItem } = session.toObject();
        res.status(201).json({ session: listItem });
    } catch (error) {
        sendError(res, error, 'Saving session failed');
    }
};

export const deletePolarSession = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await deleteSession(currentUserId(req), String(req.params.sessionId));
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Deleting session failed');
    }
};
