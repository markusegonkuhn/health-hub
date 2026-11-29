import { Types } from 'mongoose';
import { z } from 'zod/v4';
import {
    HeartRateRecovery,
    HeartRateSample,
    PolarSession,
    PolarSessionDocument,
    SESSION_TYPES,
    SessionSummary
} from '../../models/polar-session.model';
import { AppError } from '../../utilities/app-error';
import { calculateCoefficientOfVariation, calculateRmssd, removeRrArtefacts } from '../../utilities/rr-analysis';
import { findUserAge } from '../account/account.service';
import { evaluateCycleTest } from '../../utilities/cycle-test';

/** Without a configured birth year the age correction assumes 35 (the nomogram's middle). */
const DEFAULT_AGE = 35;

const RECOVERY_WINDOW_MS = 60_000;
/** A sample this close to the 60 s mark still counts as "after 60 s". */
const RECOVERY_TOLERANCE_MS = 5_000;
const MAX_SESSION_HOURS = 6;
const MAX_RR_INTERVALS = MAX_SESSION_HOURS * 60 * 220;
const LIST_LIMIT = 50;
const MILLISECONDS_PER_SECOND = 1000;
/** The largest value the BLE format can carry: uint16 in 1/1024 s. */
const MAX_ENCODABLE_RR_MS = 64_000;
const MAX_ENCODABLE_BPM = 65_535;
/**
 * Outside this range a heart rate sample is a sensor artefact: the H10 sends 0
 * when it loses skin contact. Such samples stay in the raw recording but never
 * enter the summary, and they never make a whole recording invalid.
 */
const MIN_PLAUSIBLE_BPM = 25;
const MAX_PLAUSIBLE_BPM = 240;

/**
 * Checks structure only. Physiological plausibility is the summary's job,
 * otherwise one dropout would throw away minutes of good data.
 */
export const sessionInputSchema = z.object({
    type: z.enum(SESSION_TYPES),
    startedAt: z.iso.datetime({ offset: true }),
    endedAt: z.iso.datetime({ offset: true }),
    deviceName: z.string().max(80).optional(),
    rrIntervalsMs: z.array(z.number().min(0).max(MAX_ENCODABLE_RR_MS)).max(MAX_RR_INTERVALS),
    heartRateSamples: z
        .array(z.object({ offsetMs: z.number().min(0), bpm: z.number().min(0).max(MAX_ENCODABLE_BPM) }))
        .max(MAX_RR_INTERVALS),
    exertionEndOffsetMs: z.number().min(0).optional(),
    cycleTest: z.object({ watts: z.number().min(25).max(500), bodyWeightKg: z.number().min(30).max(250) }).optional(),
    rawPackets: z
        .array(
            z.object({
                offsetMs: z.number().min(0),
                flags: z.number().int().min(0).max(255),
                bpm: z.number().min(0).max(MAX_ENCODABLE_BPM),
                rrIntervalsMs: z.array(z.number().min(0).max(MAX_ENCODABLE_RR_MS)).max(16)
            })
        )
        .max(MAX_SESSION_HOURS * 60 * 60)
        .optional()
});

const isPlausibleSample = (sample: HeartRateSample): boolean =>
    sample.bpm >= MIN_PLAUSIBLE_BPM && sample.bpm <= MAX_PLAUSIBLE_BPM;

export type SessionInput = z.infer<typeof sessionInputSchema>;

const sampleNearest = (samples: HeartRateSample[], targetOffsetMs: number): HeartRateSample | null => {
    let nearest: HeartRateSample | null = null;
    for (const sample of samples) {
        if (!nearest || Math.abs(sample.offsetMs - targetOffsetMs) < Math.abs(nearest.offsetMs - targetOffsetMs)) {
            nearest = sample;
        }
    }
    return nearest;
};

