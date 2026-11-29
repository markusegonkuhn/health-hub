import { SampleType } from '../../models/health-sample.model';
import { toCalendarDay } from '../../utilities/calendar-date';
import { GoogleDataPoint, toCamelCase } from './google-health.client';
import { readCivilDay, readPath } from './archive/raw-archive.sources';

export interface ExtractedDailyValue {
    day: string;
    value: number;
}

export interface DailyMetricDefinition {
    dataType: string;
    sampleType: SampleType;
    unit: string;
    /** Archive source the metric is derived from. */
    archiveSource: string;
    extract: (dataPoint: GoogleDataPoint) => ExtractedDailyValue | null;
}

/** int64 values arrive as JSON strings. */
const readNumber = (source: unknown, pathExpression: string): number | null => {
    const value = readPath(source, pathExpression);
    const parsed = typeof value === 'string' ? Number(value) : value;
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
};

/** For `daily-*` types: value at `<jsonKey>.<field>`, day at `<jsonKey>.date`. */
const dailyField =
    (dataType: string, field: string) =>
    (dataPoint: GoogleDataPoint): ExtractedDailyValue | null => {
        const body = dataPoint[toCamelCase(dataType)];
        const day = readCivilDay(readPath(body, 'date'));
        const value = readNumber(body, field);
        return day && value !== null ? { day, value } : null;
    };

const extractSkinTemperatureDeviation = (dataPoint: GoogleDataPoint): ExtractedDailyValue | null => {
    const body = dataPoint.dailySleepTemperatureDerivations;
    const day = readCivilDay(readPath(body, 'date'));
    const nightly = readNumber(body, 'nightlyTemperatureCelsius');
    const baseline = readNumber(body, 'baselineTemperatureCelsius');
    // Google's own definition of the deviation (data-types/skin-temperature).
    return day && nightly !== null && baseline !== null ? { day, value: nightly - baseline } : null;
};

/** A night belongs to the day it ends on. */
const extractSleepDuration = (dataPoint: GoogleDataPoint): ExtractedDailyValue | null => {
    const sleep = dataPoint.sleep;
    const minutes = readNumber(sleep, 'summary.minutesAsleep');
    const civilEndDay = readCivilDay(readPath(sleep, 'interval.civilEndTime.date'));
    const endTime = readPath(sleep, 'interval.endTime');
    const day = civilEndDay ?? (typeof endTime === 'string' ? toCalendarDay(new Date(endTime)) : null);
    return day && minutes !== null ? { day, value: minutes } : null;
};

const extractDailyStepSum = (dataPoint: GoogleDataPoint): ExtractedDailyValue | null => {
    const day = readCivilDay(readPath(dataPoint, 'civilStartTime.date'));
    const value = readNumber(dataPoint, 'steps.countSum');
    return day && value !== null ? { day, value } : null;
};

/** Daily metrics the dashboard derives from the raw archive. */
export const DAILY_METRIC_DEFINITIONS: DailyMetricDefinition[] = [
    {
        dataType: 'daily-resting-heart-rate',
        sampleType: 'resting-heart-rate',
        unit: 'bpm',
        archiveSource: 'daily-resting-heart-rate',
        extract: dailyField('daily-resting-heart-rate', 'beatsPerMinute')
    },
    {
        dataType: 'daily-heart-rate-variability',
        sampleType: 'heart-rate-variability',
        unit: 'ms',
        archiveSource: 'daily-heart-rate-variability',
        extract: dailyField('daily-heart-rate-variability', 'averageHeartRateVariabilityMilliseconds')
    },
    {
        dataType: 'sleep',
        sampleType: 'sleep-duration',
        unit: 'min',
        archiveSource: 'sleep',
        extract: extractSleepDuration
    },
    {
        dataType: 'daily-sleep-temperature-derivations',
        sampleType: 'skin-temperature-deviation',
        unit: '°C',
        archiveSource: 'daily-sleep-temperature-derivations',
        extract: extractSkinTemperatureDeviation
    },
    {
        dataType: 'daily-oxygen-saturation',
        sampleType: 'oxygen-saturation',
        unit: '%',
        archiveSource: 'daily-oxygen-saturation',
        extract: dailyField('daily-oxygen-saturation', 'averagePercentage')
    },
    {
        dataType: 'daily-respiratory-rate',
        sampleType: 'respiratory-rate',
        unit: '/min',
        archiveSource: 'daily-respiratory-rate',
        extract: dailyField('daily-respiratory-rate', 'breathsPerMinute')
    },
    {
        dataType: 'steps',
        sampleType: 'steps',
        unit: 'steps',
        archiveSource: 'steps-1d',
        extract: extractDailyStepSum
    }
];
