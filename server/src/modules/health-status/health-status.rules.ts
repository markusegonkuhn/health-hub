import { SampleType } from '../../models/health-sample.model';
import { BloodPressureAverage } from '../blood-pressure/blood-pressure.service';
import { EarlyWarning, SignalDeviation } from '../metrics/early-warning.service';
import { MetricFlag, NormalRange } from '../metrics/metrics.service';

/**
 * The three questions of the dashboard (concept §1), each answered with one
 * sentence and a traffic light, plus the facts that sentence rests on.
 * Thresholds are the ones from docs/concept.md and docs/auswertung.md.
 */

export type StatusLevel = 'good' | 'watch' | 'attention' | 'unknown';
export type StatusParams = Record<string, string | number>;

export interface StatusFact {
    key: string;
    params: StatusParams;
    /** null: shown for context, not judged (e.g. weight). */
    level: StatusLevel | null;
}

export interface StatusAnswer {
    level: StatusLevel;
    summaryKey: string;
    params: StatusParams;
    facts: StatusFact[];
}

// ---------- heart and circulation ----------

/** ESH: a home average needs a protocol week; below three days it is a first impression. */
export const MIN_BLOOD_PRESSURE_DAYS = 3;
export const PROTOCOL_DAYS = 7;
export const RESTING_HEART_RATE_WATCH_BPM = 5;
/**
 * Share of premature (extra) beats in a resting H10 recording, found by their
 * short-long pattern. Occasional extra beats are normal; a burden above ~10 % of
 * beats is where cardiologists look closer (Holter literature), 2–10 % is worth a
 * second recording.
 */
export const RHYTHM_WATCH_SHARE = 0.02;
export const RHYTHM_ATTENTION_SHARE = 0.1;
const PERCENT = 100;

/**
 * Blood lipids and sugar as AHA Life's Essential 8 scores them: non-HDL cholesterol
 * below 130 mg/dl is optimal, from 160 clearly raised; fasting glucose (ADA) from
 * 100 mg/dl and HbA1c from 5.7 % mark prediabetes, 126 / 6.5 % diabetes.
 * A lab report is due once a year (concept §8).
 */
export const NON_HDL_WATCH = 130;
export const NON_HDL_ATTENTION = 160;
export const GLUCOSE_WATCH = 100;
export const GLUCOSE_ATTENTION = 126;
export const HBA1C_WATCH = 5.7;
export const HBA1C_ATTENTION = 6.5;
export const LAB_DUE_DAYS = 365;

export interface LabInput {
    takenOn: string;
    ageDays: number;
    ldl: number | null;
    hdl: number | null;
    totalCholesterol: number | null;
    triglycerides: number | null;
    fastingGlucose: number | null;
    hba1c: number | null;
}

const levelAbove = (value: number | null, watch: number, attention: number): StatusLevel | null =>
    value === null ? null : value >= attention ? 'attention' : value >= watch ? 'watch' : 'good';

const nonHdlOf = (lab: LabInput): number | null =>
    lab.totalCholesterol !== null && lab.hdl !== null ? lab.totalCholesterol - lab.hdl : null;

const lipidLevel = (lab: LabInput): StatusLevel | null => levelAbove(nonHdlOf(lab), NON_HDL_WATCH, NON_HDL_ATTENTION);

/** HbA1c is the better sugar value when both exist: it averages three months. */
const sugarLevel = (lab: LabInput): StatusLevel | null =>
    lab.hba1c !== null
        ? levelAbove(lab.hba1c, HBA1C_WATCH, HBA1C_ATTENTION)
        : levelAbove(lab.fastingGlucose, GLUCOSE_WATCH, GLUCOSE_ATTENTION);

const labFacts = (lab: LabInput): StatusFact[] => {
    const facts: StatusFact[] = [];
    if (lab.ldl !== null) {
        facts.push({
            key: 'status.fact.lipids',
            params: { ldl: lab.ldl, hdl: lab.hdl ?? 0, nonHdl: nonHdlOf(lab) ?? 0, triglycerides: lab.triglycerides ?? 0, day: lab.takenOn },
            level: lipidLevel(lab),
        });
    }
    if (lab.hba1c !== null) {
        facts.push({ key: 'status.fact.hba1c', params: { value: lab.hba1c, day: lab.takenOn }, level: sugarLevel(lab) });
    } else if (lab.fastingGlucose !== null) {
        facts.push({ key: 'status.fact.glucose', params: { value: lab.fastingGlucose, day: lab.takenOn }, level: sugarLevel(lab) });
    }
    if (lab.ageDays > LAB_DUE_DAYS) {
        facts.push({ key: 'status.fact.labDue', params: { day: lab.takenOn }, level: 'watch' });
    }
    return facts;
};

