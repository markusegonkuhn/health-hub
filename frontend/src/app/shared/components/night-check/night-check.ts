import { Component, computed, inject, input } from '@angular/core';
import { formatSleepDuration, metricFractionDigits } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { DayView, EarlyWarning, MetricOverview, SignalDeviation } from '../../../core/models/api.models';

/** z from which a single signal is shown as notable (same as the server rule). */
const NOTABLE_Z = 1;
const PERCENT = 100;
/** Adults need 7 to 9 hours (AASM/SRS consensus, Watson et al. 2015). */
const MIN_SLEEP_MINUTES = 7 * 60;
const MAX_SLEEP_MINUTES = 9 * 60;

type SleepVerdict = 'short' | 'inRange' | 'long';

/**
 * Early warning card: the last night's four signals against the person's own
 * usual values, the combined verdict and the last 14 nights at a glance.
 */
@Component({
  selector: 'app-night-check',
  imports: [TranslatePipe],
  templateUrl: './night-check.html',
  styleUrl: './night-check.scss',
})
export class NightCheck {
  private readonly i18n = inject(I18nService);

  readonly warning = input.required<EarlyWarning>();
  /** The night that ended on the assessed day, from the day view; null when Fitbit recorded none. */
  readonly sleep = input<DayView['sleep']>(null);
  /** Sleep duration overview: 7-day mean and the person's usual (60-day) value. */
  readonly sleepOverview = input<MetricOverview | null>(null);

  protected readonly latest = computed(() => this.warning().latest);
  protected readonly attentionNights = computed(
    () => this.warning().recentNights.filter((night) => night.level !== 'normal').length,
  );

  protected readonly rows = computed(() =>
    (this.latest()?.signals ?? []).map((signal) => ({
      type: signal.type,
      value: this.i18n.formatNumber(signal.value, metricFractionDigits(signal.type)),
      difference: this.formatDifference(signal),
      isNotable: signal.unfavourableZ >= NOTABLE_Z,
    })),
  );

  /**
   * Last night with its times, but judged by the weekly average: one short night
   * says little, a short week does.
   */
  protected readonly sleepRow = computed(() => {
    const sleep = this.sleep();
    if (!sleep?.minutesAsleep) {
      return null;
    }
    const overview = this.sleepOverview();
    const weekMean = overview?.recentMean ?? sleep.minutesAsleep;
    const usual = overview?.normalRange?.center ?? null;
    const verdict: SleepVerdict =
      weekMean < MIN_SLEEP_MINUTES ? 'short' : weekMean > MAX_SLEEP_MINUTES ? 'long' : 'inRange';
    return {
      duration: formatSleepDuration(this.i18n, sleep.minutesAsleep),
      window: this.i18n.translate('nightCheck.sleepWindow', {
        start: this.i18n.formatTime(sleep.start),
        end: this.i18n.formatTime(sleep.end),
      }),
      averages:
        usual === null
          ? null
          : this.i18n.translate('nightCheck.sleepAverages', {
              week: formatSleepDuration(this.i18n, weekMean),
              usual: formatSleepDuration(this.i18n, usual),
            }),
      verdictKey: `nightCheck.sleepVerdict.${verdict}`,
      isNotable: verdict !== 'inRange',
    };
  });

  protected formatDay(day: string): string {
    return this.i18n.formatDay(day);
  }

  /** In the signal's own unit, HRV in percent because it is compared on the log scale. */
  private formatDifference(signal: SignalDeviation): string {
    if (signal.type === 'heart-rate-variability') {
      const percent = Math.round(((signal.value - signal.usual) / signal.usual) * PERCENT);
      return this.i18n.translate('nightCheck.differencePercent', { value: this.signed(percent, 0) });
    }
    const unit = this.i18n.translate(`metric.unit.${signal.type}`);
    const digits = Math.max(1, metricFractionDigits(signal.type));
    return this.i18n.translate('nightCheck.difference', { value: this.signed(signal.value - signal.usual, digits), unit });
  }

  /** "+0,4", "-12" or "±0" when the value rounds to zero at the shown precision. */
  private signed(value: number, digits: number): string {
    const factor = 10 ** digits;
    const rounded = Math.round(value * factor) / factor;
    if (rounded === 0) {
      return this.i18n.translate('nightCheck.noDifference');
    }
    const formatted = this.i18n.formatNumber(rounded, digits);
    return rounded > 0 ? `+${formatted}` : formatted;
  }
}
