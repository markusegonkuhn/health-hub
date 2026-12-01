import cron from 'node-cron';
import { appConfig } from '../../config/app.config';
import { logger } from '../../utilities/logger';
import { completePendingDeletions } from './account-deletion.service';

const SWEEP_CRON = '29 * * * *';

const sweep = (): void => {
    completePendingDeletions().catch((error: Error) => logger.error('Account deletion sweep failed', error.message));
};

/** Right after a start, in case the process died mid-deletion, and then every hour. */
export const scheduleAccountDeletionSweep = (): void => {
    sweep();
    cron.schedule(SWEEP_CRON, sweep, { timezone: appConfig.timezone });
};
