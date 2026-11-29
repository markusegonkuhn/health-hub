import { Response } from 'express';
import { sendError } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { getOverview } from './metrics.service';

export const getMetricsOverview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getOverview(currentUserId(req)));
    } catch (error) {
        sendError(res, error, 'Metrics overview failed');
    }
};
