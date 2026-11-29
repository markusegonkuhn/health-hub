import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { calendarDayToTime, startOfCalendarDay, todayCalendarDay, toCalendarDay } from '../../../core/helpers/calendar-day.helper';
import { BandPoint, ChartPoint } from '../../../core/helpers/chart-scale.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { LoadOverview } from '../../../core/models/api.models';
import { LoadService } from '../../../core/services/load.service';
import { BarChart } from '../../../shared/components/bar-chart/bar-chart';
import { LineChart } from '../../../shared/components/line-chart/line-chart';
import { HistoryTabs } from '../history-tabs/history-tabs';

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS = 60;
const WEEK_DAYS = 7;
/** WHO 2020: 150 min moderate per week; a vigorous minute counts double. */
const WHO_WEEKLY_MINUTES = 150;
/** Zones 2–3 (60–80 % HRmax) count as moderate, zones 4–5 (≥ 80 %) as vigorous. */
const MODERATE_ZONE_INDEXES = [1, 2];
const VIGOROUS_ZONE_INDEXES = [3, 4];
const VIGOROUS_WEIGHT = 2;
/** The usual range of the recovery line: within one SD of the person's own nights. */
const USUAL_RECOVERY_RANGE = 1;

@Component({
  selector: 'app-load',
  imports: [TranslatePipe, BarChart, LineChart, HistoryTabs],
  templateUrl: './load.html',
  styleUrl: './load.scss',
})
export class Load implements OnInit {
  private readonly loadService = inject(LoadService);
  protected readonly i18n = inject(I18nService);

  protected readonly overview = signal<LoadOverview | null>(null);
  protected readonly dayMs = DAY_MS;
  protected readonly zoneNumbers = [1, 2, 3, 4, 5];

  protected readonly xMin = computed(() => startOfCalendarDay(todayCalendarDay()) - (RANGE_DAYS - 1) * DAY_MS);
  protected readonly xMax = computed(() => startOfCalendarDay(todayCalendarDay()) + DAY_MS);
  /** Daily values sit at noon; the line's axis runs from the first to the last noon. */
  protected readonly xDomain = computed(() => ({ min: this.xMin() + DAY_MS / 2, max: this.xMax() - DAY_MS / 2 }));

  protected readonly loadPoints = computed<ChartPoint[]>(() =>
    (this.overview()?.days ?? [])
      .map((day) => ({ x: startOfCalendarDay(day.day), y: day.trimp }))
      .filter((point) => point.x >= this.xMin()),
  );

  /** Shown so that up = better recovered: the negative mean unfavourable deviation. */
  protected readonly recoveryPoints = computed<ChartPoint[]>(() =>
    (this.overview()?.nights ?? [])
      .map((night) => ({ x: calendarDayToTime(night.day), y: -night.meanUnfavourableZ }))
      .filter((point) => point.x >= this.xMin()),
  );
  protected readonly usualBand = computed<BandPoint[]>(() =>
    this.recoveryPoints().map((point) => ({ x: point.x, low: -USUAL_RECOVERY_RANGE, high: USUAL_RECOVERY_RANGE })),
  );

  private readonly lastWeek = computed(() => {
    const today = todayCalendarDay();
    const since = startOfCalendarDay(today) - (WEEK_DAYS - 1) * DAY_MS;
    return (this.overview()?.days ?? []).filter((day) => startOfCalendarDay(day.day) >= since);
  });

  protected readonly weekZoneMinutes = computed(() =>
    this.zoneNumbers.map((_, index) => this.lastWeek().reduce((sum, day) => sum + (day.zoneMinutes[index] ?? 0), 0)),
  );

  protected readonly whoMinutes = computed(() => {
    const minutes = this.weekZoneMinutes();
    const moderate = MODERATE_ZONE_INDEXES.reduce((sum, index) => sum + minutes[index], 0);
    const vigorous = VIGOROUS_ZONE_INDEXES.reduce((sum, index) => sum + minutes[index], 0);
    return { total: moderate + VIGOROUS_WEIGHT * vigorous, target: WHO_WEEKLY_MINUTES };
  });

  protected readonly formatDay = (x: number): string => this.i18n.formatDayWithYear(toCalendarDay(new Date(x)));
  protected readonly formatLoad = (value: number): string => this.i18n.formatNumber(value);
  protected readonly formatRecovery = (value: number): string => {
    const formatted = this.i18n.formatNumber(value, 1);
    return value > 0 ? `+${formatted}` : formatted;
  };

  ngOnInit(): void {
    void this.load();
  }

  protected formatNumber(value: number | null): string {
    return value === null ? '–' : this.i18n.formatNumber(value);
  }

  private async load(): Promise<void> {
    this.overview.set(await this.loadService.getOverview(RANGE_DAYS));
  }
}
