import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Domain } from '../../core/helpers/chart-scale.helper';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { PolarSessionInput, PolarSessionListItem, SessionType } from '../../core/models/api.models';
import { HeartRateMonitorService, LIVE_WINDOW_MS } from '../../core/services/heart-rate-monitor.service';
import { PolarSessionService } from '../../core/services/polar-session.service';
import { LineChart } from '../../shared/components/line-chart/line-chart';
import { PolarSessionRow } from '../../shared/components/polar-session-row/polar-session-row';

const CLOCK_TICK_MS = 1000;
const RECOVERY_WINDOW_SECONDS = 60;
const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const CYCLE_TEST_MINUTES = 6;
/** A few seconds past six minutes, so minute 6 is complete before saving. */
const CYCLE_TEST_STOP_MS = (CYCLE_TEST_MINUTES * SECONDS_PER_MINUTE + 3) * MILLISECONDS_PER_SECOND;
const DEFAULT_CYCLE_WATTS = 125;
const DEFAULT_BODY_WEIGHT_KG = 66;
/** The user cancelling the device picker is not an error worth showing. */
const PICKER_CANCELLED_ERROR = 'NotFoundError';

@Component({
  selector: 'app-heart-rate',
  imports: [FormsModule, RouterLink, TranslatePipe, LineChart, PolarSessionRow],
  templateUrl: './heart-rate.html',
  styleUrl: './heart-rate.scss',
})
export class HeartRate implements OnInit {
  protected readonly monitor = inject(HeartRateMonitorService);
  private readonly polarSessionService = inject(PolarSessionService);
  private readonly i18n = inject(I18nService);

  protected readonly sessionTypes: SessionType[] = ['training', 'resting', 'morning', 'cycle-test'];
  /** Åstrand: one constant workload; typical start for men 100 to 150 W. */
  protected cycleWatts = DEFAULT_CYCLE_WATTS;
  protected cycleBodyWeightKg = DEFAULT_BODY_WEIGHT_KG;
  protected readonly cycleTestMinute = computed(() => {
    const startedAt = this.monitor.recordingStartedAt();
    if (!startedAt || this.monitor.recordingType() !== 'cycle-test') {
      return null;
    }
    const elapsedSeconds = Math.floor((this.now() - startedAt.getTime()) / MILLISECONDS_PER_SECOND);
    return Math.min(CYCLE_TEST_MINUTES, Math.floor(elapsedSeconds / SECONDS_PER_MINUTE) + 1);
  });
  protected readonly selectedType = signal<SessionType>('training');
  protected readonly sessions = signal<PolarSessionListItem[]>([]);
  protected readonly lastSaved = signal<PolarSessionListItem | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly unsavedRecording = signal<PolarSessionInput | null>(null);
  private readonly now = signal(Date.now());

  protected readonly elapsedLabel = computed(() => {
    const startedAt = this.monitor.recordingStartedAt();
    return startedAt ? this.formatClock(this.now() - startedAt.getTime()) : '0:00';
  });

  /** The live charts always show the last three minutes up to now. */
  protected readonly liveXDomain = computed<Domain>(() => ({ min: this.now() - LIVE_WINDOW_MS, max: this.now() }));
  protected readonly liveRmssdLabel = computed(() => {
    const value = this.monitor.liveRmssd();
    return value === null ? null : this.i18n.formatNumber(value);
  });
  protected readonly formatTimeAgo = (x: number): string => {
    const secondsAgo = Math.round((this.now() - x) / MILLISECONDS_PER_SECOND);
    if (secondsAgo <= 1) {
      return this.i18n.translate('chart.now');
    }
    return secondsAgo < SECONDS_PER_MINUTE
      ? this.i18n.translate('chart.secondsAgo', { seconds: secondsAgo })
      : this.i18n.translate('chart.minutesAgo', { minutes: Math.round(secondsAgo / SECONDS_PER_MINUTE) });
  };

  protected readonly recoverySecondsLeft = computed(() => {
    const exertionEndedAt = this.monitor.exertionEndedAt();
    if (!exertionEndedAt) {
      return null;
    }
    const elapsedSeconds = Math.floor((this.now() - exertionEndedAt.getTime()) / MILLISECONDS_PER_SECOND);
    return Math.max(0, RECOVERY_WINDOW_SECONDS - elapsedSeconds);
  });

  constructor() {
    const clock = setInterval(() => this.tick(), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  ngOnInit(): void {
    void this.loadSessions();
  }

  /** The cycle test ends by itself after six minutes; nobody has to touch the phone on the bike. */
  private tick(): void {
    this.now.set(Date.now());
    const startedAt = this.monitor.recordingStartedAt();
    if (
      startedAt &&
      this.monitor.recordingType() === 'cycle-test' &&
      Date.now() - startedAt.getTime() >= CYCLE_TEST_STOP_MS &&
      !this.isSaving()
    ) {
      void this.stopRecording();
    }
  }

  protected async connect(): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.monitor.connect();
    } catch (error) {
      if ((error as DOMException)?.name !== PICKER_CANCELLED_ERROR) {
        this.errorMessage.set(this.i18n.translate('heartRate.connectFailed'));
      }
    }
  }

  protected selectType(type: SessionType): void {
    this.selectedType.set(type);
  }

  protected startRecording(): void {
    this.lastSaved.set(null);
    this.monitor.startRecording(this.selectedType());
  }

  protected markExertionEnd(): void {
    this.monitor.markExertionEnd();
  }

  protected async stopRecording(): Promise<void> {
    const recorded = this.monitor.stopRecording();
    const sessionInput =
      recorded?.type === 'cycle-test'
        ? { ...recorded, cycleTest: { watts: Number(this.cycleWatts), bodyWeightKg: Number(this.cycleBodyWeightKg) } }
        : recorded;
    if (!sessionInput || sessionInput.rrIntervalsMs.length === 0) {
      this.errorMessage.set(this.i18n.translate('heartRate.nothingRecorded'));
      return;
    }
    await this.saveRecording(sessionInput);
  }

  protected async retrySave(): Promise<void> {
    const pending = this.unsavedRecording();
    if (pending) {
      await this.saveRecording(pending);
    }
  }

  /** A failed save keeps the recording in memory, so minutes of data are never lost. */
  private async saveRecording(sessionInput: PolarSessionInput): Promise<void> {
    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      this.lastSaved.set(await this.polarSessionService.saveSession(sessionInput));
      this.unsavedRecording.set(null);
      await this.loadSessions();
    } catch (error) {
      this.unsavedRecording.set(sessionInput);
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async deleteSession(session: PolarSessionListItem): Promise<void> {
    if (!confirm(this.i18n.translate('heartRate.confirmDelete'))) {
      return;
    }
    await this.polarSessionService.deleteSession(session._id);
    await this.loadSessions();
  }

  private async loadSessions(): Promise<void> {
    this.sessions.set(await this.polarSessionService.listSessions());
  }

  private formatClock(milliseconds: number): string {
    const totalSeconds = Math.floor(milliseconds / MILLISECONDS_PER_SECOND);
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const seconds = totalSeconds % SECONDS_PER_MINUTE;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
}