export interface CardiovascularInput {
    bloodPressure: BloodPressureAverage | null;
    measuringDays: number;
    restingHeartRate: { recentMean: number; normalRange: NormalRange | null } | null;
    rhythm: { prematureShare: number; day: string } | null;
    bodyWeight: { latestKg: number; day: string; changeKg: number | null } | null;
    lab: LabInput | null;
}

const rhythmLevel = (share: number): StatusLevel =>
    share >= RHYTHM_ATTENTION_SHARE ? 'attention' : share >= RHYTHM_WATCH_SHARE ? 'watch' : 'good';

const restingHeartRateDifference = (input: CardiovascularInput['restingHeartRate']): number | null =>
    input?.normalRange ? input.recentMean - input.normalRange.center : null;

export const assessCardiovascular = (input: CardiovascularInput): StatusAnswer => {
    const { bloodPressure, restingHeartRate, rhythm, bodyWeight } = input;
    const facts: StatusFact[] = [];

    if (bloodPressure) {
        facts.push({
            key: 'status.fact.bloodPressure',
            params: { systolic: bloodPressure.systolic, diastolic: bloodPressure.diastolic, days: input.measuringDays },
            level: bloodPressure.isElevated ? 'attention' : 'good',
        });
    } else {
        facts.push({ key: 'status.fact.bloodPressureMissing', params: {}, level: 'unknown' });
    }

    const heartRateDifference = restingHeartRateDifference(restingHeartRate);
    if (restingHeartRate) {
        const range = restingHeartRate.normalRange;
        facts.push({
            key: range ? 'status.fact.restingHeartRate' : 'status.fact.restingHeartRateNoRange',
            params: range
                ? { value: Math.round(restingHeartRate.recentMean), low: Math.round(range.low), high: Math.round(range.high) }
                : { value: Math.round(restingHeartRate.recentMean) },
            level: heartRateDifference === null ? null : heartRateDifference >= RESTING_HEART_RATE_WATCH_BPM ? 'watch' : 'good',
        });
    }

    if (rhythm) {
        facts.push({
            key: 'status.fact.rhythm',
            params: { percent: Math.round(rhythm.prematureShare * PERCENT * 10) / 10, day: rhythm.day },
            level: rhythmLevel(rhythm.prematureShare),
        });
    } else {
        facts.push({ key: 'status.fact.rhythmMissing', params: {}, level: 'unknown' });
    }

    if (bodyWeight) {
        facts.push({
            key: bodyWeight.changeKg === null ? 'status.fact.bodyWeight' : 'status.fact.bodyWeightChange',
            params: { value: bodyWeight.latestKg, change: bodyWeight.changeKg ?? 0, day: bodyWeight.day },
            level: null,
        });
    }

    if (input.lab) {
        facts.push(...labFacts(input.lab));
    }
    const labLevels = input.lab ? [lipidLevel(input.lab), sugarLevel(input.lab)] : [];

    const pressure: StatusParams = bloodPressure ? { systolic: bloodPressure.systolic, diastolic: bloodPressure.diastolic } : {};
    if (bloodPressure?.isElevated) {
        return { level: 'attention', summaryKey: 'status.cardio.bloodPressureElevated', params: pressure, facts };
    }
    if (rhythm && rhythmLevel(rhythm.prematureShare) === 'attention') {
        return { level: 'attention', summaryKey: 'status.cardio.rhythmIrregular', params: {}, facts };
    }
    if (labLevels.includes('attention')) {
        return { level: 'attention', summaryKey: 'status.cardio.labHigh', params: {}, facts };
    }
    if (heartRateDifference !== null && heartRateDifference >= RESTING_HEART_RATE_WATCH_BPM) {
        return {
            level: 'watch',
            summaryKey: 'status.cardio.restingHeartRateUp',
            params: { difference: Math.round(heartRateDifference) },
            facts,
        };
    }
    if (rhythm && rhythmLevel(rhythm.prematureShare) === 'watch') {
        return { level: 'watch', summaryKey: 'status.cardio.rhythmSomeIrregular', params: {}, facts };
    }
    if (labLevels.includes('watch')) {
        return { level: 'watch', summaryKey: 'status.cardio.labElevated', params: {}, facts };
    }
    if (!bloodPressure) {
        return { level: 'unknown', summaryKey: 'status.cardio.noBloodPressure', params: {}, facts };
    }
    if (input.measuringDays < MIN_BLOOD_PRESSURE_DAYS) {
        return {
            level: 'good',
            summaryKey: 'status.cardio.normalSoFar',
            params: { ...pressure, missingDays: PROTOCOL_DAYS - input.measuringDays },
            facts,
        };
    }
    return { level: 'good', summaryKey: 'status.cardio.normal', params: pressure, facts };
};

