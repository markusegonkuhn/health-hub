import { Router } from 'express';
import { requireAdmin, requireAuth } from '../auth/auth.middleware';
import { getInvitations, postInvitation, removeInvitation } from './invitations.controller';

export const invitationsRouter = Router();

invitationsRouter.use(requireAuth, requireAdmin);
invitationsRouter.get('/', getInvitations);
invitationsRouter.post('/', postInvitation);
invitationsRouter.delete('/:invitationId', removeInvitation);
