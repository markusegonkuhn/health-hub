import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { shiftCalendarDay, startOfCalendarDay, todayCalendarDay } from '../../../core/helpers/calendar-day.helper';
import { BandPoint, ChartPoint, Domain } from '../../../core/helpers/chart-scale.helper';
import { formatMetricValue } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { DayView, MetricType } from '../../../core/models/api.models';
import { HistoryService } from '../../../core/services/history.service';
import { BarChart } from '../../../shared/components/bar-chart/bar-chart';
import { DayTags } from '../../../shared/components/day-tags/day-tags';
import { LineChart } from '../../../shared/components/line-chart/line-chart';
import { SleepStages } from '../../../shared/components/sleep-stages/sleep-stages';
import { HistoryTabs } from '../history-tabs/history-tabs';
import { WorkoutRow } from '../workouts/workout-row';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** A gap of more than ten minutes in the minute values breaks the heart rate line (device off). */
const HEART_RATE_MAX_GAP_MS = 10 * 60 * 1000;
/** The Air measures SpO2 and HRV in bursts; gaps up to an hour still belong to one night. */
const NIGHT_MAX_GAP_MS = 60 * 60 * 1000;
const STAGE_ORDER = ['DEEP', 'LIGHT', 'REM', 'AWAKE'];
const DAY_METRIC_ORDER: MetricType[] = [
  'resting-heart-rate',
  'heart-rate-variability',
  'sleep-duration',
  'skin-temperature-deviation',
  'oxygen-saturation',
  'respiratory-rate',
  'steps',
  'training-load',
];

@Component({
  selector: 'app-day',
  imports: [RouterLink, TranslatePipe, LineChart, BarChart, DayTags, SleepStages, HistoryTabs, WorkoutRow],
  templateUrl: './day.html',
  styleUrl: './day.scss',
})
export class Day {
  private readonly historyService = inject(HistoryService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);

  /** Route parameter; missing means today. */
  readonly day = input<string>();

  protected readonly view = signal<DayView | null>(null);
  protected readonly selectedDay = computed(() => this.day() ?? todayCalendarDay());
  protected readonly isToday = computed(() => this.selectedDay() >= todayCalendarDay());
  protected readonly heartRateMaxGap = HEART_RATE_MAX_GAP_MS;
  protected readonly nightMaxGap = NIGHT_MAX_GAP_MS;
  protected readonly hourMs = HOUR_MS;

  protected readonly dayDomain = computed<Domain>(() => {
    const start = startOfCalendarDay(this.selectedDay());
    return { min: start, max: start + DAY_MS };
  });

  protected readonly heartRatePoints = computed<ChartPoint[]>(() =>
    (this.view()?.heartRate ?? []).map((minute) => ({ x: minute.t, y: minute.avg })),
  );
  /** Each minute's min–max range, drawn as a soft band behind the average. */
  protected readonly heartRateRange = computed<BandPoint[]>(() =>
    (this.view()?.heartRate ?? []).map((minute) => ({ x: minute.t, low: minute.min, high: minute.max })),
  );

  protected readonly stepPoints = computed<ChartPoint[]>(() =>
    (this.view()?.stepsPerHour ?? []).map((hour) => ({ x: hour.t, y: hour.steps })),
  );

  protected readonly nightDomain = computed<Domain | null>(() => {
    const sleep = this.view()?.sleep;
    return sleep ? { min: sleep.start, max: sleep.end } : null;
  });
  protected readonly oxygenPoints = computed<ChartPoint[]>(() =>
    (this.view()?.oxygenSaturation ?? []).map((sample) => ({ x: sample.t, y: sample.value })),
  );
  protected readonly hrvPoints = computed<ChartPoint[]>(() =>
    (this.view()?.heartRateVariability ?? []).map((sample) => ({ x: sample.t, y: sample.value })),
  );

  protected readonly stageMinutes = computed(() => {
    const entries = this.view()?.sleep?.stageMinutes ?? [];
    return STAGE_ORDER.map((type) => ({ type, minutes: entries.find((entry) => entry.type === type)?.minutes ?? 0 }));
  });

  protected readonly metricTiles = computed(() => {
    const metrics = this.view()?.metrics ?? [];
    return DAY_METRIC_ORDER.map((type) => metrics.find((metric) => metric.type === type))
      .filter((metric) => metric !== undefined)
      .map((metric) => ({ type: metric.type, label: formatMetricValue(this.i18n, metric.type, metric.value) }));
  });

  protected readonly formatTime = (x: number): string => this.i18n.formatTime(x);
  protected readonly formatSteps = (value: number): string => this.i18n.formatNumber(value);

  constructor() {
    effect(() => {
      void this.load(this.selectedDay());
    });
  }

  protected showDay(offset: number): void {
    void this.router.navigate(['/history/day', shiftCalendarDay(this.selectedDay(), offset)]);
  }

  private async load(day: string): Promise<void> {
    this.view.set(null);
    const view = await this.historyService.getDay(day);
    if (view.day === this.selectedDay()) {
      this.view.set(view);
    }
  }
}