// ---------- fitness ----------

/** HRR60 ≤ 12 bpm is linked to higher mortality (Cole 1999). */
export const SLOW_RECOVERY_BPM = 12;
/** WHO: 150 moderate minutes a week; half of it counts as clearly too little. */
export const WHO_WEEKLY_MINUTES = 150;
export const LITTLE_CARDIO_MINUTES = WHO_WEEKLY_MINUTES / 2;
/** A change smaller than this is within the estimate's day-to-day noise. */
export const VO2MAX_TREND_THRESHOLD = 2;
const METS_TO_VO2MAX = 3.5;

/**
 * Minimum fitness linked to lower risk (Kodama et al. 2009, JAMA meta-analysis):
 * for men 11 MET at 20 years, one MET less per decade (9 MET at 40, 7 at 60).
 */
export const minimumVo2maxForAge = (age: number): number =>
    Math.round((13 - age / 10) * METS_TO_VO2MAX * 10) / 10;

/** Non-exercise estimate (Uth et al. 2004): VO2max ≈ 15.3 × HRmax / HRrest, ml/kg/min. */
export const UTH_FACTOR = 15.3;
export const estimateVo2max = (maxHeartRate: number, restingHeartRate: number): number =>
    Math.round((UTH_FACTOR * maxHeartRate) / restingHeartRate * 10) / 10;

export interface FitnessInput {
    /** Measured by the Åstrand cycle test (with its day), else estimated from resting heart rate. */
    vo2max: { current: number; previous: number | null; measuredOn: string | null } | null;
    minimumVo2max: number | null;
    /** WHO-weighted minutes of the last 7 days (vigorous counts twice); null without load data. */
    activeMinutes: number | null;
    loadTrend: string | null;
    recovery: { drop: number; day: string } | null;
}

export const assessFitness = (input: FitnessInput): StatusAnswer => {
    const { vo2max, minimumVo2max, activeMinutes, recovery } = input;
    const facts: StatusFact[] = [];
    const change = vo2max?.previous != null ? Math.round((vo2max.current - vo2max.previous) * 10) / 10 : null;

    if (vo2max) {
        facts.push({
            key: vo2max.measuredOn
                ? 'status.fact.vo2maxMeasured'
                : minimumVo2max === null
                  ? 'status.fact.vo2max'
                  : 'status.fact.vo2maxWithMinimum',
            params: {
                value: Math.round(vo2max.current),
                minimum: Math.round(minimumVo2max ?? 0),
                change: change ?? 0,
                ...(vo2max.measuredOn ? { day: vo2max.measuredOn } : {}),
            },
            level:
                minimumVo2max !== null && vo2max.current < minimumVo2max
                    ? 'attention'
                    : change !== null && change <= -VO2MAX_TREND_THRESHOLD
                      ? 'watch'
                      : 'good',
        });
    } else {
        facts.push({ key: 'status.fact.vo2maxMissing', params: {}, level: 'unknown' });
    }

    if (activeMinutes !== null) {
        facts.push({
            key: 'status.fact.activeMinutes',
            params: { minutes: Math.round(activeMinutes), target: WHO_WEEKLY_MINUTES },
            level: activeMinutes >= WHO_WEEKLY_MINUTES ? 'good' : activeMinutes < LITTLE_CARDIO_MINUTES ? 'watch' : null,
        });
    }
    if (input.loadTrend) {
        facts.push({ key: `status.fact.loadTrend.${input.loadTrend}`, params: {}, level: null });
    }
    if (recovery) {
        facts.push({
            key: 'status.fact.recovery',
            params: { drop: recovery.drop, day: recovery.day },
            level: recovery.drop <= SLOW_RECOVERY_BPM ? 'attention' : 'good',
        });
    } else {
        facts.push({ key: 'status.fact.recoveryMissing', params: {}, level: 'unknown' });
    }

    if (!vo2max) {
        return { level: 'unknown', summaryKey: 'status.fitness.unknown', params: {}, facts };
    }
    const value = Math.round(vo2max.current);
    if (minimumVo2max !== null && vo2max.current < minimumVo2max) {
        return { level: 'attention', summaryKey: 'status.fitness.belowMinimum', params: { value, minimum: Math.round(minimumVo2max) }, facts };
    }
    if (recovery && recovery.drop <= SLOW_RECOVERY_BPM) {
        return { level: 'attention', summaryKey: 'status.fitness.slowRecovery', params: { drop: recovery.drop }, facts };
    }
    if (change !== null && change <= -VO2MAX_TREND_THRESHOLD) {
        return { level: 'watch', summaryKey: 'status.fitness.declining', params: { value, decline: Math.abs(change) }, facts };
    }
    if (activeMinutes !== null && activeMinutes < LITTLE_CARDIO_MINUTES) {
        return {
            level: 'watch',
            summaryKey: 'status.fitness.littleCardio',
            params: { value, minutes: Math.round(activeMinutes), target: WHO_WEEKLY_MINUTES },
            facts,
        };
    }
    return {
        level: 'good',
        summaryKey: minimumVo2max === null ? 'status.fitness.good' : 'status.fitness.goodAboveMinimum',
        params: { value, minimum: Math.round(minimumVo2max ?? 0) },
        facts,
    };
};

