import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAdmin, requireAuth } from '../auth/auth.middleware';
import {
    declineAccessRequest,
    getAccessRequests,
    inviteAccessRequest,
    postAccessRequest
} from './access-requests.controller';

const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;

/** The form is public; a handful per hour and address is plenty for real people. */
const submitLimiter = rateLimit({
    windowMs: REQUEST_WINDOW_MS,
    max: MAX_REQUESTS_PER_WINDOW,
    standardHeaders: true,
    legacyHeaders: false,
    message: { errorKey: 'error.tooManyAttempts' }
});

export const accessRequestsRouter = Router();

accessRequestsRouter.post('/', submitLimiter, postAccessRequest);
accessRequestsRouter.get('/', requireAuth, requireAdmin, getAccessRequests);
accessRequestsRouter.post('/:requestId/invite', requireAuth, requireAdmin, inviteAccessRequest);
accessRequestsRouter.delete('/:requestId', requireAuth, requireAdmin, declineAccessRequest);
