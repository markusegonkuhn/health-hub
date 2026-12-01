import { Types } from 'mongoose';
import { AccessRequest } from '../../models/access-request.model';
import { AccountDeletion } from '../../models/account-deletion.model';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { Invitation } from '../../models/invitation.model';
import { SignInCode } from '../../models/sign-in-code.model';
import { User, UserDocument } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';
import { deleteDisplayPhoto } from '../blood-pressure/display-photo.store';
import { disconnect as disconnectGoogle } from '../google-health/google-health.service';
import { USER_DATA_MODELS } from './user-data.models';

/** Far longer than any request or sync that was under way when the account went. */
const MARKER_LIFETIME_MS = 48 * 60 * 60 * 1000;

/** Everything stored for one id. Safe to repeat; stops a running sync before it deletes. */
const eraseUserData = async (userId: string): Promise<void> => {
    await disconnectGoogle(userId);
    const photoFiles: string[] = await BloodPressureReading.distinct('photoFile', { userId, photoFile: { $type: 'string' } });
    let photoError: unknown = null;
    for (const fileName of photoFiles) {
        // A file that cannot be removed must not keep everything else in place.
        await deleteDisplayPhoto(fileName).catch((error: unknown) => {
            photoError = error;
        });
    }
    if (photoError) {
        logger.error('A photo of a deleted account could not be removed', (photoError as Error).message);
    }
    for (const dataModel of Object.values(USER_DATA_MODELS)) {
        await dataModel.deleteMany({ userId });
    }
    await SignInCode.deleteMany({ userId });
};

/**
 * Erases a member and all their data (GDPR Art. 17). The account goes first: from
 * then on no request is authorised and no sync starts. The marker lets the
 * hourly sweep finish what a late write or a crash leaves behind.
 * The admin cannot delete themselves here: the instance would lose its owner.
 */
export const deleteAccount = async (user: UserDocument): Promise<void> => {
    if (user.role === 'admin') {
        throw new AppError('account.adminCannotDelete', 403);
    }
    await AccountDeletion.updateOne({ userId: user._id }, { $set: { requestedAt: new Date() } }, { upsert: true });
    try {
        // Before the account: afterwards nothing would lead back to the address.
        await Invitation.deleteMany({ email: user.email });
        await AccessRequest.deleteMany({ email: user.email });
        await User.deleteOne({ _id: user._id });
    } catch (error) {
        // The marker stays: the deletion may have gone through although the answer got
        // lost. The sweep erases only if the account is really gone.
        logger.error('Deleting the account failed', (error as Error).message);
        throw error;
    }
    try {
        await eraseUserData(String(user._id));
        logger.info('Member account deleted');
    } catch (error) {
        logger.error('Account erasure incomplete, the sweep will finish it', (error as Error).message);
    }
};

const completeDeletion = async (userId: Types.ObjectId, requestedAt: Date): Promise<void> => {
    const isExpired = Date.now() - requestedAt.getTime() > MARKER_LIFETIME_MS;
    // From the primary: a lagging secondary could miss an account that exists.
    if (await User.exists({ _id: userId }).read('primary')) {
        // The account was not deleted after all; never touch the data of an existing one.
        logger.warn('Deletion marker for an existing account ignored');
    } else {
        await eraseUserData(String(userId));
    }
    if (isExpired) {
        // Only this very request: the user may have asked again in the meantime.
        await AccountDeletion.deleteOne({ userId, requestedAt });
    }
};

/** Only ids with a marker are ever erased, never "everything without a user". */
export const completePendingDeletions = async (): Promise<void> => {
    const pending = await AccountDeletion.find().lean();
    for (const { userId, requestedAt } of pending) {
        try {
            await completeDeletion(userId, requestedAt);
        } catch (error) {
            logger.error('Completing an account deletion failed', (error as Error).message);
        }
    }
};
