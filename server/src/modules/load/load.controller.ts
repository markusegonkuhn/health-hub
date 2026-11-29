import { Response } from 'express';
import { sendError } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { getLoadOverview } from './load.service';

const DEFAULT_DAYS = 60;

export const getLoad = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getLoadOverview(currentUserId(req), Number(req.query.days) || DEFAULT_DAYS));
    } catch (error) {
        sendError(res, error, 'Load overview failed');
    }
};
