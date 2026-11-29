import path from 'path';
import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { appConfig } from './app.config';
import { logger } from '../utilities/logger';
import { authRouter } from '../modules/auth/auth.router';
import { bloodPressureRouter } from '../modules/blood-pressure/blood-pressure.router';
import { polarSessionsRouter } from '../modules/polar-sessions/polar-sessions.router';
import { googleHealthRouter } from '../modules/google-health/google-health.router';
import { metricsRouter } from '../modules/metrics/metrics.router';
import { historyRouter } from '../modules/history/history.router';
import { journalRouter } from '../modules/journal/journal.router';
import { healthStatusRouter } from '../modules/health-status/health-status.router';
import { bodyWeightRouter } from '../modules/body-weight/body-weight.router';
import { labResultsRouter } from '../modules/lab-results/lab-results.router';
import { loadRouter } from '../modules/load/load.router';
import { accountRouter } from '../modules/account/account.router';
import { invitationsRouter } from '../modules/invitations/invitations.router';
import { accessRequestsRouter } from '../modules/access-requests/access-requests.router';

const JSON_BODY_LIMIT = '200kb';
const API_WINDOW_MS = 15 * 60 * 1000;
const MAX_API_REQUESTS_PER_WINDOW = 600;
const FRONTEND_DIST_PATH = path.resolve(__dirname, '../../../frontend/dist/frontend/browser');
/** Build output carries a content hash, so those files can be cached forever. */
const HASHED_ASSET_PATTERN = /-[A-Za-z0-9_-]{8,}\.(?:js|css)$/;
const ONE_YEAR_IN_SECONDS = 31536000;

export const setupApp = (): Express => {
    const app = express();

    app.set('trust proxy', appConfig.trustedProxies);
    app.use(
        helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    scriptSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'"],
                    // blob: for the local preview of a display photo before upload.
                    imgSrc: ["'self'", 'data:', 'blob:'],
                    connectSrc: ["'self'"],
                    fontSrc: ["'self'", 'data:'],
                    workerSrc: ["'self'"],
                    manifestSrc: ["'self'"],
                    objectSrc: ["'none'"],
                    frameAncestors: ["'none'"]
                }
            },
            crossOriginEmbedderPolicy: false
        })
    );
    app.use(cors({ origin: appConfig.corsOrigins }));

    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    app.use(
        '/api',
        rateLimit({
            windowMs: API_WINDOW_MS,
            max: MAX_API_REQUESTS_PER_WINDOW,
            standardHeaders: true,
            legacyHeaders: false,
            message: { errorKey: 'error.tooManyRequests' }
        })
    );

    // Mounted before the global JSON parser: sessions bring their own, larger limit.
    app.use('/api/polar-sessions', polarSessionsRouter);
    app.use(express.json({ limit: JSON_BODY_LIMIT }));

    app.use('/api/auth', authRouter);
    app.use('/api/account', accountRouter);
    app.use('/api/invitations', invitationsRouter);
    app.use('/api/access-requests', accessRequestsRouter);
    app.use('/api/blood-pressure', bloodPressureRouter);
    app.use('/api/google-health', googleHealthRouter);
    app.use('/api/metrics', metricsRouter);
    app.use('/api/history', historyRouter);
    app.use('/api/load', loadRouter);
    app.use('/api/journal', journalRouter);
    app.use('/api/status', healthStatusRouter);
    app.use('/api/body-weight', bodyWeightRouter);
    app.use('/api/lab-results', labResultsRouter);

    app.use('/api', (_req, res) => {
        res.status(404).json({ errorKey: 'error.endpointNotFound' });
    });

    // The built PWA; the Angular router handles deep links. The shell, the
    // manifest and the service worker revalidate, or an installed app never updates.
    app.use(
        express.static(FRONTEND_DIST_PATH, {
            setHeaders: (res, filePath) => {
                res.setHeader(
                    'Cache-Control',
                    HASHED_ASSET_PATTERN.test(filePath) ? `public, max-age=${ONE_YEAR_IN_SECONDS}, immutable` : 'no-cache'
                );
            }
        })
    );
    app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(FRONTEND_DIST_PATH, 'index.html'));
    });

    app.use((error: Error & { type?: string; status?: number }, req: Request, res: Response, _next: NextFunction) => {
        // Body-parser errors carry the raw request body: answer without logging it.
        if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
            res.status(error.status ?? 400).json({ errorKey: 'error.unexpected' });
            return;
        }
        logger.error(`Unhandled error on ${req.method} ${req.path}`, error.stack ?? error.message);
        res.status(500).json({ errorKey: 'error.unexpected' });
    });

    return app;
};
