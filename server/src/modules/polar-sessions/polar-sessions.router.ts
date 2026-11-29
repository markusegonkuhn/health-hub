import express, { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import {
    createPolarSession,
    deletePolarSession,
    getPolarSession,
    listPolarSessions
} from './polar-sessions.controller';

/** A long training carries tens of thousands of RR intervals. */
const SESSION_BODY_LIMIT = '4mb';

export const polarSessionsRouter = Router();

polarSessionsRouter.use(requireAuth);
polarSessionsRouter.get('/', listPolarSessions);
polarSessionsRouter.get('/:sessionId', getPolarSession);
polarSessionsRouter.post('/', express.json({ limit: SESSION_BODY_LIMIT }), createPolarSession);
polarSessionsRouter.delete('/:sessionId', deletePolarSession);
