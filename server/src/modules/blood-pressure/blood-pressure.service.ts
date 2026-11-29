import { Types } from 'mongoose';
import { z } from 'zod/v4';
import {
    ARMS,
    BloodPressureReading,
    BloodPressureReadingDocument,
    MEASUREMENT_SLOTS,
    MeasurementSlot
} from '../../models/blood-pressure-reading.model';
import { AppError } from '../../utilities/app-error';
import { addDays, hourInTimezone, toCalendarDay, todayCalendarDay } from '../../utilities/calendar-date';
import { deleteDisplayPhoto, PHOTO_FILE_PATTERN, resolveDisplayPhotoPath } from './display-photo.store';

/** ESH threshold for the home measurement average (concept §5.1). */
export const HOME_BP_ELEVATED_SYSTOLIC = 135;
export const HOME_BP_ELEVATED_DIASTOLIC = 85;
const SUMMARY_WINDOW_DAYS = 7;
const MORNING_ENDS_AT_HOUR = 12;
const EVENING_STARTS_AT_HOUR = 16;
const DEFAULT_LIST_DAYS = 30;

export const readingInputSchema = z.object({
    measuredAt: z.iso.datetime({ offset: true }).optional(),
    slot: z.enum(MEASUREMENT_SLOTS).optional(),
    systolic: z.number().int().min(60).max(260),
    diastolic: z.number().int().min(30).max(160),
    pulse: z.number().int().min(30).max(220).optional(),
    arm: z.enum(ARMS).optional(),
    photoFile: z.string().regex(PHOTO_FILE_PATTERN).optional(),
    recognizedValues: z
        .object({
            systolic: z.number().int().nullable(),
            diastolic: z.number().int().nullable(),
            pulse: z.number().int().nullable()
        })
        .optional(),
    note: z.string().max(500).optional(),
    followsProtocol: z.boolean().optional()
});

export const readingPatchSchema = z.object({ followsProtocol: z.boolean() });

export type ReadingInput = z.infer<typeof readingInputSchema>;

export const slotForTime = (moment: Date): MeasurementSlot => {
    const hour = hourInTimezone(moment);
    if (hour < MORNING_ENDS_AT_HOUR) {
        return 'morning';
    }
    return hour >= EVENING_STARTS_AT_HOUR ? 'evening' : 'other';
};

export const createReading = async (
    userId: string,
    input: ReadingInput
): Promise<BloodPressureReadingDocument> => {
    if (input.systolic <= input.diastolic) {
        throw new AppError('bloodPressure.systolicMustExceedDiastolic');
    }
    // A photo name is random, but it must never end up attached to someone else's reading.
    if (input.photoFile && (await BloodPressureReading.exists({ photoFile: input.photoFile }))) {
        throw new AppError('bloodPressure.photoNotFound', 404);
    }
    const measuredAt = input.measuredAt ? new Date(input.measuredAt) : new Date();
    return BloodPressureReading.create({
        userId: new Types.ObjectId(userId),
        measuredAt,
        measuredOn: toCalendarDay(measuredAt),
        slot: input.slot ?? slotForTime(measuredAt),
        systolic: input.systolic,
        diastolic: input.diastolic,
        pulse: input.pulse,
        arm: input.arm,
        source: input.photoFile ? 'photo' : 'manual',
        photoFile: input.photoFile,
        recognizedValues: input.recognizedValues,
        note: input.note,
        followsProtocol: input.followsProtocol ?? true
    });
};

export const listReadings = async (
    userId: string,
    fromDay?: string,
    toDay?: string
): Promise<BloodPressureReadingDocument[]> => {
    const to = toDay ?? todayCalendarDay();
    const from = fromDay ?? addDays(to, -DEFAULT_LIST_DAYS);
    return BloodPressureReading.find({ userId, measuredOn: { $gte: from, $lte: to } }).sort({ measuredAt: -1 });
};

