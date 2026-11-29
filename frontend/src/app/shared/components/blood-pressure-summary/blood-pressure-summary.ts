import { Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { READINGS_PER_SLOT } from '../../../core/helpers/measurement-slot.helper';
import { BloodPressureSummary } from '../../../core/models/api.models';

/** 7-day home average with its ESH classification, plus today's morning/evening progress. */
@Component({
  selector: 'app-blood-pressure-summary',
  imports: [TranslatePipe],
  templateUrl: './blood-pressure-summary.html',
  styleUrl: './blood-pressure-summary.scss',
})
export class BloodPressureSummaryCard {
  readonly summary = input.required<BloodPressureSummary>();

  protected readonly readingsPerSlot = READINGS_PER_SLOT;
  protected readonly average = computed(() => this.summary().lastSevenDays);
  protected readonly morningDone = computed(() => this.summary().todaySlots.morning >= READINGS_PER_SLOT);
  protected readonly eveningDone = computed(() => this.summary().todaySlots.evening >= READINGS_PER_SLOT);
}
