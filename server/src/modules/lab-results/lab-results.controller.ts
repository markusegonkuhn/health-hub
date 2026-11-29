import { Response } from 'express';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { getLatestLabResult, labResultInputSchema, saveLabResult } from './lab-results.service';

export const getLatestLab = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ labResult: await getLatestLabResult(currentUserId(req)) });
    } catch (error) {
        sendError(res, error, 'Loading lab result failed');
    }
};

export const saveLab = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsedInput = labResultInputSchema.safeParse(req.body);
    if (!parsedInput.success) {
        sendErrorKey(res, 400, 'labResults.invalidValues');
        return;
    }
    try {
        res.json({ labResult: await saveLabResult(currentUserId(req), parsedInput.data) });
    } catch (error) {
        sendError(res, error, 'Saving lab result failed');
    }
};
