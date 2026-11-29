import { HydratedDocument, model, Schema, Types } from 'mongoose';
import type { CycleTestResult } from '../utilities/cycle-test';

export const SESSION_TYPES = ['training', 'resting', 'morning', 'cycle-test'] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export interface HeartRateSample {
    /** Milliseconds since the session started. */
    offsetMs: number;
    bpm: number;
}

export interface HeartRateRecovery {
    heartRateAtEnd: number;
    heartRateAfter60s: number;
    drop: number;
}

export interface SessionSummary {
    durationSeconds: number;
    meanHeartRate: number | null;
    minHeartRate: number | null;
    maxHeartRate: number | null;
    beatCount: number;
    /** Share of RR intervals removed as artefacts, 0..1. */
    artefactShare: number;
    rmssdMs: number | null;
    lnRmssd: number | null;
    /** Coefficient of variation of the cleaned RR intervals, 0..1. */
    rrCoefficientOfVariation: number | null;
    heartRateRecovery: HeartRateRecovery | null;
    /** Only for the Åstrand cycle test. */
    cycleTest?: CycleTestResult | null;
}

export interface RawStrapPacket {
    offsetMs: number;
    flags: number;
    bpm: number;
    rrIntervalsMs: number[];
}

export interface PolarSessionRecord {
    userId: Types.ObjectId;
    type: SessionType;
    startedAt: Date;
    endedAt: Date;
    deviceName?: string;
    rrIntervalsMs: number[];
    heartRateSamples: HeartRateSample[];
    /** Set when the user pressed "Belastung beendet"; starts the 60 s recovery window. */
    exertionEndOffsetMs?: number;
    /** Every strap notification as it arrived (flags byte, bpm, RR), for diagnosing contact problems. */
    rawPackets: RawStrapPacket[];
    summary: SessionSummary;
    createdAt: Date;
    updatedAt: Date;
}

const heartRateSampleSchema = new Schema<HeartRateSample>(
    { offsetMs: { type: Number, required: true }, bpm: { type: Number, required: true } },
    { _id: false }
);

const heartRateRecoverySchema = new Schema<HeartRateRecovery>(
    {
        heartRateAtEnd: { type: Number, required: true },
        heartRateAfter60s: { type: Number, required: true },
        drop: { type: Number, required: true }
    },
    { _id: false }
);

const cycleTestResultSchema = new Schema<CycleTestResult>(
    {
        watts: { type: Number, required: true },
        bodyWeightKg: { type: Number, required: true },
        minuteFiveHeartRate: { type: Number, default: null },
        minuteSixHeartRate: { type: Number, default: null },
        steadyHeartRate: { type: Number, default: null },
        problem: { type: String, default: null },
        vo2maxMlPerKgMin: { type: Number, default: null }
    },
    { _id: false }
);

const sessionSummarySchema = new Schema<SessionSummary>(
    {
        durationSeconds: { type: Number, required: true },
        meanHeartRate: { type: Number, default: null },
        minHeartRate: { type: Number, default: null },
        maxHeartRate: { type: Number, default: null },
        beatCount: { type: Number, required: true },
        artefactShare: { type: Number, required: true },
        rmssdMs: { type: Number, default: null },
        lnRmssd: { type: Number, default: null },
        rrCoefficientOfVariation: { type: Number, default: null },
        heartRateRecovery: { type: heartRateRecoverySchema, default: null },
        cycleTest: { type: cycleTestResultSchema, default: null }
    },
    { _id: false }
);

const polarSessionSchema = new Schema<PolarSessionRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        type: { type: String, enum: SESSION_TYPES, required: true },
        startedAt: { type: Date, required: true },
        endedAt: { type: Date, required: true },
        deviceName: { type: String },
        rrIntervalsMs: { type: [Number], default: [] },
        heartRateSamples: { type: [heartRateSampleSchema], default: [] },
        exertionEndOffsetMs: { type: Number },
        rawPackets: {
            type: [{ offsetMs: Number, flags: Number, bpm: Number, rrIntervalsMs: [Number], _id: false }],
            default: []
        },
        summary: { type: sessionSummarySchema, required: true }
    },
    { timestamps: true, collection: 'sessions' }
);

polarSessionSchema.index({ userId: 1, startedAt: -1 });

export type PolarSessionDocument = HydratedDocument<PolarSessionRecord>;

export const PolarSession = model<PolarSessionRecord>('PolarSession', polarSessionSchema);
