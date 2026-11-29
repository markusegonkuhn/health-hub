import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getDayTagEffects, listDayNotes, saveDayNote } from './journal.controller';

export const journalRouter = Router();

journalRouter.use(requireAuth);
journalRouter.get('/', listDayNotes);
journalRouter.get('/effects', getDayTagEffects);
journalRouter.put('/:day', saveDayNote);
