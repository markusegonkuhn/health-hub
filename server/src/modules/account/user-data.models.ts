import { Model } from 'mongoose';
import { BloodPressureReading } from '../../models/blood-pressure-reading.model';
import { DayNote } from '../../models/day-note.model';
import { HealthSample } from '../../models/health-sample.model';
import { LabResult } from '../../models/lab-result.model';
import { PolarSession } from '../../models/polar-session.model';
import { RawDayBucket } from '../../models/raw-day-bucket.model';

/**
 * Every collection that holds a user's health data, keyed by its name in the
 * export. A new per-user model must be added here, or export and deletion miss it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const USER_DATA_MODELS: Record<string, Model<any>> = {
    bloodPressureReadings: BloodPressureReading,
    polarSessions: PolarSession,
    healthSamples: HealthSample,
    rawDayBuckets: RawDayBucket,
    dayNotes: DayNote,
    labResults: LabResult
};
