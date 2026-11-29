import { Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { StatusLevel } from '../../../core/models/api.models';

const SECTION_NUMBER_DIGITS = 2;

/** One question on the board: number, question, and the traffic light as one word. Tapping opens the details. */
@Component({
  selector: 'app-status-tile',
  imports: [TranslatePipe],
  templateUrl: './status-tile.html',
  styleUrl: './status-tile.scss',
})
export class StatusTile {
  readonly questionKey = input.required<string>();
  readonly level = input.required<StatusLevel>();
  readonly number = input.required<number>();
  readonly opened = output<void>();

  protected readonly sectionNumber = computed(() => String(this.number()).padStart(SECTION_NUMBER_DIGITS, '0'));
}
