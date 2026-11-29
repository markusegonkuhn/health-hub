import { Response } from 'express';
import { sendError } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { getHealthStatus } from './health-status.service';

export const getStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getHealthStatus(currentUserId(req)));
    } catch (error) {
        sendError(res, error, 'Health status failed');
    }
};
