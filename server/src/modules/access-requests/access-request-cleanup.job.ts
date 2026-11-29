import cron from 'node-cron';
import { appConfig } from '../../config/app.config';
import { logger } from '../../utilities/logger';
import { removeExpiredRequests } from './access-requests.service';

/** Nightly, next to the photo cleanup. */
const CLEANUP_CRON = '47 3 * * *';

export const scheduleAccessRequestCleanup = (): void => {
    cron.schedule(
        CLEANUP_CRON,
        () =>
            void removeExpiredRequests()
                .then((removed) => removed > 0 && logger.info(`Removed ${removed} expired access request(s)`))
                .catch((error: Error) => logger.error('Access request cleanup failed', error.message)),
        { timezone: appConfig.timezone }
    );
};
