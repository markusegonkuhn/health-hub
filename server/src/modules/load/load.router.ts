import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getLoad } from './load.controller';

export const loadRouter = Router();

loadRouter.get('/', requireAuth, getLoad);
