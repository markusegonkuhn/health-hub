import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { appConfig } from './config/app.config';
import { setupApp } from './config/app.setup';
import { connectDatabase } from './config/database';
import { ensureOwnerAccount } from './modules/auth/auth.service';
import { scheduleGoogleHealthSync } from './modules/google-health/google-health.job';
import { logger } from './utilities/logger';

const startServer = async (): Promise<void> => {
    try {
        await connectDatabase();
        await ensureOwnerAccount();
        scheduleGoogleHealthSync();
        setupApp().listen(appConfig.port, () => {
            logger.info(`Health Hub server running on http://localhost:${appConfig.port}`);
        });
    } catch (error) {
        logger.error('Failed to start server', error);
        process.exit(1);
    }
};

void startServer();