/** HRR60: heart rate at the marked end of exertion minus heart rate 60 s later (concept §5.6). */
export const calculateHeartRateRecovery = (
    samples: HeartRateSample[],
    exertionEndOffsetMs: number | undefined
): HeartRateRecovery | null => {
    if (exertionEndOffsetMs === undefined) {
        return null;
    }
    const atEnd = sampleNearest(samples, exertionEndOffsetMs);
    const targetOffset = exertionEndOffsetMs + RECOVERY_WINDOW_MS;
    const after60s = sampleNearest(samples, targetOffset);
    if (!atEnd || !after60s || Math.abs(after60s.offsetMs - targetOffset) > RECOVERY_TOLERANCE_MS) {
        return null;
    }
    return {
        heartRateAtEnd: atEnd.bpm,
        heartRateAfter60s: after60s.bpm,
        drop: atEnd.bpm - after60s.bpm
    };
};

/** `age` comes from the user's profile; without it the cycle test assumes DEFAULT_AGE. */
export const summarizeSession = (input: SessionInput, age: number | null = null): SessionSummary => {
    const cleaned = removeRrArtefacts(input.rrIntervalsMs);
    const rmssd = calculateRmssd(cleaned.intervalsMs);
    const plausibleSamples = input.heartRateSamples.filter(isPlausibleSample);
    const bpms = plausibleSamples.map((sample) => sample.bpm);
    const durationSeconds = Math.round(
        (new Date(input.endedAt).getTime() - new Date(input.startedAt).getTime()) / MILLISECONDS_PER_SECOND
    );

    return {
        durationSeconds,
        meanHeartRate: bpms.length > 0 ? Math.round(bpms.reduce((sum, bpm) => sum + bpm, 0) / bpms.length) : null,
        minHeartRate: bpms.length > 0 ? Math.min(...bpms) : null,
        maxHeartRate: bpms.length > 0 ? Math.max(...bpms) : null,
        beatCount: input.rrIntervalsMs.length,
        artefactShare: input.rrIntervalsMs.length > 0 ? cleaned.removedCount / input.rrIntervalsMs.length : 0,
        rmssdMs: rmssd,
        lnRmssd: rmssd !== null && rmssd > 0 ? Math.log(rmssd) : null,
        rrCoefficientOfVariation: calculateCoefficientOfVariation(cleaned.intervalsMs),
        heartRateRecovery: calculateHeartRateRecovery(plausibleSamples, input.exertionEndOffsetMs),
        cycleTest:
            input.type === 'cycle-test' && input.cycleTest
                ? evaluateCycleTest(plausibleSamples, input.cycleTest.watts, input.cycleTest.bodyWeightKg, age ?? DEFAULT_AGE)
                : null
    };
};

export const createSession = async (userId: string, input: SessionInput): Promise<PolarSessionDocument> => {
    if (new Date(input.endedAt) <= new Date(input.startedAt)) {
        throw new AppError('polarSession.invalidTimeRange');
    }
    if (input.type === 'cycle-test' && !input.cycleTest) {
        throw new AppError('polarSession.cycleTestMissingWorkload');
    }
    return PolarSession.create({
        userId: new Types.ObjectId(userId),
        type: input.type,
        startedAt: new Date(input.startedAt),
        endedAt: new Date(input.endedAt),
        deviceName: input.deviceName,
        rrIntervalsMs: input.rrIntervalsMs,
        heartRateSamples: input.heartRateSamples,
        exertionEndOffsetMs: input.exertionEndOffsetMs,
        rawPackets: input.rawPackets ?? [],
        summary: summarizeSession(input, await findUserAge(userId))
    });
};

/** Without the raw arrays: the list only needs the summaries. */
export const listSessions = async (userId: string): Promise<PolarSessionDocument[]> =>
    PolarSession.find({ userId })
        .select('-rrIntervalsMs -heartRateSamples -rawPackets')
        .sort({ startedAt: -1 })
        .limit(LIST_LIMIT);

export const getSession = async (userId: string, sessionId: string): Promise<PolarSessionDocument> => {
    const session = Types.ObjectId.isValid(sessionId) ? await PolarSession.findOne({ _id: sessionId, userId }) : null;
    if (!session) {
        throw new AppError('polarSession.notFound', 404);
    }
    return session;
};

export const deleteSession = async (userId: string, sessionId: string): Promise<void> => {
    const session = await getSession(userId, sessionId);
    await session.deleteOne();
};
