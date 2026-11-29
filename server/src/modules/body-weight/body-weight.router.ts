import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { saveBodyWeight } from './body-weight.controller';

export const bodyWeightRouter = Router();

bodyWeightRouter.use(requireAuth);
bodyWeightRouter.post('/', saveBodyWeight);
