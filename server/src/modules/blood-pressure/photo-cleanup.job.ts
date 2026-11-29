import cron from 'node-cron';
import { appConfig } from '../../config/app.config';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { logger } from '../../utilities/logger';
import { removeUnreferencedPhotos } from './display-photo.store';

/** Nightly, when no recognition is in progress. */
const CLEANUP_CRON = '41 3 * * *';
/** A photo waits this long for its reading to be confirmed before it counts as abandoned. */
const ABANDONED_PHOTO_AGE_MS = 24 * 60 * 60 * 1000;

const removeAbandonedPhotos = async (): Promise<void> => {
    try {
        const referenced = await BloodPressureReading.distinct('photoFile', { photoFile: { $type: 'string' } });
        const removed = await removeUnreferencedPhotos(new Set(referenced as string[]), ABANDONED_PHOTO_AGE_MS);
        if (removed > 0) {
            logger.info(`Removed ${removed} photo(s) without a reading`);
        }
    } catch (error) {
        logger.error('Photo cleanup failed', (error as Error).message);
    }
};

/** Photos of abandoned recognitions are health data with no purpose left (GDPR Art. 5, 17). */
export const schedulePhotoCleanup = (): void => {
    cron.schedule(CLEANUP_CRON, () => void removeAbandonedPhotos(), { timezone: appConfig.timezone });
};
