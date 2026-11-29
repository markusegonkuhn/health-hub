import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getStatus } from './health-status.controller';

export const healthStatusRouter = Router();

healthStatusRouter.use(requireAuth);
healthStatusRouter.get('/', getStatus);
