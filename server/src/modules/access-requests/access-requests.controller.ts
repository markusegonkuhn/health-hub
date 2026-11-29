import { Request, Response } from 'express';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import {
    accessRequestInputSchema,
    declineRequest,
    inviteFromRequest,
    listAccessRequests,
    submitAccessRequest
} from './access-requests.service';

export const postAccessRequest = async (req: Request, res: Response): Promise<void> => {
    const parsed = accessRequestInputSchema.safeParse(req.body);
    if (!parsed.success) {
        sendErrorKey(res, 400, 'accessRequests.invalidEmail');
        return;
    }
    try {
        await submitAccessRequest(parsed.data);
        res.status(201).json({ received: true });
    } catch (error) {
        sendError(res, error, 'Submitting access request failed');
    }
};

export const getAccessRequests = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ accessRequests: await listAccessRequests() });
    } catch (error) {
        sendError(res, error, 'Listing access requests failed');
    }
};

export const inviteAccessRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await inviteFromRequest(currentUserId(req), String(req.params.requestId));
        res.json({ accessRequests: await listAccessRequests() });
    } catch (error) {
        sendError(res, error, 'Inviting from access request failed');
    }
};

export const declineAccessRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await declineRequest(String(req.params.requestId));
        res.json({ accessRequests: await listAccessRequests() });
    } catch (error) {
        sendError(res, error, 'Declining access request failed');
    }
};
