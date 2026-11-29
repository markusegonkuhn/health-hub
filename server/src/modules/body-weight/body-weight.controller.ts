import { Response } from 'express';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { saveWeight, weightInputSchema } from './body-weight.service';

export const saveBodyWeight = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsedInput = weightInputSchema.safeParse(req.body);
    if (!parsedInput.success) {
        sendErrorKey(res, 400, 'bodyWeight.invalidValue');
        return;
    }
    try {
        res.json(await saveWeight(currentUserId(req), parsedInput.data));
    } catch (error) {
        sendError(res, error, 'Saving body weight failed');
    }
};
