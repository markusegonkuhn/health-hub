import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getCurrentUser, handleGoogleSignInCallback, login, logout, startGoogleSignIn } from './auth.controller';
import { requireAuth } from './auth.middleware';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

const loginLimiter = rateLimit({
    windowMs: LOGIN_WINDOW_MS,
    max: MAX_LOGIN_ATTEMPTS,
    standardHeaders: true,
    legacyHeaders: false,
    message: { errorKey: 'error.tooManyAttempts' }
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, login);
authRouter.get('/google/start', loginLimiter, startGoogleSignIn);
authRouter.get('/google/callback', loginLimiter, handleGoogleSignInCallback);
authRouter.get('/me', requireAuth, getCurrentUser);
authRouter.post('/logout', requireAuth, logout);
