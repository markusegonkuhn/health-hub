import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartPoint } from '../../../core/helpers/chart-scale.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { WorkoutDetail as WorkoutDetailModel } from '../../../core/models/api.models';
import { HistoryService } from '../../../core/services/history.service';
import { LineChart } from '../../../shared/components/line-chart/line-chart';

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const METERS_PER_KILOMETER = 1000;
const SECONDS_PER_KILOMETER_FACTOR = 1000;
/** Same threshold as for H10 sessions: HRR60 ≤ 12 bpm is linked to higher risk. */
const LOW_HEART_RATE_RECOVERY_BPM = 12;
const MAX_GAP_SECONDS = 30;

@Component({
  selector: 'app-workout-detail',
  imports: [RouterLink, TranslatePipe, LineChart],
  templateUrl: './workout-detail.html',
})
export class WorkoutDetail implements OnInit {
  private readonly historyService = inject(HistoryService);
  protected readonly i18n = inject(I18nService);

  /** Route parameter. */
  readonly workoutId = input.required<string>();

  protected readonly workout = signal<WorkoutDetailModel | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly maxGap = MAX_GAP_SECONDS;

  private readonly startMs = computed(() => {
    const workout = this.workout();
    return workout ? new Date(workout.startTime).getTime() : 0;
  });

  protected readonly heartRatePoints = computed<ChartPoint[]>(() =>
    (this.workout()?.heartRate ?? []).map((sample) => ({
      x: (sample.t - this.startMs()) / MILLISECONDS_PER_SECOND,
      y: sample.bpm,
    })),
  );

  protected readonly endSeconds = computed(() => {
    const workout = this.workout();
    return workout ? (new Date(workout.endTime).getTime() - this.startMs()) / MILLISECONDS_PER_SECOND : null;
  });

  protected readonly typeLabel = computed(() => {
    const workout = this.workout();
    return workout ? this.i18n.translateOr(`workout.type.${workout.exerciseType}`, 'workout.type.OTHER') : '';
  });

  protected readonly stats = computed(() => {
    const workout = this.workout();
    if (!workout) {
      return [];
    }
    const stats = [
      { labelKey: 'sessionDetail.stat.duration', value: this.formatClock(workout.durationSeconds), unit: '' },
      { labelKey: 'sessionDetail.stat.meanHeartRate', value: workout.averageHeartRate?.toString() ?? '–', unit: 'unit.bpm' },
      { labelKey: 'history.workout.maxHeartRate', value: workout.maxHeartRate?.toString() ?? '–', unit: 'unit.bpm' },
      { labelKey: 'history.workout.calories', value: workout.calories?.toString() ?? '–', unit: 'unit.kcal' },
    ];
    if (workout.distanceMeters) {
      const kilometers = workout.distanceMeters / METERS_PER_KILOMETER;
      const secondsPerKilometer = (workout.durationSeconds / workout.distanceMeters) * SECONDS_PER_KILOMETER_FACTOR;
      stats.push(
        { labelKey: 'history.workout.distance', value: this.i18n.formatNumber(kilometers, 2), unit: 'unit.km' },
        { labelKey: 'history.workout.pace', value: this.formatClock(secondsPerKilometer), unit: 'unit.perKm' },
      );
    }
    return stats;
  });

  protected readonly isRecoveryLow = computed(() => {
    const recovery = this.workout()?.heartRateRecovery;
    return recovery !== null && recovery !== undefined && recovery.drop <= LOW_HEART_RATE_RECOVERY_BPM;
  });

  protected readonly formatElapsed = (seconds: number): string => this.formatClock(seconds);

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.workout.set(await this.historyService.getWorkout(this.workoutId()));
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