// ---------- early detection ----------

const NOTABLE_Z = 1;
const STRONG_Z = 2;

const signalFact = (signal: SignalDeviation): StatusFact => ({
    key: `status.fact.night.${signal.type}`,
    params: { value: signal.value, usual: signal.usual },
    level: signal.unfavourableZ >= STRONG_Z ? 'attention' : signal.unfavourableZ >= NOTABLE_Z ? 'watch' : 'good',
});

/** Comma-joined metric types; the PWA turns them into names. */
const notableSignalTypes = (signals: SignalDeviation[]): string =>
    signals
        .filter((signal) => signal.unfavourableZ >= NOTABLE_Z)
        .map((signal): SampleType => signal.type)
        .join(',');

/**
 * Sleep: a single night says little, the weekly average does (sleep debt adds up,
 * Van Dongen 2003). 7 to 9 hours is the recommendation (AASM/SRS 2015) and one of
 * the AHA's eight cardiovascular health metrics (Life's Essential 8, 2022).
 */
export const RECOMMENDED_SLEEP_MINUTES = 7 * 60;
/** A week this far below the person's own usual sleep is a real deviation. */
export const SLEEP_DEFICIT_WATCH_MINUTES = 45;

export interface SleepInput {
    lastNightMinutes: number | null;
    weekMeanMinutes: number;
    /** Mean of the previous 60 days; null until enough nights exist. */
    usualMinutes: number | null;
    /** Standard deviation of bedtime over the last 14 nights, in minutes; null for too few nights. */
    bedtimeVariabilityMinutes: number | null;
}

/**
 * Bedtime regularity (MESA, Huang et al. 2020, JACC): compared with ≤30 min, a
 * bedtime that varies by more than 60 min went with a clearly higher and more
 * than 90 min with about twice the risk of cardiovascular events.
 */
export const BEDTIME_WATCH_MINUTES = 60;
export const BEDTIME_ATTENTION_MINUTES = 90;

const bedtimeLevel = (variability: number): StatusLevel =>
    variability > BEDTIME_ATTENTION_MINUTES ? 'attention' : variability > BEDTIME_WATCH_MINUTES ? 'watch' : 'good';

const bedtimeFact = (variability: number): StatusFact => ({
    key: 'status.fact.bedtime',
    params: { variability: Math.round(variability) },
    level: bedtimeLevel(variability),
});

const sleepDeficit = (sleep: SleepInput): number =>
    sleep.usualMinutes === null ? 0 : sleep.usualMinutes - sleep.weekMeanMinutes;

const sleepFact = (sleep: SleepInput): StatusFact => ({
    key: sleep.usualMinutes === null ? 'status.fact.sleepNoUsual' : 'status.fact.sleep',
    params: {
        weekSleep: Math.round(sleep.weekMeanMinutes),
        usualSleep: Math.round(sleep.usualMinutes ?? 0),
        lastSleep: Math.round(sleep.lastNightMinutes ?? 0),
    },
    level:
        sleep.weekMeanMinutes < RECOMMENDED_SLEEP_MINUTES || sleepDeficit(sleep) >= SLEEP_DEFICIT_WATCH_MINUTES ? 'watch' : 'good',
});

