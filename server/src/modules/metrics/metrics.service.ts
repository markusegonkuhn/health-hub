import { HealthSample, SampleType } from '../../models/health-sample.model';
import { addDays, todayCalendarDay } from '../../utilities/calendar-date';
import { mean, median, standardDeviation } from '../../utilities/baseline';
import { EarlyWarning, getEarlyWarning } from './early-warning.service';

export const BASELINE_DAYS = 60;
const RECENT_DAYS = 7;
/** A baseline from fewer days says more about the noise than about the person. */
export const MIN_BASELINE_DAYS = 14;
const RESTING_HEART_RATE_ALERT_BPM = 5;
const SKIN_TEMPERATURE_ALERT_CELSIUS = 0.5;
const SKIN_TEMPERATURE_ALERT_NIGHTS = 2;

export interface DailyValue {
    day: string;
    value: number;
}

export interface MetricOverview {
    type: SampleType;
    unit: string | null;
    latest: DailyValue | null;
    recentMean: number | null;
    /** Normal range from the person's own last 60 days; null until enough data exists. */
    normalRange: { low: number; center: number; high: number } | null;
    values: DailyValue[];
}

export interface MetricFlag {
    type: SampleType;
    messageKey: string;
    params: Record<string, number>;
}

const loadValues = async (userId: string, type: SampleType, fromDay: string) => {
    const samples = await HealthSample.find({ userId, type, day: { $gte: fromDay } }).sort({ day: 1 }).select('day value unit');
    return {
        unit: samples[0]?.unit ?? null,
        values: samples.map((sample) => ({ day: sample.day, value: sample.value }))
    };
};

const splitBaselineAndRecent = (values: DailyValue[], today: string) => {
    const recentFrom = addDays(today, -(RECENT_DAYS - 1));
    return {
        baseline: values.filter((entry) => entry.day < recentFrom).map((entry) => entry.value),
        recent: values.filter((entry) => entry.day >= recentFrom).map((entry) => entry.value)
    };
};

/** Resting heart rate: median of 60 days; alert when the 7-day mean sits ≥ 5 bpm above. */
const restingHeartRateRange = (baseline: number[]) => {
    const center = median(baseline);
    return center === null ? null : { low: center - RESTING_HEART_RATE_ALERT_BPM, center, high: center + RESTING_HEART_RATE_ALERT_BPM };
};

/** HRV: computed on ln(RMSSD), mean ± 1 SD, reported back in milliseconds. */
const heartRateVariabilityRange = (baseline: number[]) => {
    const logarithms = baseline.filter((value) => value > 0).map(Math.log);
    const center = mean(logarithms);
    const spread = standardDeviation(logarithms);
    return center === null || spread === null
        ? null
        : { low: Math.exp(center - spread), center: Math.exp(center), high: Math.exp(center + spread) };
};

const genericRange = (baseline: number[]) => {
    const center = mean(baseline);
    const spread = standardDeviation(baseline);
    return center === null || spread === null ? null : { low: center - spread, center, high: center + spread };
};

const RANGE_BY_TYPE: Partial<Record<SampleType, (baseline: number[]) => MetricOverview['normalRange']>> = {
    'resting-heart-rate': restingHeartRateRange,
    'heart-rate-variability': heartRateVariabilityRange
};

export type NormalRange = { low: number; center: number; high: number };

/** The person's own normal range from a baseline window, by the rule for that metric; null for too little data. */
export const normalRangeFor = (type: SampleType, baseline: number[]): NormalRange | null =>
    baseline.length >= MIN_BASELINE_DAYS ? (RANGE_BY_TYPE[type] ?? genericRange)(baseline) : null;

export const OVERVIEW_TYPES: SampleType[] = [
    'resting-heart-rate',
    'heart-rate-variability',
    'sleep-duration',
    'skin-temperature-deviation',
    'oxygen-saturation',
    'respiratory-rate',
    'steps',
    'body-weight'
];

export const buildMetricOverview = async (userId: string, type: SampleType): Promise<MetricOverview> => {
    const today = todayCalendarDay();
    const { unit, values } = await loadValues(userId, type, addDays(today, -(BASELINE_DAYS + RECENT_DAYS)));
    const { baseline, recent } = splitBaselineAndRecent(values, today);
    return {
        type,
        unit,
        latest: values[values.length - 1] ?? null,
        recentMean: mean(recent),
        normalRange: normalRangeFor(type, baseline),
        values
    };
};

/** Flags from concept §5.2–5.4. Hints for self-observation, never a diagnosis. */
export const detectFlags = (overviews: MetricOverview[]): MetricFlag[] => {
    const flags: MetricFlag[] = [];
    const byType = new Map(overviews.map((overview) => [overview.type, overview]));

    const restingHeartRate = byType.get('resting-heart-rate');
    if (restingHeartRate?.normalRange && restingHeartRate.recentMean !== null) {
        const difference = restingHeartRate.recentMean - restingHeartRate.normalRange.center;
        if (difference >= RESTING_HEART_RATE_ALERT_BPM) {
            flags.push({ type: 'resting-heart-rate', messageKey: 'flag.restingHeartRateElevated', params: { difference: Math.round(difference) } });
        }
    }

    const heartRateVariability = byType.get('heart-rate-variability');
    if (heartRateVariability?.normalRange && heartRateVariability.recentMean !== null) {
        if (heartRateVariability.recentMean < heartRateVariability.normalRange.low) {
            flags.push({ type: 'heart-rate-variability', messageKey: 'flag.heartRateVariabilityLow', params: { value: Math.round(heartRateVariability.recentMean) } });
        }
    }

    const skinTemperature = byType.get('skin-temperature-deviation');
    const lastNights = skinTemperature?.values.slice(-SKIN_TEMPERATURE_ALERT_NIGHTS) ?? [];
    if (lastNights.length === SKIN_TEMPERATURE_ALERT_NIGHTS && lastNights.every((night) => night.value > SKIN_TEMPERATURE_ALERT_CELSIUS)) {
        flags.push({ type: 'skin-temperature-deviation', messageKey: 'flag.skinTemperatureElevated', params: { nights: SKIN_TEMPERATURE_ALERT_NIGHTS } });
    }

    return flags;
};

export const getOverview = async (
    userId: string
): Promise<{ metrics: MetricOverview[]; flags: MetricFlag[]; earlyWarning: EarlyWarning }> => {
    const [metrics, earlyWarning] = await Promise.all([
        Promise.all(OVERVIEW_TYPES.map((type) => buildMetricOverview(userId, type))),
        getEarlyWarning(userId)
    ]);
    return { metrics, flags: detectFlags(metrics), earlyWarning };
};
