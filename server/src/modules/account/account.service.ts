import { promises as fs } from 'fs';
import { z } from 'zod/v4';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { GoogleConnection } from '../../models/google-connection.model';
import { User, UserDocument } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { resolveDisplayPhotoPath } from '../blood-pressure/display-photo.store';
import { CURRENT_CONSENT_VERSION } from './consent';
import { USER_DATA_MODELS } from './user-data.models';

const OLDEST_BIRTH_YEAR = 1900;
const YOUNGEST_AGE = 14;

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
