import { I18nService } from '../i18n/i18n.service';
import { MetricType } from '../models/api.models';

const MINUTES_PER_HOUR = 60;

/** Decimal places each metric is shown with. */
const FRACTION_DIGITS: Record<MetricType, number> = {
  'resting-heart-rate': 0,
  'heart-rate-variability': 0,
  'sleep-duration': 0,
  'skin-temperature-deviation': 1,
  'oxygen-saturation': 0,
  'respiratory-rate': 1,
  steps: 0,
  'training-load': 0,
  'body-weight': 1,
};

export const metricFractionDigits = (type: MetricType): number => FRACTION_DIGITS[type];

/** Sleep minutes read better as hours and minutes. */
export const splitSleepMinutes = (minutes: number): { hours: number; minutes: number } => ({
  hours: Math.floor(minutes / MINUTES_PER_HOUR),
  minutes: Math.round(minutes % MINUTES_PER_HOUR),
});

/** "6 h 41 min", or "55 min" below an hour. */
export const formatSleepDuration = (i18n: I18nService, totalMinutes: number): string => {
  const parts = splitSleepMinutes(totalMinutes);
  return parts.hours === 0 ? i18n.translate('metric.minutesValue', parts) : i18n.translate('metric.sleepValue', parts);
};

/** A metric value as text, without unit: "59", "+0,4", "7 h 12 min". */
export const formatMetricValue = (i18n: I18nService, type: MetricType, value: number): string => {
  if (type === 'sleep-duration') {
    return i18n.translate('metric.sleepValue', splitSleepMinutes(value));
  }
  const formatted = i18n.formatNumber(value, metricFractionDigits(type));
  return type === 'skin-temperature-deviation' && value > 0 ? `+${formatted}` : formatted;
};

/** The order of the tiles on the Heute screen. */
export const TODAY_METRICS: MetricType[] = [
  'resting-heart-rate',
  'heart-rate-variability',
  'sleep-duration',
  'skin-temperature-deviation',
  'oxygen-saturation',
  'steps',
];

export interface TrendChartConfig {
  /** Gridline step in the plotted unit. */
  yStep: number;
  /** Converts the stored value into the plotted one (sleep: minutes → hours). */
  toPlotted: (value: number) => number;
  /** Decimals in tooltips and axis labels. */
  digits: number;
  /** i18n key of the plotted unit. */
  unitKey: string;
  /** Shows a sign for positive values (temperature deviation). */
  signed: boolean;
}

const identity = (value: number): number => value;

/** How each metric is drawn on the Verlauf screen. */
export const TREND_CHART_CONFIG: Record<MetricType, TrendChartConfig> = {
  'resting-heart-rate': { yStep: 5, toPlotted: identity, digits: 0, unitKey: 'metric.unit.resting-heart-rate', signed: false },
  'heart-rate-variability': { yStep: 10, toPlotted: identity, digits: 0, unitKey: 'metric.unit.heart-rate-variability', signed: false },
  'sleep-duration': { yStep: 1, toPlotted: (minutes) => minutes / MINUTES_PER_HOUR, digits: 1, unitKey: 'unit.hours', signed: false },
  'skin-temperature-deviation': { yStep: 0.5, toPlotted: identity, digits: 1, unitKey: 'metric.unit.skin-temperature-deviation', signed: true },
  'oxygen-saturation': { yStep: 1, toPlotted: identity, digits: 0, unitKey: 'metric.unit.oxygen-saturation', signed: false },
  'respiratory-rate': { yStep: 2, toPlotted: identity, digits: 1, unitKey: 'metric.unit.respiratory-rate', signed: false },
  steps: { yStep: 2000, toPlotted: identity, digits: 0, unitKey: 'metric.unit.steps', signed: false },
  'training-load': { yStep: 50, toPlotted: identity, digits: 0, unitKey: 'metric.unit.training-load', signed: false },
  'body-weight': { yStep: 1, toPlotted: identity, digits: 1, unitKey: 'metric.unit.body-weight', signed: false },
};

/** Formatter for chart axes and tooltips of one metric. */
export const trendValueFormatter =
  (i18n: I18nService, config: TrendChartConfig) =>
  (value: number): string => {
    const formatted = i18n.formatNumber(value, config.digits);
    return config.signed && value > 0 ? `+${formatted}` : formatted;
  };
