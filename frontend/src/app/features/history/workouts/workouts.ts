import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { WorkoutSummary } from '../../../core/models/api.models';
import { HistoryService } from '../../../core/services/history.service';
import { HistoryTabs } from '../history-tabs/history-tabs';
import { WorkoutRow } from './workout-row';

const ALL_TYPES = 'ALL';

@Component({
  selector: 'app-workouts',
  imports: [RouterLink, TranslatePipe, HistoryTabs, WorkoutRow],
  templateUrl: './workouts.html',
})
export class Workouts implements OnInit {
  private readonly historyService = inject(HistoryService);
  private readonly i18n = inject(I18nService);

  protected readonly workouts = signal<WorkoutSummary[] | null>(null);
  protected readonly selectedType = signal(ALL_TYPES);
  protected readonly allTypes = ALL_TYPES;

  /** Types present in the data, most frequent first. */
  protected readonly typeFilters = computed(() => {
    const counts = new Map<string, number>();
    for (const workout of this.workouts() ?? []) {
      counts.set(workout.exerciseType, (counts.get(workout.exerciseType) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([type, count]) => ({
        type,
        count,
        label: this.i18n.translateOr(`workout.type.${type}`, 'workout.type.OTHER'),
      }));
  });

  protected readonly visibleWorkouts = computed(() => {
    const type = this.selectedType();
    return (this.workouts() ?? []).filter((workout) => type === ALL_TYPES || workout.exerciseType === type);
  });

  ngOnInit(): void {
    void this.load();
  }

  protected selectType(type: string): void {
    this.selectedType.set(type);
  }

  private async load(): Promise<void> {
    this.workouts.set(await this.historyService.listWorkouts());
  }
}
