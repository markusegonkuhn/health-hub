/**
 * Pure RR-interval maths for H10 sessions (concept §5.3, §5.7). No I/O here,
 * so it can be unit-tested and later reused by the nightly metrics job.
 */

export const MIN_PLAUSIBLE_RR_MS = 300;
export const MAX_PLAUSIBLE_RR_MS = 2000;
/** An interval that differs by more than this share from its predecessor is an artefact. */
export const MAX_RELATIVE_JUMP = 0.2;

export interface CleanedRrSeries {
    intervalsMs: number[];
    removedCount: number;
}

export const removeRrArtefacts = (intervalsMs: number[]): CleanedRrSeries => {
    const kept: number[] = [];
    let previousAccepted: number | null = null;

    for (const interval of intervalsMs) {
        const isPlausible = interval >= MIN_PLAUSIBLE_RR_MS && interval <= MAX_PLAUSIBLE_RR_MS;
        if (!isPlausible) {
            continue;
        }
        const isJump =
            previousAccepted !== null &&
            Math.abs(interval - previousAccepted) / previousAccepted > MAX_RELATIVE_JUMP;
        if (isJump) {
            continue;
        }
        kept.push(interval);
        previousAccepted = interval;
    }

    return { intervalsMs: kept, removedCount: intervalsMs.length - kept.length };
};

const MIN_INTERVALS_FOR_HRV = 30;

/** Root mean square of successive differences, or null for too short a series. */
export const calculateRmssd = (intervalsMs: number[]): number | null => {
    if (intervalsMs.length < MIN_INTERVALS_FOR_HRV) {
        return null;
    }
    let sumOfSquares = 0;
    for (let index = 1; index < intervalsMs.length; index += 1) {
        const difference = intervalsMs[index] - intervalsMs[index - 1];
        sumOfSquares += difference * difference;
    }
    return Math.sqrt(sumOfSquares / (intervalsMs.length - 1));
};

export const calculateCoefficientOfVariation = (intervalsMs: number[]): number | null => {
    if (intervalsMs.length < MIN_INTERVALS_FOR_HRV) {
        return null;
    }
    const mean = intervalsMs.reduce((sum, value) => sum + value, 0) / intervalsMs.length;
    const variance =
        intervalsMs.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / intervalsMs.length;
    return Math.sqrt(variance) / mean;
};

/** Beats on each side of an interval that form its local reference. */
const LOCAL_WINDOW_BEATS = 4;
/** A premature beat arrives early: its interval is clearly shorter than the local median … */
const PREMATURE_MAX_SHARE = 0.8;
/** … and is followed by a compensatory pause that is longer than the median. */
const COMPENSATORY_MIN_SHARE = 1.1;
const MIN_INTERVALS_FOR_RHYTHM = 60;

const localMedian = (values: number[]): number => {
    const sorted = [...values].sort((left, right) => left - right);
    return sorted[Math.floor(sorted.length / 2)];
};

/**
 * Share of beats that look like premature (extra) beats: a short interval
 * followed by a compensatory long one, both judged against the local median of
 * the surrounding beats. Implausible values (lost skin contact) are dropped
 * first and never counted. Unlike the artefact share, slow breathing-related
 * swings at a low resting heart rate do not count, because they lack the
 * short-long pair.
 */
export const calculatePrematureBeatShare = (intervalsMs: number[]): number | null => {
    const plausible = intervalsMs.filter((interval) => interval >= MIN_PLAUSIBLE_RR_MS && interval <= MAX_PLAUSIBLE_RR_MS);
    if (plausible.length < MIN_INTERVALS_FOR_RHYTHM) {
        return null;
    }
    let prematureCount = 0;
    for (let index = LOCAL_WINDOW_BEATS; index < plausible.length - LOCAL_WINDOW_BEATS - 1; index += 1) {
        const surrounding = [
            ...plausible.slice(index - LOCAL_WINDOW_BEATS, index),
            ...plausible.slice(index + 2, index + 2 + LOCAL_WINDOW_BEATS),
        ];
        const reference = localMedian(surrounding);
        if (plausible[index] < PREMATURE_MAX_SHARE * reference && plausible[index + 1] > COMPENSATORY_MIN_SHARE * reference) {
            prematureCount += 1;
            index += 1;
        }
    }
    return prematureCount / plausible.length;
};
