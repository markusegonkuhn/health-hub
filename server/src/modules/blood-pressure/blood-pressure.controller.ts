import { Response } from 'express';
import { AppError } from '../../utilities/app-error';
import { CALENDAR_DAY_PATTERN } from '../../utilities/calendar-date';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { canRecognizePhotos } from '../auth/auth.service';
import {
    createReading,
    deleteReading,
    getSummary,
    listReadings,
    readingInputSchema,
    readingPatchSchema,
    resolveOwnPhotoPath,
    setFollowsProtocol
} from './blood-pressure.service';
import { detectImageType, storeDisplayPhoto } from './display-photo.store';
import { recognizeDisplayValues } from './display-recognition.service';

const optionalDay = (value: unknown): string | undefined =>
    typeof value === 'string' && CALENDAR_DAY_PATTERN.test(value) ? value : undefined;

export const listBloodPressureReadings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const readings = await listReadings(currentUserId(req), optionalDay(req.query.from), optionalDay(req.query.to));
        res.json({ readings });
    } catch (error) {
        sendError(res, error, 'Listing blood pressure readings failed');
    }
};

export const getBloodPressureSummary = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json(await getSummary(currentUserId(req)));
    } catch (error) {
        sendError(res, error, 'Blood pressure summary failed');
    }
};

export const createBloodPressureReading = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsedInput = readingInputSchema.safeParse(req.body);
    if (!parsedInput.success) {
        sendErrorKey(res, 400, 'bloodPressure.invalidValues');
        return;
    }
    try {
        res.status(201).json({ reading: await createReading(currentUserId(req), parsedInput.data) });
    } catch (error) {
        sendError(res, error, 'Saving blood pressure reading failed');
    }
};

export const deleteBloodPressureReading = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await deleteReading(currentUserId(req), String(req.params.readingId));
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Deleting blood pressure reading failed');
    }
};

export const updateBloodPressureReading = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsedPatch = readingPatchSchema.safeParse(req.body);
    if (!parsedPatch.success) {
        sendErrorKey(res, 400, 'bloodPressure.invalidValues');
        return;
    }
    try {
        const reading = await setFollowsProtocol(
            currentUserId(req),
            String(req.params.readingId),
            parsedPatch.data.followsProtocol
        );
        res.json({ reading });
    } catch (error) {
        sendError(res, error, 'Updating blood pressure reading failed');
    }
};

/** Stores the photo first, so it is kept even when the recognition fails. */
export const recognizeBloodPressurePhoto = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Checked before anything is stored: a member's photo never reaches the disk or the Claude API.
    if (!canRecognizePhotos(req.currentUser!)) {
        sendErrorKey(res, 403, 'bloodPressure.recognitionAdminOnly');
        return;
    }
    const photo = req.file;
    const mediaType = photo ? detectImageType(photo.buffer) : null;
    if (!photo || !mediaType) {
        sendErrorKey(res, 400, 'bloodPressure.photoMissing');
        return;
    }
    try {
        const photoFile = await storeDisplayPhoto(photo.buffer, mediaType);
        try {
            const recognizedValues = await recognizeDisplayValues(photo.buffer, mediaType);
            res.json({ photoFile, recognizedValues });
        } catch (error) {
            if (!(error instanceof AppError)) {
                throw error;
            }
            res.status(error.statusCode).json({ errorKey: error.messageKey, photoFile });
        }
    } catch (error) {
        sendError(res, error, 'Photo recognition failed');
    }
};

export const sendBloodPressurePhoto = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        const photoPath = await resolveOwnPhotoPath(currentUserId(req), String(req.params.photoFile));
        res.sendFile(photoPath, (error) => {
            if (error && !res.headersSent) {
                sendErrorKey(res, 404, 'bloodPressure.photoNotFound');
            }
        });
    } catch (error) {
        sendError(res, error, 'Sending photo failed');
    }
};
