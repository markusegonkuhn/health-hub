import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TODAY_METRICS } from '../../core/helpers/metric-format.helper';
import { todayCalendarDay } from '../../core/helpers/calendar-day.helper';
import { currentMeasurementSlot, READINGS_PER_SLOT } from '../../core/helpers/measurement-slot.helper';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import {
  BloodPressureSummary,
  DayView,
  GoogleHealthStatus,
  HealthStatus,
  MetricsOverview,
  PolarSessionListItem,
} from '../../core/models/api.models';
import { BloodPressureService } from '../../core/services/blood-pressure.service';
import { GoogleHealthService } from '../../core/services/google-health.service';
import { MetricsService } from '../../core/services/metrics.service';
import { PolarSessionService } from '../../core/services/polar-session.service';
import { AccessRequestNotice } from '../../shared/components/access-request-notice/access-request-notice';
import { DayTags } from '../../shared/components/day-tags/day-tags';
import { MetricTile } from '../../shared/components/metric-tile/metric-tile';
import { NightCheck } from '../../shared/components/night-check/night-check';
import { PolarSessionRow } from '../../shared/components/polar-session-row/polar-session-row';
import { StatusCard } from '../../shared/components/status-card/status-card';
import { StatusTile } from '../../shared/components/status-tile/status-tile';
import { HealthStatusService } from '../../core/services/health-status.service';
import { HistoryService } from '../../core/services/history.service';

interface StatusQuestion {
  key: keyof HealthStatus;
  questionKey: string;
  detailsLink: string;
  noteKey: string | null;
}

/** The board: four questions, each a tile; the details open in a sheet. */
const STATUS_QUESTIONS: StatusQuestion[] = [
  { key: 'cardiovascular', questionKey: 'status.question.cardiovascular', detailsLink: '/blood-pressure', noteKey: null },
  { key: 'fitness', questionKey: 'status.question.fitness', detailsLink: '/history/load', noteKey: 'status.fitness.estimateNote' },
  { key: 'earlyDetection', questionKey: 'status.question.earlyDetection', detailsLink: '/history/trends', noteKey: null },
  { key: 'longTerm', questionKey: 'status.question.longTerm', detailsLink: '/history/trends', noteKey: 'status.longTerm.note' },
];

@Component({
  selector: 'app-today',
  imports: [AccessRequestNotice, RouterLink, TranslatePipe, DayTags, MetricTile, NightCheck, PolarSessionRow, StatusCard, StatusTile],
  templateUrl: './today.html',
  styleUrl: './today.scss',
})
export class Today implements OnInit {
  private readonly bloodPressureService = inject(BloodPressureService);
  private readonly metricsService = inject(MetricsService);
  private readonly polarSessionService = inject(PolarSessionService);
  private readonly googleHealthService = inject(GoogleHealthService);
  private readonly healthStatusService = inject(HealthStatusService);
  private readonly historyService = inject(HistoryService);

  protected readonly bloodPressure = signal<BloodPressureSummary | null>(null);
  protected readonly overview = signal<MetricsOverview | null>(null);
  protected readonly latestSession = signal<PolarSessionListItem | null>(null);
  protected readonly googleStatus = signal<GoogleHealthStatus | null>(null);
  protected readonly status = signal<HealthStatus | null>(null);
  protected readonly questions = STATUS_QUESTIONS;
  private readonly openIndex = signal<number | null>(null);
  protected readonly openQuestion = computed(() => {
    const index = this.openIndex();
    return index === null ? null : { index, question: STATUS_QUESTIONS[index] };
  });
  protected readonly lastSleep = signal<DayView['sleep']>(null);
  protected readonly sleepOverview = computed(
    () => this.overview()?.metrics.find((metric) => metric.type === 'sleep-duration') ?? null,
  );

  protected readonly tiles = computed(() => {
    const metrics = this.overview()?.metrics ?? [];
    return TODAY_METRICS.map((type) => metrics.find((metric) => metric.type === type)).filter(
      (metric) => metric !== undefined,
    );
  });

  /** The reminder the launcher could show later: the current slot still lacks its two readings. */
  protected readonly isMeasurementDue = computed(() => {
    const summary = this.bloodPressure();
    const slot = currentMeasurementSlot();
    return summary !== null && slot !== 'other' && summary.todaySlots[slot] < READINGS_PER_SLOT;
  });
  protected readonly currentSlot = currentMeasurementSlot();
  protected readonly today = todayCalendarDay();

  protected openDetails(index: number): void {
    this.openIndex.set(index);
  }

  protected closeDetails(): void {
    this.openIndex.set(null);
  }

  ngOnInit(): void {
    void this.loadDashboard();
  }

  private async loadDashboard(): Promise<void> {
    const [bloodPressure, overview, sessions, googleStatus, status] = await Promise.all([
      this.bloodPressureService.getSummary(),
      this.metricsService.getOverview(),
      this.polarSessionService.listSessions(),
      this.googleHealthService.getStatus(),
      this.healthStatusService.getStatus(),
    ]);
    this.bloodPressure.set(bloodPressure);
    this.overview.set(overview);
    this.latestSession.set(sessions[0] ?? null);
    this.googleStatus.set(googleStatus);
    this.status.set(status);
    await this.loadLastSleep(overview.earlyWarning.latest?.day ?? this.today);
  }

  /** The night check is about the night that ended on its assessed day. */
  private async loadLastSleep(day: string): Promise<void> {
    const dayView = await this.historyService.getDay(day).catch(() => null);
    this.lastSleep.set(dayView?.sleep ?? null);
  }
}
