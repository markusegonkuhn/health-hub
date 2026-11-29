import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { calendarDayToTime, toCalendarDay } from '../../../core/helpers/calendar-day.helper';
import { BandPoint, ChartPoint } from '../../../core/helpers/chart-scale.helper';
import { formatMetricValue, TREND_CHART_CONFIG, trendValueFormatter } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { MetricTrend, MetricType } from '../../../core/models/api.models';
import { HistoryService } from '../../../core/services/history.service';
import { LineChart } from '../../../shared/components/line-chart/line-chart';
import { HistoryTabs } from '../history-tabs/history-tabs';

const RANGE_OPTIONS = [90, 365, 730];
const DEFAULT_RANGE_DAYS = 90;
/** Missing days longer than this break the line instead of bridging them. */
const MAX_GAP_MS = 3 * 24 * 60 * 60 * 1000;

interface TrendCard {
  type: MetricType;
  latestLabel: string | null;
  latestDay: string | null;
  unitKey: string;
  yStep: number;
  points: ChartPoint[];
  band: BandPoint[];
  formatValue: (value: number) => string;
}

@Component({
  selector: 'app-trends',
  imports: [RouterLink, TranslatePipe, LineChart, HistoryTabs],
  templateUrl: './trends.html',
})
export class Trends implements OnInit {
  private readonly historyService = inject(HistoryService);
  private readonly i18n = inject(I18nService);

  protected readonly rangeOptions = RANGE_OPTIONS;
  protected readonly rangeDays = signal(DEFAULT_RANGE_DAYS);
  protected readonly trends = signal<MetricTrend[] | null>(null);
  protected readonly maxGap = MAX_GAP_MS;

  protected readonly cards = computed<TrendCard[]>(() =>
    (this.trends() ?? []).map((trend) => {
      const config = TREND_CHART_CONFIG[trend.type];
      const latest = trend.points.at(-1) ?? null;
      return {
        type: trend.type,
        latestLabel: latest ? formatMetricValue(this.i18n, trend.type, latest.value) : null,
        latestDay: latest?.day ?? null,
        unitKey: config.unitKey,
        yStep: config.yStep,
        points: trend.points.map((point) => ({ x: calendarDayToTime(point.day), y: config.toPlotted(point.value) })),
        band: trend.band.map((point) => ({
          x: calendarDayToTime(point.day),
          low: config.toPlotted(point.low),
          high: config.toPlotted(point.high),
        })),
        formatValue: trendValueFormatter(this.i18n, config),
      };
    }),
  );

  protected readonly formatDay = (x: number): string => this.i18n.formatDayWithYear(toCalendarDay(new Date(x)));

  ngOnInit(): void {
    void this.load();
  }

  protected selectRange(days: number): void {
    this.rangeDays.set(days);
    void this.load();
  }

  protected formatShortDay(day: string): string {
    return this.i18n.formatDay(day);
  }

  private async load(): Promise<void> {
    this.trends.set(null);
    this.trends.set(await this.historyService.getTrends(this.rangeDays()));
  }
}