export const setFollowsProtocol = async (
    userId: string,
    readingId: string,
    followsProtocol: boolean
): Promise<BloodPressureReadingDocument> => {
    const reading = Types.ObjectId.isValid(readingId)
        ? await BloodPressureReading.findOneAndUpdate({ _id: readingId, userId }, { followsProtocol }, { new: true })
        : null;
    if (!reading) {
        throw new AppError('bloodPressure.readingNotFound', 404);
    }
    return reading;
};

/** The photo of one of the user's own readings; any other name is "not found". */
export const resolveOwnPhotoPath = async (userId: string, photoFile: string): Promise<string> => {
    const path = resolveDisplayPhotoPath(photoFile);
    if (!(await BloodPressureReading.exists({ userId, photoFile }))) {
        throw new AppError('bloodPressure.photoNotFound', 404);
    }
    return path;
};

export const deleteReading = async (userId: string, readingId: string): Promise<void> => {
    if (!Types.ObjectId.isValid(readingId)) {
        throw new AppError('bloodPressure.readingNotFound', 404);
    }
    const deleted = await BloodPressureReading.findOneAndDelete({ _id: readingId, userId });
    if (!deleted) {
        throw new AppError('bloodPressure.readingNotFound', 404);
    }
    if (deleted.photoFile) {
        await deleteDisplayPhoto(deleted.photoFile);
    }
};

export interface BloodPressureAverage {
    systolic: number;
    diastolic: number;
    pulse: number | null;
    readingCount: number;
    dayCount: number;
    /** First day of the window, dropped as ESH demands when more days exist. */
    excludedDay: string | null;
    /** Readings left out because they were not taken by the protocol. */
    skippedCount: number;
    isElevated: boolean;
}

export interface BloodPressureSummary {
    today: string;
    todaySlots: Record<MeasurementSlot, number>;
    lastSevenDays: BloodPressureAverage | null;
    /** Days with at least one reading in the last seven, counting today. */
    measuringDays: number;
    latestReading: BloodPressureReadingDocument | null;
}

const average = (values: number[]): number => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

/**
 * ESH home protocol: drop the first day, average everything else. Outside a
 * full protocol week this is still the best available estimate.
 */
export const calculateHomeAverage = (
    allReadings: Pick<BloodPressureReadingDocument, 'measuredOn' | 'systolic' | 'diastolic' | 'pulse' | 'followsProtocol'>[]
): BloodPressureAverage | null => {
    const readings = allReadings.filter((reading) => reading.followsProtocol !== false);
    const skippedCount = allReadings.length - readings.length;
    const days = [...new Set(readings.map((reading) => reading.measuredOn))].sort();
    if (days.length === 0) {
        return null;
    }
    const excludedDay = days.length > 1 ? days[0] : null;
    const counted = readings.filter((reading) => reading.measuredOn !== excludedDay);
    const pulses = counted.map((reading) => reading.pulse).filter((pulse): pulse is number => pulse != null);
    const systolic = average(counted.map((reading) => reading.systolic));
    const diastolic = average(counted.map((reading) => reading.diastolic));
    return {
        systolic,
        diastolic,
        pulse: pulses.length > 0 ? average(pulses) : null,
        readingCount: counted.length,
        dayCount: days.length - (excludedDay ? 1 : 0),
        excludedDay,
        skippedCount,
        isElevated: systolic >= HOME_BP_ELEVATED_SYSTOLIC || diastolic >= HOME_BP_ELEVATED_DIASTOLIC
    };
};

export const getSummary = async (userId: string): Promise<BloodPressureSummary> => {
    const today = todayCalendarDay();
    const windowReadings = await listReadings(userId, addDays(today, -(SUMMARY_WINDOW_DAYS - 1)), today);
    const todaySlots: Record<MeasurementSlot, number> = { morning: 0, evening: 0, other: 0 };
    windowReadings
        .filter((reading) => reading.measuredOn === today)
        .forEach((reading) => {
            todaySlots[reading.slot] += 1;
        });

    return {
        today,
        todaySlots,
        lastSevenDays: calculateHomeAverage(windowReadings),
        measuringDays: new Set(windowReadings.map((reading) => reading.measuredOn)).size,
        latestReading:
            windowReadings[0] ?? (await BloodPressureReading.findOne({ userId }).sort({ measuredAt: -1 }))
    };
};
