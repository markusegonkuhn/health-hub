import cron from 'node-cron';
import { appConfig, isGoogleHealthConfigured } from '../../config/app.config';
import { logger } from '../../utilities/logger';
import { syncAllConnections } from './google-health.service';

/** Hourly pull; the Air itself only syncs every few minutes to an hour. */
export const scheduleGoogleHealthSync = (): void => {
    if (!isGoogleHealthConfigured()) {
        logger.info('Google Health not configured, scheduled sync disabled');
        return;
    }
    const sync = (): void => {
        syncAllConnections().catch((error: Error) => logger.error('Scheduled Google Health sync failed', error.message));
    };
    cron.schedule(appConfig.google.syncCron, sync, { timezone: appConfig.timezone });
    logger.info(`Google Health sync scheduled (${appConfig.google.syncCron})`);
};
