import { Response } from 'express';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { createInvitation, deleteInvitation, invitationInputSchema, listInvitations } from './invitations.service';

export const getInvitations = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ invitations: await listInvitations() });
    } catch (error) {
        sendError(res, error, 'Listing invitations failed');
    }
};

export const postInvitation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsed = invitationInputSchema.safeParse(req.body);
    if (!parsed.success) {
        sendErrorKey(res, 400, 'invitations.invalidEmail');
        return;
    }
    try {
        await createInvitation(currentUserId(req), parsed.data.email);
        res.status(201).json({ invitations: await listInvitations() });
    } catch (error) {
        sendError(res, error, 'Creating invitation failed');
    }
};

export const removeInvitation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await deleteInvitation(String(req.params.invitationId));
        res.json({ invitations: await listInvitations() });
    } catch (error) {
        sendError(res, error, 'Deleting invitation failed');
    }
};
