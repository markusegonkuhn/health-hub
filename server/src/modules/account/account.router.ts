import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { downloadExport, getAccount, getInstanceInfo, patchAccount, postConsent, removeAccount } from './account.controller';

export const accountRouter = Router();

accountRouter.get('/instance', getInstanceInfo);
accountRouter.get('/', requireAuth, getAccount);
accountRouter.patch('/', requireAuth, patchAccount);
accountRouter.post('/consent', requireAuth, postConsent);
accountRouter.get('/export', requireAuth, downloadExport);
accountRouter.delete('/', requireAuth, removeAccount);
