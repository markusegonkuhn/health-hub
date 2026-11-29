import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getMetricsOverview } from './metrics.controller';

export const metricsRouter = Router();

metricsRouter.get('/overview', requireAuth, getMetricsOverview);