export const assessEarlyDetection = (warning: EarlyWarning, flags: MetricFlag[], sleep: SleepInput | null): StatusAnswer => {
    const latest = warning.latest;
    const facts: StatusFact[] = (latest?.signals ?? []).map(signalFact);
    if (sleep) {
        facts.push(sleepFact(sleep));
    }
    if (sleep?.bedtimeVariabilityMinutes != null) {
        facts.push(bedtimeFact(sleep.bedtimeVariabilityMinutes));
    }
    const bedtimeVariability = sleep?.bedtimeVariabilityMinutes ?? null;
    flags.forEach((flag) => facts.push({ key: flag.messageKey, params: flag.params, level: 'watch' }));

    if (warning.isDataGap) {
        return { level: 'unknown', summaryKey: 'status.early.dataGap', params: { nights: warning.nightsWithoutData ?? 0 }, facts };
    }
    if (!latest) {
        return { level: 'unknown', summaryKey: 'status.early.noData', params: {}, facts };
    }
    if (latest.level === 'warning') {
        return { level: 'attention', summaryKey: 'status.early.warning', params: { signalTypes: notableSignalTypes(latest.signals) }, facts };
    }
    if (latest.level === 'attention') {
        return { level: 'watch', summaryKey: 'status.early.attention', params: { signalTypes: notableSignalTypes(latest.signals) }, facts };
    }
    if (flags.length > 0) {
        return { level: 'watch', summaryKey: flags[0].messageKey, params: flags[0].params, facts };
    }
    if (sleep && sleepDeficit(sleep) >= SLEEP_DEFICIT_WATCH_MINUTES) {
        return {
            level: 'watch',
            summaryKey: 'status.early.sleepBelowUsual',
            params: { deficit: Math.round(sleepDeficit(sleep)), weekSleep: Math.round(sleep.weekMeanMinutes) },
            facts,
        };
    }
    if (bedtimeVariability !== null && bedtimeVariability > BEDTIME_WATCH_MINUTES) {
        return {
            level: 'watch',
            summaryKey:
                bedtimeVariability > BEDTIME_ATTENTION_MINUTES ? 'status.early.bedtimeVeryIrregular' : 'status.early.bedtimeIrregular',
            params: { variability: Math.round(bedtimeVariability) },
            facts,
        };
    }
    if (sleep && sleep.weekMeanMinutes < RECOMMENDED_SLEEP_MINUTES) {
        return {
            level: 'watch',
            summaryKey: 'status.early.sleepBelowRecommendation',
            params: { weekSleep: Math.round(sleep.weekMeanMinutes) },
            facts,
        };
    }
    const lastUnusual = warning.recentNights.map((night) => night.level).lastIndexOf('attention');
    const lastWarning = warning.recentNights.map((night) => night.level).lastIndexOf('warning');
    const calmNights = warning.recentNights.length - 1 - Math.max(lastUnusual, lastWarning);
    return {
        level: 'good',
        summaryKey: calmNights === 1 ? 'status.early.normalLastNight' : 'status.early.normal',
        params: { nights: calmNights },
        facts,
    };
};

// ---------- long-term development ----------

/** Compared at the longest horizon with data: 12, else 6, else 3 months back. */
export const LONG_TERM_HORIZONS_MONTHS = [12, 6, 3];

export type LongTermSignal =
    | 'systolic-blood-pressure'
    | 'vo2max'
    | 'heart-rate-variability'
    | 'body-weight'
    | 'sleep-duration'
    | 'bedtime-variability';

/**
 * Changes that are larger than normal fluctuation and matter for health:
 * - systolic blood pressure +5 mmHg: each 10 mmHg change shifts cardiovascular risk by about a fifth (Ettehad 2016)
 * - VO2max −3.5 ml/kg/min = 1 MET: each MET is about 13 % mortality risk (Kodama 2009)
 * - HRV (RMSSD) −15 %: well beyond the smallest worthwhile change of ln RMSSD (Plews 2013)
 * - body weight +3 %: sustained gains from 3 % on affect blood pressure and metabolism (Jensen 2014, AHA/ACC)
 * - sleep −0.5 h on the monthly average: half an hour less every night is a lasting deficit, and
 *   risk rises with each hour below 7 (Cappuccio 2010)
 * - bedtime variability +30 min: one step in the MESA categories (Huang 2020)
 */
