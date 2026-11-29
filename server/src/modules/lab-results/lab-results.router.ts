import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getLatestLab, saveLab } from './lab-results.controller';

export const labResultsRouter = Router();

labResultsRouter.use(requireAuth);
labResultsRouter.get('/latest', getLatestLab);
labResultsRouter.post('/', saveLab);
