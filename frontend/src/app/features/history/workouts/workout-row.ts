import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { WorkoutSummary } from '../../../core/models/api.models';

const SECONDS_PER_MINUTE = 60;
const METERS_PER_KILOMETER = 1000;

/** One workout in a list: type, time, duration and the key numbers. */
@Component({
  selector: 'app-workout-row',
  imports: [TranslatePipe],
  templateUrl: './workout-row.html',
})
export class WorkoutRow {
  private readonly i18n = inject(I18nService);

  readonly workout = input.required<WorkoutSummary>();

  protected readonly typeLabel = computed(() =>
    this.i18n.translateOr(`workout.type.${this.workout().exerciseType}`, 'workout.type.OTHER'),
  );
  protected readonly startedAt = computed(() => this.i18n.formatDateTime(this.workout().startTime));
  protected readonly minutes = computed(() => Math.max(1, Math.round(this.workout().durationSeconds / SECONDS_PER_MINUTE)));
  protected readonly distanceLabel = computed(() => {
    const meters = this.workout().distanceMeters;
    return meters ? this.i18n.formatNumber(meters / METERS_PER_KILOMETER, 1) : null;
  });
}
