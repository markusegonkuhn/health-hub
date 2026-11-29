/**
 * Training load from heart rate (Edwards 1993, "summated heart rate zones"):
 * every minute above 50 % of the maximum heart rate counts, weighted 1–5 by
 * zone. The cardiovascular core of what Whoop calls "strain", without a
 * proprietary scale: one hour easy (zone 1) = 60, one hour very hard = 300.
 */

/** Lower bounds of zones 1–5 as a share of the maximum heart rate. */
export const ZONE_LOWER_BOUNDS = [0.5, 0.6, 0.7, 0.8, 0.9];
export const ZONE_COUNT = ZONE_LOWER_BOUNDS.length;

/** Heart rates above this are sensor artefacts, never a real maximum. */
const MAX_PLAUSIBLE_HEART_RATE = 220;
const MIN_PLAUSIBLE_HEART_RATE = 25;

export interface DailyLoad {
    /** Edwards TRIMP: Σ minutes in zone × zone number. */
    trimp: number;
    /** Minutes spent in zones 1–5. */
    zoneMinutes: number[];
}

export const zoneFor = (heartRate: number, maxHeartRate: number): number | null => {
    const share = heartRate / maxHeartRate;
    for (let zone = ZONE_COUNT; zone >= 1; zone -= 1) {
        if (share >= ZONE_LOWER_BOUNDS[zone - 1]) {
            return zone;
        }
    }
    return null;
};

/** Load of one day from its per-minute average heart rates. */
export const dailyLoadFromMinutes = (minuteHeartRates: number[], maxHeartRate: number): DailyLoad => {
    const zoneMinutes = new Array<number>(ZONE_COUNT).fill(0);
    for (const heartRate of minuteHeartRates) {
        if (heartRate < MIN_PLAUSIBLE_HEART_RATE || heartRate > MAX_PLAUSIBLE_HEART_RATE) {
            continue;
        }
        const zone = zoneFor(heartRate, maxHeartRate);
        if (zone !== null) {
            zoneMinutes[zone - 1] += 1;
        }
    }
    const trimp = zoneMinutes.reduce((sum, minutes, index) => sum + minutes * (index + 1), 0);
    return { trimp, zoneMinutes };
};

/**
 * The maximum heart rate actually reached, robust against a single artefact:
 * the second-highest of the per-day maxima. Null when there is too little data.
 */
export const observedMaxHeartRate = (dailyMaxima: number[]): number | null => {
    const plausible = dailyMaxima.filter((value) => value <= MAX_PLAUSIBLE_HEART_RATE).sort((left, right) => right - left);
    return plausible.length >= 2 ? plausible[1] : null;
};

/** Fallback when no hard effort was ever recorded (Tanaka 2001: 208 − 0.7 × age). */
export const estimatedMaxHeartRate = (age: number): number => Math.round(208 - 0.7 * age);

export type LoadTrend = 'rising' | 'steady' | 'falling';

/**
 * Acute (7-day) against chronic (28-day) load. The ratio is an orientation,
 * not a rule: injury-risk thresholds derived from it are disputed in sports
 * science, so it only describes the direction.
 */
export const loadTrend = (acute: number, chronic: number): LoadTrend => {
    if (chronic <= 0) {
        return 'steady';
    }
    const ratio = acute / chronic;
    if (ratio > 1.3) {
        return 'rising';
    }
    return ratio < 0.8 ? 'falling' : 'steady';
};
