import { HeartRateSample } from '../models/polar-session.model';

/**
 * Åstrand-Rhyming submaximal cycle test (Åstrand & Rhyming 1954, age correction
 * Åstrand 1960): six minutes at one constant workload; the steady-state heart rate
 * of minutes 5 and 6 is extrapolated to the maximal oxygen uptake. Typical error
 * about ±10–15 % for the single value; repeated under the same conditions it
 * shows the trend well. Formula for men (single-user app).
 */
export const TEST_DURATION_SECONDS = 6 * 60;
const MINUTE_FIVE = { fromSeconds: 4 * 60, toSeconds: 5 * 60 };
const MINUTE_SIX = { fromSeconds: 5 * 60, toSeconds: 6 * 60 };
/** The nomogram is only valid in this heart rate range. */
export const MIN_VALID_HEART_RATE = 125;
export const MAX_VALID_HEART_RATE = 170;
/** Minutes 5 and 6 must agree this closely, otherwise no steady state was reached. */
export const MAX_STEADY_DIFFERENCE_BPM = 5;

const MEN_REFERENCE_HEART_RATE = 195;
const MEN_HEART_RATE_INTERCEPT = 61;
/** ACSM leg cycling: VO2 (ml/kg/min) = 1.8 × work rate (kg·m/min) / body mass + 7. */
const KGM_PER_WATT = 6.12;
const ACSM_CYCLING_SLOPE = 1.8;
const ACSM_RESTING_COMPONENT = 7;
const MILLILITRES_PER_LITRE = 1000;
const MS_PER_SECOND = 1000;

/** Åstrand's age correction factors; interpolated linearly in between. */
const AGE_FACTORS: [number, number][] = [
    [15, 1.1],
    [25, 1.0],
    [35, 0.87],
    [40, 0.83],
    [45, 0.78],
    [50, 0.75],
    [55, 0.71],
    [60, 0.68],
    [65, 0.65],
];

export const ageFactor = (age: number): number => {
    const [first] = AGE_FACTORS;
    const last = AGE_FACTORS[AGE_FACTORS.length - 1];
    if (age <= first[0]) {
        return first[1];
    }
    if (age >= last[0]) {
        return last[1];
    }
    const upperIndex = AGE_FACTORS.findIndex(([factorAge]) => factorAge >= age);
    const [lowAge, lowFactor] = AGE_FACTORS[upperIndex - 1];
    const [highAge, highFactor] = AGE_FACTORS[upperIndex];
    return lowFactor + ((age - lowAge) / (highAge - lowAge)) * (highFactor - lowFactor);
};

export type CycleTestProblem = 'tooShort' | 'notSteady' | 'heartRateTooLow' | 'heartRateTooHigh';

export interface CycleTestResult {
    watts: number;
    bodyWeightKg: number;
    minuteFiveHeartRate: number | null;
    minuteSixHeartRate: number | null;
    steadyHeartRate: number | null;
    problem: CycleTestProblem | null;
    vo2maxMlPerKgMin: number | null;
}

const meanBetween = (samples: HeartRateSample[], window: { fromSeconds: number; toSeconds: number }): number | null => {
    const inside = samples
        .filter((sample) => sample.offsetMs >= window.fromSeconds * MS_PER_SECOND && sample.offsetMs < window.toSeconds * MS_PER_SECOND)
        .map((sample) => sample.bpm);
    return inside.length === 0 ? null : inside.reduce((sum, bpm) => sum + bpm, 0) / inside.length;
};

const problemFor = (minuteFive: number | null, minuteSix: number | null, steady: number | null): CycleTestProblem | null => {
    if (minuteFive === null || minuteSix === null || steady === null) {
        return 'tooShort';
    }
    if (Math.abs(minuteSix - minuteFive) > MAX_STEADY_DIFFERENCE_BPM) {
        return 'notSteady';
    }
    if (steady < MIN_VALID_HEART_RATE) {
        return 'heartRateTooLow';
    }
    return steady > MAX_VALID_HEART_RATE ? 'heartRateTooHigh' : null;
};

/** Samples are offsets from the start of the six minutes at the test workload. */
export const evaluateCycleTest = (
    samples: HeartRateSample[],
    watts: number,
    bodyWeightKg: number,
    age: number
): CycleTestResult => {
    const minuteFive = meanBetween(samples, MINUTE_FIVE);
    const minuteSix = meanBetween(samples, MINUTE_SIX);
    const steady = minuteFive !== null && minuteSix !== null ? (minuteFive + minuteSix) / 2 : null;
    const problem = problemFor(minuteFive, minuteSix, steady);
    const round = (value: number | null) => (value === null ? null : Math.round(value));

    let vo2max: number | null = null;
    if (problem === null && steady !== null) {
        const workloadVo2MlPerKgMin = (ACSM_CYCLING_SLOPE * watts * KGM_PER_WATT) / bodyWeightKg + ACSM_RESTING_COMPONENT;
        const workloadVo2Litres = (workloadVo2MlPerKgMin * bodyWeightKg) / MILLILITRES_PER_LITRE;
        const vo2maxLitres =
            workloadVo2Litres *
            ((MEN_REFERENCE_HEART_RATE - MEN_HEART_RATE_INTERCEPT) / (steady - MEN_HEART_RATE_INTERCEPT)) *
            ageFactor(age);
        vo2max = Math.round(((vo2maxLitres * MILLILITRES_PER_LITRE) / bodyWeightKg) * 10) / 10;
    }

    return {
        watts,
        bodyWeightKg,
        minuteFiveHeartRate: round(minuteFive),
        minuteSixHeartRate: round(minuteSix),
        steadyHeartRate: round(steady),
        problem,
        vo2maxMlPerKgMin: vo2max,
    };
};
