import { promises as fs } from 'fs';
import { Model } from 'mongoose';
import { z } from 'zod/v4';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { DayNote } from '../../models/day-note.model';
import { GoogleConnection } from '../../models/google-connection.model';
import { HealthSample } from '../../models/health-sample.model';
import { Invitation } from '../../models/invitation.model';
import { LabResult } from '../../models/lab-result.model';
import { PolarSession } from '../../models/polar-session.model';
import { RawDayBucket } from '../../models/raw-day-bucket.model';
import { User, UserDocument } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';
import { deleteDisplayPhoto, resolveDisplayPhotoPath } from '../blood-pressure/display-photo.store';
import { disconnect as disconnectGoogle } from '../google-health/google-health.service';
import { CURRENT_CONSENT_VERSION } from './consent';

const OLDEST_BIRTH_YEAR = 1900;
const YOUNGEST_AGE = 14;

/**
 * Every collection that holds a user's health data, keyed by its name in the
 * export. A new per-user model must be added here, or export and deletion miss it.
 */
const USER_DATA_MODELS: Record<string, Model<any>> = {
    bloodPressureReadings: BloodPressureReading,
    polarSessions: PolarSession,
    healthSamples: HealthSample,
    rawDayBuckets: RawDayBucket,
    dayNotes: DayNote,
    labResults: LabResult
};

export const profileInputSchema = z.object({
    birthYear: z
        .number()
        .int()
        .min(OLDEST_BIRTH_YEAR)
        .max(new Date().getFullYear() - YOUNGEST_AGE)
        .nullable()
});

export const consentInputSchema = z.object({ version: z.string().max(32) });

export interface AccountProfile {
    email: string;
    role: string;
    birthYear: number | null;
    consentVersion: string | null;
    consentAcceptedAt: Date | null;
}

export const toAccountProfile = (user: UserDocument): AccountProfile => ({
    email: user.email,
    role: user.role,
    birthYear: user.birthYear ?? null,
    consentVersion: user.consentVersion ?? null,
    consentAcceptedAt: user.consentAcceptedAt ?? null
});

/** Age for the fitness thresholds; null when the user has not given a birth year. */
export const findUserAge = async (userId: string): Promise<number | null> => {
    const user = await User.findById(userId).select('birthYear').lean();
    return user?.birthYear ? new Date().getFullYear() - user.birthYear : null;
};

export const updateProfile = async (user: UserDocument, birthYear: number | null): Promise<AccountProfile> => {
    user.birthYear = birthYear;
    await user.save();
    return toAccountProfile(user);
};

/** Only the version the app currently shows can be accepted. */
export const acceptConsent = async (user: UserDocument, version: string): Promise<AccountProfile> => {
    if (version !== CURRENT_CONSENT_VERSION) {
        throw new AppError('account.consentOutdated', 409);
    }
    user.consentVersion = version;
    user.consentAcceptedAt = new Date();
    await user.save();
    return toAccountProfile(user);
};

const readPhotoAsBase64 = async (fileName: string): Promise<string | null> => {
    try {
        return (await fs.readFile(resolveDisplayPhotoPath(fileName))).toString('base64');
    } catch {
        return null;
    }
};

/**
 * Everything stored about the user as one JSON document (GDPR Art. 15 and 20),
 * written piece by piece so a long history never has to fit in memory at once.
 */
export const writeAccountExport = async (user: UserDocument, write: (chunk: string) => void): Promise<void> => {
    const userId = String(user._id);
    write(`{"exportedAt":${JSON.stringify(new Date())},"account":${JSON.stringify(toAccountProfile(user))}`);

    const connection = await GoogleConnection.findOne({ userId }).select('-accessToken -refreshToken').lean();
    write(`,"googleConnection":${JSON.stringify(connection)}`);

    for (const [name, dataModel] of Object.entries(USER_DATA_MODELS)) {
        write(`,${JSON.stringify(name)}:[`);
        let isFirst = true;
        for await (const document of dataModel.find({ userId }).lean().cursor()) {
            write(`${isFirst ? '' : ','}${JSON.stringify(document)}`);
            isFirst = false;
        }
        write(']');
    }

    write(',"bloodPressurePhotos":[');
    const photoFiles: string[] = await BloodPressureReading.distinct('photoFile', { userId, photoFile: { $type: 'string' } });
    let isFirstPhoto = true;
    for (const fileName of photoFiles) {
        const base64 = await readPhotoAsBase64(fileName);
        if (base64) {
            write(`${isFirstPhoto ? '' : ','}${JSON.stringify({ fileName, base64 })}`);
            isFirstPhoto = false;
        }
    }
    write(']}');
};

/**
 * Erases the member and all their data (GDPR Art. 17): photos, every per-user
 * collection, the Google connection (revoked at Google), the invitation that
 * still names the address, then the account.
 * The admin cannot delete themselves here: the instance would lose its owner.
 */
export const deleteAccount = async (user: UserDocument): Promise<void> => {
    if (user.role === 'admin') {
        throw new AppError('account.adminCannotDelete', 403);
    }
    const userId = String(user._id);
    const photoFiles: string[] = await BloodPressureReading.distinct('photoFile', { userId, photoFile: { $type: 'string' } });
    for (const fileName of photoFiles) {
        await deleteDisplayPhoto(fileName);
    }
    await disconnectGoogle(userId);
    for (const dataModel of Object.values(USER_DATA_MODELS)) {
        await dataModel.deleteMany({ userId });
    }
    await Invitation.deleteMany({ email: user.email });
    await user.deleteOne();
    logger.info('Member account deleted');
};
