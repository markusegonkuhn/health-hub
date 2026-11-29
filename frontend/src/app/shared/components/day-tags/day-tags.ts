import { Component, effect, inject, input, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { DAY_TAGS, DayTag } from '../../../core/models/api.models';
import { JournalService } from '../../../core/services/journal.service';

/**
 * Tags for one day (alcohol, late meal, …). Every tap saves at once; the
 * Einflüsse view later compares the nights after tagged days with the rest.
 */
@Component({
  selector: 'app-day-tags',
  imports: [TranslatePipe],
  templateUrl: './day-tags.html',
})
export class DayTags {
  private readonly journalService = inject(JournalService);
  private readonly i18n = inject(I18nService);

  /** Calendar day `YYYY-MM-DD` the tags describe. */
  readonly day = input.required<string>();
  /** i18n key of the heading, e.g. "Heute abend" or "An diesem Tag". */
  readonly headingKey = input('dayTags.title');

  protected readonly allTags = DAY_TAGS;
  protected readonly selected = signal<DayTag[]>([]);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      void this.load(this.day());
    });
  }

  protected isSelected(tag: DayTag): boolean {
    return this.selected().includes(tag);
  }

  protected async toggle(tag: DayTag): Promise<void> {
    const previous = this.selected();
    const next = previous.includes(tag) ? previous.filter((entry) => entry !== tag) : [...previous, tag];
    this.selected.set(next);
    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      await this.journalService.saveNote(this.day(), next);
    } catch (error) {
      this.selected.set(previous);
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSaving.set(false);
    }
  }

  private async load(day: string): Promise<void> {
    const note = await this.journalService.getNote(day);
    if (note.day === this.day()) {
      this.selected.set(note.tags);
    }
  }
}
