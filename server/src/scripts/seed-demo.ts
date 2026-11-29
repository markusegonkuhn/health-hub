/**
 * Fills a demo database with ~200 days of invented, plausible data for one
 * person, for screenshots and for trying the app without devices.
 *
 *   MONGO_URI=mongodb://127.0.0.1:27017/healthhub_demo npm run seed:demo
 *
 * Refuses any database whose name does not contain "demo", so it can never
 * write into a real instance. Re-running replaces the demo user's data.
 */
import bcrypt from 'bcrypt';
import mongoose, { Types } from 'mongoose';
import { BloodPressureReading } from '../models/blood-pressure-reading.model';
import { DayNote } from '../models/day-note.model';
import { GoogleConnection } from '../models/google-connection.model';
import { HealthSample, SampleType } from '../models/health-sample.model';
import { LabResult } from '../models/lab-result.model';
import { PolarSession } from '../models/polar-session.model';
import { RawDayBucket } from '../models/raw-day-bucket.model';
import { User } from '../models/user.model';
import { summarizeSession, SessionInput } from '../modules/polar-sessions/polar-sessions.service';
import { addDays, startOfCalendarDay, todayCalendarDay } from '../utilities/calendar-date';

const DEMO_EMAIL = process.env.DEMO_EMAIL || 'demo@example.com';
/** Only ever used against a local demo database (see the name check below). */
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'healthhub-demo';
const DEMO_BIRTH_YEAR = 1986;
const DAYS = 200;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Deterministic noise, so every run gives the same screenshots. */
let seed = 20261129;
const random = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};
const noise = (spread: number): number => (random() * 2 - 1) * spread;
const round = (value: number, digits = 0): number => Math.round(value * 10 ** digits) / 10 ** digits;

/** Linear drift from `from` (oldest day) to `to` (today): a person slowly getting fitter. */
const drift = (from: number, to: number, index: number): number => from + ((to - from) * (DAYS - index)) / DAYS;

const sample = (userId: Types.ObjectId, type: SampleType, day: string, value: number, unit: string, raw?: unknown) => ({
    userId,
    source: type === 'body-weight' ? ('manual' as const) : ('google-health' as const),
    type,
    day,
    value,
    unit,
    raw
});

const sleepPoint = (day: string) => {
    const bedtimeMinutes = 23 * 60 + 5 + noise(25);
    const start = startOfCalendarDay(addDays(day, -1)).getTime() + bedtimeMinutes * MINUTE_MS;
    const minutesAsleep = Math.round(425 + noise(30));
    const end = start + (minutesAsleep + 25) * MINUTE_MS;
    const stages = [
        { type: 'LIGHT', share: 0.52 },
        { type: 'DEEP', share: 0.17 },
        { type: 'REM', share: 0.22 },
        { type: 'AWAKE', share: 0.09 }
    ];
    let cursor = start;
    return {
        sleep: {
            metadata: { mainSleep: true },
            interval: { startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString() },
            summary: {
                minutesAsleep,
                stagesSummary: stages.map((stage) => ({ type: stage.type, minutes: Math.round(minutesAsleep * stage.share) }))
            },
            stages: stages.map((stage) => {
                const length = (end - start) * stage.share;
                const entry = { type: stage.type, startTime: new Date(cursor).toISOString(), endTime: new Date(cursor + length).toISOString() };
                cursor += length;
                return entry;
            })
        }
    };
};

/** Beat-to-beat intervals with breathing-driven variability around `meanMs`. */
const rrSeries = (beats: number, meanMs: number, amplitudeMs: number): number[] =>
    Array.from({ length: beats }, (_, beat) => Math.round(meanMs + amplitudeMs * Math.sin(beat / 2.4) + noise(18)));

const sessionInput = (type: SessionInput['type'], startedAt: Date, rrIntervalsMs: number[], exertionEndOffsetMs?: number): SessionInput => {
    let offset = 0;
    const heartRateSamples = rrIntervalsMs
        .map((interval) => {
            offset += interval;
            return { offsetMs: offset, bpm: Math.round(60_000 / interval) };
        })
        .filter((_, index) => index % 2 === 0);
    return {
        type,
        startedAt: startedAt.toISOString(),
        endedAt: new Date(startedAt.getTime() + offset).toISOString(),
        deviceName: 'Polar H10 DEMO',
        rrIntervalsMs,
        heartRateSamples,
        exertionEndOffsetMs
    };
};

