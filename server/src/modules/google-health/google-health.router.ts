import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import {
    completeGoogleHealthConnection,
    disconnectGoogleHealth,
    getGoogleHealthConnectUrl,
    getGoogleHealthStatus,
    handleGoogleHealthCallback,
    triggerGoogleHealthSync
} from './google-health.controller';

export const googleHealthRouter = Router();

googleHealthRouter.get('/callback', handleGoogleHealthCallback);
googleHealthRouter.get('/status', requireAuth, getGoogleHealthStatus);
googleHealthRouter.get('/connect-url', requireAuth, getGoogleHealthConnectUrl);
googleHealthRouter.post('/complete', requireAuth, completeGoogleHealthConnection);
googleHealthRouter.post('/sync', requireAuth, triggerGoogleHealthSync);
googleHealthRouter.delete('/', requireAuth, disconnectGoogleHealth);
