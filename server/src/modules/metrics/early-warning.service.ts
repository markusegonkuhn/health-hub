import { HealthSample, SampleType } from '../../models/health-sample.model';
import { addDays, daysBetween, todayCalendarDay } from '../../utilities/calendar-date';
import { mean, standardDeviation } from '../../utilities/baseline';

/**
 * Early warning from several night signals at once (docs/auswertung.md, Stufe 1).
 *
 * Each signal is compared with the person's own previous 60 days in standard
 * deviations ("z"). Wearable infection studies (Mishra 2020, Radin 2020,
 * Smarr 2020) found the combination far more reliable than any single value:
 * one low HRV night is noise, three signals moving together rarely are.
 */

export const NIGHT_SIGNALS: SampleType[] = [
    'resting-heart-rate',
    'heart-rate-variability',
    'skin-temperature-deviation',
    'respiratory-rate'
];

/** +1 when a rise is unfavourable, −1 when a fall is. */
const UNFAVOURABLE_DIRECTION: Record<string, 1 | -1> = {
    'resting-heart-rate': 1,
    'heart-rate-variability': -1,
    'skin-temperature-deviation': 1,
    'respiratory-rate': 1
};

const BASELINE_DAYS = 60;
const MIN_BASELINE_VALUES = 14;
/** Signals needed for a night to be assessed at all. */
const MIN_SIGNALS_PER_NIGHT = 2;
/** z at which one signal counts as clearly unfavourable. */
const NOTABLE_Z = 1;
const STRONG_Z = 2;
const HISTORY_NIGHTS = 14;
/** More missing nights than this and the warning cannot work: say so. */
const MAX_SILENT_NIGHTS = 2;
const LOG_SCALE_SIGNALS = new Set(['heart-rate-variability']);

export type WarningLevel = 'normal' | 'attention' | 'warning';

export interface SignalDeviation {
    type: SampleType;
    value: number;
    /** The person's usual value: mean of the previous 60 days (geometric for HRV). */
    usual: number;
    /** Standard deviations away from usual, positive = unfavourable. */
    unfavourableZ: number;
}

export interface NightAssessment {
    day: string;
    level: WarningLevel;
    signals: SignalDeviation[];
}

export interface EarlyWarning {
    latest: NightAssessment | null;
    recentNights: { day: string; level: WarningLevel }[];
    /** Nights since the last assessable one; > 2 means the warning is blind. */
    nightsWithoutData: number | null;
    isDataGap: boolean;
}

type ValuesByDay = Map<string, number>;

/** HRV is skewed; it is compared on the log scale, as in concept §5.3. */
const transform = (type: SampleType, value: number): number =>
    LOG_SCALE_SIGNALS.has(type) ? Math.log(Math.max(value, 1)) : value;
const untransform = (type: SampleType, value: number): number =>
    LOG_SCALE_SIGNALS.has(type) ? Math.exp(value) : value;

export const deviationFor = (type: SampleType, values: ValuesByDay, day: string): SignalDeviation | null => {
    const value = values.get(day);
    if (value === undefined) {
        return null;
    }
    const windowStart = addDays(day, -BASELINE_DAYS);
    const baseline = [...values.entries()]
        .filter(([baselineDay]) => baselineDay >= windowStart && baselineDay < day)
        .map(([, baselineValue]) => transform(type, baselineValue));
    if (baseline.length < MIN_BASELINE_VALUES) {
        return null;
    }
    const center = mean(baseline)!;
    const spread = standardDeviation(baseline);
    if (!spread) {
        return null;
    }
    const z = (transform(type, value) - center) / spread;
    return { type, value, usual: untransform(type, center), unfavourableZ: z * UNFAVOURABLE_DIRECTION[type] };
};

/**
 * warning: at least two signals ≥ 1 SD unfavourable and one of them ≥ 2 SD,
 *          or three signals ≥ 1 SD.
 * attention: two signals ≥ 1 SD, or one ≥ 2 SD.
 */
export const levelFor = (signals: SignalDeviation[]): WarningLevel => {
    const notable = signals.filter((signal) => signal.unfavourableZ >= NOTABLE_Z).length;
    const strong = signals.filter((signal) => signal.unfavourableZ >= STRONG_Z).length;
    if (notable >= 3 || (notable >= 2 && strong >= 1)) {
        return 'warning';
    }
    if (notable >= 2 || strong >= 1) {
        return 'attention';
    }
    return 'normal';
};

export const assessNight = (valuesByType: Map<SampleType, ValuesByDay>, day: string): NightAssessment | null => {
    const signals = NIGHT_SIGNALS.map((type) => deviationFor(type, valuesByType.get(type) ?? new Map(), day)).filter(
        (signal): signal is SignalDeviation => signal !== null
    );
    return signals.length >= MIN_SIGNALS_PER_NIGHT ? { day, level: levelFor(signals), signals } : null;
};

export const buildEarlyWarning = (valuesByType: Map<SampleType, ValuesByDay>, today: string): EarlyWarning => {
    const nights: NightAssessment[] = [];
    for (let offset = HISTORY_NIGHTS - 1; offset >= 0; offset -= 1) {
        const assessment = assessNight(valuesByType, addDays(today, -offset));
        if (assessment) {
            nights.push(assessment);
        }
    }
    const latest = nights.at(-1) ?? null;
    const nightsWithoutData = latest ? daysBetween(latest.day, today) : null;
    return {
        latest,
        recentNights: nights.map((night) => ({ day: night.day, level: night.level })),
        nightsWithoutData,
        isDataGap: nightsWithoutData === null || nightsWithoutData > MAX_SILENT_NIGHTS
    };
};

/** Night signals from `fromDay` on, plus the 60 days before that the baselines need. */
export const loadNightSignals = async (userId: string, fromDay: string): Promise<Map<SampleType, ValuesByDay>> => {
    const samples = await HealthSample.find({
        userId,
        type: { $in: NIGHT_SIGNALS },
        day: { $gte: addDays(fromDay, -BASELINE_DAYS) }
    })
        .select('type day value')
        .lean();
    const valuesByType = new Map<SampleType, ValuesByDay>();
    for (const sample of samples) {
        const values = valuesByType.get(sample.type) ?? new Map<string, number>();
        values.set(sample.day, sample.value);
        valuesByType.set(sample.type, values);
    }
    return valuesByType;
};

/** Mean unfavourable deviation of a night's signals: 0 = usual, +1 = one SD worse on average. */
export const meanUnfavourableZ = (night: NightAssessment): number =>
    night.signals.reduce((sum, signal) => sum + signal.unfavourableZ, 0) / night.signals.length;

export const getEarlyWarning = async (userId: string): Promise<EarlyWarning> => {
    const today = todayCalendarDay();
    return buildEarlyWarning(await loadNightSignals(userId, addDays(today, -HISTORY_NIGHTS)), today);
};