const seedDemo = async (): Promise<void> => {
    const uri = process.env.MONGO_URI ?? '';
    const databaseName = new URL(uri).pathname.slice(1);
    if (!databaseName.includes('demo')) {
        throw new Error(`Refusing to seed "${databaseName}": the database name must contain "demo".`);
    }
    await mongoose.connect(uri);

    const existing = await User.findOne({ email: DEMO_EMAIL });
    if (existing) {
        const userFilter = { userId: existing._id };
        await Promise.all(
            [HealthSample, RawDayBucket, BloodPressureReading, PolarSession, LabResult, DayNote, GoogleConnection].map((model) =>
                (model as mongoose.Model<unknown>).deleteMany(userFilter)
            )
        );
        await existing.deleteOne();
    }
    const user = await User.create({
        email: DEMO_EMAIL,
        passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
        role: 'admin',
        birthYear: DEMO_BIRTH_YEAR
    });
    const userId = user._id;
    const today = todayCalendarDay();

    const samples = [];
    const sleepBuckets = [];
    for (let index = 0; index < DAYS; index += 1) {
        const day = addDays(today, -index);
        samples.push(
            sample(userId, 'resting-heart-rate', day, round(drift(59, 55, index) + noise(1.5)), 'bpm'),
            sample(userId, 'heart-rate-variability', day, round(drift(43, 49, index) + noise(4), 1), 'ms'),
            sample(userId, 'skin-temperature-deviation', day, round(noise(0.12), 2), '°C'),
            sample(userId, 'oxygen-saturation', day, round(96.4 + noise(0.6), 1), '%'),
            sample(userId, 'respiratory-rate', day, round(14.6 + noise(0.3), 1), '/min'),
            sample(userId, 'steps', day, Math.round(8800 + noise(2600)), 'steps')
        );
        const sleep = sleepPoint(day);
        samples.push(sample(userId, 'sleep-duration', day, sleep.sleep.summary.minutesAsleep, 'min'));
        sleepBuckets.push({ userId, source: 'sleep', day, points: [sleep], pointCount: 1, fetchedAt: new Date() });
        if (index % 2 === 0) {
            samples.push(sample(userId, 'body-weight', day, round(drift(76.2, 74.6, index) + noise(0.3), 1), 'kg'));
        }
        if (index % 3 !== 1) {
            const zoneMinutes = [12, 22 + Math.round(noise(8)), 14 + Math.round(noise(6)), 6 + Math.round(noise(4)), 2];
            samples.push(sample(userId, 'training-load', day, Math.round(90 + noise(40)), 'TRIMP', { zoneMinutes, maxHeartRate: 186 }));
        }
    }
    await HealthSample.insertMany(samples);
    await RawDayBucket.insertMany(sleepBuckets);

    const readings = [];
    for (let index = 0; index < 10; index += 1) {
        const day = addDays(today, -index);
        for (const [hour, slot] of [[7, 'morning'], [19, 'evening']] as const) {
            for (let repeat = 0; repeat < 2; repeat += 1) {
                const measuredAt = new Date(startOfCalendarDay(day).getTime() + hour * HOUR_MS + repeat * 2 * MINUTE_MS);
                if (measuredAt.getTime() > Date.now()) {
                    continue;
                }
                readings.push({
                    userId,
                    measuredAt,
                    measuredOn: day,
                    slot,
                    systolic: Math.round(121 + noise(5)),
                    diastolic: Math.round(77 + noise(4)),
                    pulse: Math.round(58 + noise(4)),
                    arm: 'left',
                    source: 'manual',
                    followsProtocol: true
                });
            }
        }
    }
    await BloodPressureReading.insertMany(readings);

    const age = new Date().getFullYear() - DEMO_BIRTH_YEAR;
    const resting = sessionInput('resting', new Date(startOfCalendarDay(addDays(today, -1)).getTime() + 7.5 * HOUR_MS), rrSeries(320, 1040, 55));
    const trainingStart = new Date(startOfCalendarDay(addDays(today, -2)).getTime() + 18 * HOUR_MS);
    const effort = rrSeries(1500, 400, 6);
    const recovery = Array.from({ length: 150 }, (_, beat) => Math.round(400 + beat * 1.4 + noise(6)));
    const effortEndOffsetMs = effort.reduce((sum, interval) => sum + interval, 0);
    const training = sessionInput('training', trainingStart, [...effort, ...recovery], effortEndOffsetMs);
    for (const input of [resting, training]) {
        await PolarSession.create({
            userId,
            type: input.type,
            startedAt: new Date(input.startedAt),
            endedAt: new Date(input.endedAt),
            deviceName: input.deviceName,
            rrIntervalsMs: input.rrIntervalsMs,
            heartRateSamples: input.heartRateSamples,
            exertionEndOffsetMs: input.exertionEndOffsetMs,
            rawPackets: [],
            summary: summarizeSession(input, age)
        });
    }

    await LabResult.create({
        userId,
        takenOn: addDays(today, -60),
        source: 'manual',
        values: [
            { code: 'ldl-cholesterol', name: 'LDL', value: 104, unit: 'mg/dl', reference: '< 116' },
            { code: 'hdl-cholesterol', name: 'HDL', value: 61, unit: 'mg/dl', reference: '> 40' },
            { code: 'total-cholesterol', name: 'Cholesterin', value: 182, unit: 'mg/dl', reference: '< 200' },
            { code: 'triglycerides', name: 'Triglyceride', value: 88, unit: 'mg/dl', reference: '< 150' },
            { code: 'hba1c', name: 'HbA1c', value: 5.2, unit: '%', reference: '< 5.7' }
        ]
    });

    // Looks connected in the app; the placeholder tokens never reach Google
    // as long as the demo server runs without GOOGLE_CLIENT_ID or sync.
    await GoogleConnection.create({
        userId,
        accessToken: 'demo-placeholder',
        refreshToken: 'demo-placeholder',
        accessTokenExpiresAt: new Date(Date.now() + 365 * 24 * HOUR_MS),
        connectedAt: new Date(startOfCalendarDay(addDays(today, -DAYS)).getTime()),
        lastSyncAt: new Date(),
        requiresReconnect: false
    });

    console.log(`Demo data for ${DEMO_EMAIL}: ${samples.length} samples, ${readings.length} readings, 2 H10 sessions, 1 lab result.`);
    console.log(`Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    await mongoose.disconnect();
};

seedDemo().catch(async (error: Error) => {
    console.error(error.message);
    await mongoose.disconnect();
    process.exit(1);
});
