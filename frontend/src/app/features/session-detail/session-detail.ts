import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ChartPoint } from '../../core/helpers/chart-scale.helper';
import { cleanRrIntervals, poincareDescriptors } from '../../core/helpers/rr-analysis.helper';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { PolarSessionDetail } from '../../core/models/api.models';
import { PolarSessionService } from '../../core/services/polar-session.service';
import { LineChart } from '../../shared/components/line-chart/line-chart';
import { PoincarePlot } from '../../shared/components/poincare-plot/poincare-plot';

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
/** Same threshold as the session row: HRR60 ≤ 12 bpm is linked to higher risk. */
const LOW_HEART_RATE_RECOVERY_BPM = 12;
/** The H10 sends 0 bpm without skin contact; such samples are not drawn. */
const MIN_PLAUSIBLE_BPM = 25;
/** A pause longer than this in the recording breaks the line. */
const MAX_GAP_SECONDS = 5;

@Component({
  selector: 'app-session-detail',
  imports: [RouterLink, TranslatePipe, LineChart, PoincarePlot],
  templateUrl: './session-detail.html',
})
export class SessionDetail implements OnInit {
  private readonly polarSessionService = inject(PolarSessionService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);

  /** Route parameter. */
  readonly sessionId = input.required<string>();

  protected readonly session = signal<PolarSessionDetail | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly maxGapSeconds = MAX_GAP_SECONDS;

  /** Heart rate over the session, x = seconds since start. */
  protected readonly heartRatePoints = computed<ChartPoint[]>(() =>
    (this.session()?.heartRateSamples ?? [])
      .filter((sample) => sample.bpm >= MIN_PLAUSIBLE_BPM)
      .map((sample) => ({ x: sample.offsetMs / MILLISECONDS_PER_SECOND, y: sample.bpm })),
  );

  private readonly cleanedIntervals = computed(() => cleanRrIntervals(this.session()?.rrIntervalsMs ?? []));

  /** Cleaned beat intervals placed on the time axis by their cumulative sum. */
  protected readonly tachogramPoints = computed<ChartPoint[]>(() => {
    let elapsedMs = 0;
    return this.cleanedIntervals().map((interval) => {
      elapsedMs += interval;
      return { x: elapsedMs / MILLISECONDS_PER_SECOND, y: interval };
    });
  });

  protected readonly intervals = this.cleanedIntervals;
  protected readonly poincare = computed(() => poincareDescriptors(this.cleanedIntervals()));

  protected readonly exertionEndSeconds = computed(() => {
    const offset = this.session()?.exertionEndOffsetMs;
    return offset === undefined ? null : offset / MILLISECONDS_PER_SECOND;
  });

  protected readonly stats = computed(() => {
    const session = this.session();
    if (!session) {
      return [];
    }
    const summary = session.summary;
    const format = (value: number | null, digits = 0) => (value === null ? '–' : this.i18n.formatNumber(value, digits));
    return [
      { labelKey: 'sessionDetail.stat.duration', value: this.formatClock(summary.durationSeconds), unit: '' },
      { labelKey: 'sessionDetail.stat.meanHeartRate', value: format(summary.meanHeartRate), unit: 'unit.bpm' },
      {
        labelKey: 'sessionDetail.stat.range',
        value: `${format(summary.minHeartRate)}–${format(summary.maxHeartRate)}`,
        unit: 'unit.bpm',
      },
      { labelKey: 'sessionDetail.stat.rmssd', value: format(summary.rmssdMs), unit: 'unit.ms' },
      { labelKey: 'sessionDetail.stat.beats', value: format(summary.beatCount), unit: '' },
      { labelKey: 'sessionDetail.stat.artefacts', value: format(summary.artefactShare * PERCENT, 1), unit: 'unit.percent' },
    ];
  });

  protected readonly isRecoveryLow = computed(() => {
    const recovery = this.session()?.summary.heartRateRecovery;
    return recovery !== null && recovery !== undefined && recovery.drop <= LOW_HEART_RATE_RECOVERY_BPM;
  });

  protected readonly formatElapsed = (seconds: number): string => this.formatClock(seconds);

  ngOnInit(): void {
    void this.loadSession();
  }

  protected formatNumber(value: number, digits = 0): string {
    return this.i18n.formatNumber(value, digits);
  }

  protected async deleteSession(): Promise<void> {
    if (!confirm(this.i18n.translate('heartRate.confirmDelete'))) {
      return;
    }
    await this.polarSessionService.deleteSession(this.sessionId());
    await this.router.navigate(['/heart-rate']);
  }

  private async loadSession(): Promise<void> {
    try {
      this.session.set(await this.polarSessionService.getSession(this.sessionId()));
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    }
  }

  private formatClock(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const seconds = Math.round(totalSeconds % SECONDS_PER_MINUTE);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
}