export const LONG_TERM_THRESHOLDS: Record<LongTermSignal, { change: number; isRelative: boolean; unfavourableDirection: 1 | -1 }> = {
    'systolic-blood-pressure': { change: 5, isRelative: false, unfavourableDirection: 1 },
    vo2max: { change: 3.5, isRelative: false, unfavourableDirection: -1 },
    'heart-rate-variability': { change: 0.15, isRelative: true, unfavourableDirection: -1 },
    'body-weight': { change: 0.03, isRelative: true, unfavourableDirection: 1 },
    'sleep-duration': { change: 0.5, isRelative: false, unfavourableDirection: -1 },
    'bedtime-variability': { change: 30, isRelative: false, unfavourableDirection: 1 },
};

export interface LongTermComparison {
    signal: LongTermSignal;
    months: number;
    now: number;
    before: number;
}

export type LongTermDirection = 'worse' | 'better' | 'stable';

export const directionOf = (comparison: LongTermComparison): LongTermDirection => {
    const rule = LONG_TERM_THRESHOLDS[comparison.signal];
    const change = rule.isRelative ? (comparison.now - comparison.before) / comparison.before : comparison.now - comparison.before;
    if (Math.abs(change) < rule.change) {
        return 'stable';
    }
    return Math.sign(change) === rule.unfavourableDirection ? 'worse' : 'better';
};

const FACT_DIGITS: Record<LongTermSignal, number> = {
    'systolic-blood-pressure': 0,
    vo2max: 1,
    'heart-rate-variability': 0,
    'body-weight': 1,
    'sleep-duration': 1,
    'bedtime-variability': 0,
};

const roundTo = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;

/** Some signals also have an absolute limit: a stable but irregular bedtime is still not "good". */
const isAboveAbsoluteLimit = (comparison: LongTermComparison): boolean =>
    comparison.signal === 'bedtime-variability' && comparison.now > BEDTIME_WATCH_MINUTES;

/** A signal with too little history yet, and the day from which it can be compared. */
export interface PendingSignal {
    signal: LongTermSignal;
    fromDay: string;
}

/** Several signals turning worse together carry more weight than one (as in the night check). */
export const assessLongTerm = (comparisons: LongTermComparison[], pending: PendingSignal[]): StatusAnswer => {
    const facts: StatusFact[] = comparisons.map((comparison) => {
        const digits = FACT_DIGITS[comparison.signal];
        const direction = directionOf(comparison);
        return {
            key: `status.fact.longTerm.${comparison.signal}`,
            params: {
                now: roundTo(comparison.now, digits),
                before: roundTo(comparison.before, digits),
                change: roundTo(comparison.now - comparison.before, digits),
                months: comparison.months,
            },
            level: direction === 'worse' || isAboveAbsoluteLimit(comparison) ? 'watch' : 'good',
        };
    });
    pending.forEach((entry) =>
        facts.push({ key: 'status.fact.longTerm.pending', params: { signalTypes: entry.signal, day: entry.fromDay }, level: 'unknown' })
    );
    const worse = comparisons.filter((comparison) => directionOf(comparison) === 'worse');
    const months = Math.max(0, ...comparisons.map((comparison) => comparison.months));
    const firstComparableDay = pending.map((entry) => entry.fromDay).sort()[0] ?? null;
    const signalTypes = worse.map((comparison) => comparison.signal).join(',');

    if (comparisons.length === 0) {
        return {
            level: 'unknown',
            summaryKey: firstComparableDay ? 'status.longTerm.notYetFrom' : 'status.longTerm.notYet',
            params: firstComparableDay ? { day: firstComparableDay } : {},
            facts,
        };
    }
    if (worse.length >= 2) {
        worse.forEach((comparison) => {
            const fact = facts[comparisons.indexOf(comparison)];
            fact.level = 'attention';
        });
        return { level: 'attention', summaryKey: 'status.longTerm.severalWorse', params: { months, signalTypes }, facts };
    }
    if (worse.length === 1) {
        return { level: 'watch', summaryKey: 'status.longTerm.oneWorse', params: { months, signalTypes }, facts };
    }
    // Stable is not good when a value sits above a risk limit the whole time.
    const aboveLimit = comparisons.filter(isAboveAbsoluteLimit);
    if (aboveLimit.length > 0) {
        return {
            level: 'watch',
            summaryKey: 'status.longTerm.stableAboveLimit',
            params: { months, signalTypes: aboveLimit.map((comparison) => comparison.signal).join(',') },
            facts,
        };
    }
    return { level: 'good', summaryKey: 'status.longTerm.stable', params: { months }, facts };
};
