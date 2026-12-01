import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { exchangeGoogleSignIn, getCurrentUser, handleGoogleSignInCallback, login, logout, startGoogleSignIn } from './auth.controller';
import { requireAuth } from './auth.middleware';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

const createLoginLimiter = () =>
    rateLimit({
        windowMs: LOGIN_WINDOW_MS,
        max: MAX_LOGIN_ATTEMPTS,
        standardHeaders: true,
        legacyHeaders: false,
        message: { errorKey: 'error.tooManyAttempts' }
    });

const loginLimiter = createLoginLimiter();
/** Counted separately, or one Google sign-in would use up three attempts. */
const exchangeLimiter = createLoginLimiter();

export const authRouter = Router();

authRouter.post('/login', loginLimiter, login);
authRouter.get('/google/start', loginLimiter, startGoogleSignIn);
authRouter.get('/google/callback', loginLimiter, handleGoogleSignInCallback);
authRouter.post('/google/exchange', exchangeLimiter, exchangeGoogleSignIn);
authRouter.get('/me', requireAuth, getCurrentUser);
authRouter.post('/logout', requireAuth, logout);
