import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { appConfig } from './config/app.config';
import { findInsecureSettings } from './config/config-check';
import { setupApp } from './config/app.setup';
import { connectDatabase } from './config/database';
import { scheduleAccountDeletionSweep } from './modules/account/account-deletion.job';
import { ensureOwnerAccount } from './modules/auth/auth.service';
import { scheduleAccessRequestCleanup } from './modules/access-requests/access-request-cleanup.job';
import { schedulePhotoCleanup } from './modules/blood-pressure/photo-cleanup.job';
import { scheduleGoogleHealthSync } from './modules/google-health/google-health.job';
import { logger } from './utilities/logger';

const startServer = async (): Promise<void> => {
    const insecureSettings = findInsecureSettings(appConfig);
    if (insecureSettings.length > 0) {
        insecureSettings.forEach((problem) => logger.error(problem));
        process.exit(1);
    }
    try {
        await connectDatabase();
        await ensureOwnerAccount();
        scheduleGoogleHealthSync();
        schedulePhotoCleanup();
        scheduleAccessRequestCleanup();
        scheduleAccountDeletionSweep();
        setupApp().listen(appConfig.port, appConfig.host, () => {
            logger.info(`Health Hub server running on http://${appConfig.host}:${appConfig.port}`);
        });
    } catch (error) {
        logger.error('Failed to start server', error);
        process.exit(1);
    }
};

void startServer();
