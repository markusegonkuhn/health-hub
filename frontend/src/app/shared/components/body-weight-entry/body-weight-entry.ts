import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BodyWeightService } from '../../../core/services/body-weight.service';

/** Morning weight from the scale: one field, one value per day. */
@Component({
  selector: 'app-body-weight-entry',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './body-weight-entry.html',
  styleUrl: './body-weight-entry.scss',
})
export class BodyWeightEntry {
  private readonly bodyWeightService = inject(BodyWeightService);
  private readonly i18n = inject(I18nService);

  protected weightKg: number | null = null;
  protected readonly isSaving = signal(false);
  protected readonly savedText = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  protected async save(): Promise<void> {
    if (this.weightKg === null) {
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      const saved = await this.bodyWeightService.saveWeight(this.weightKg);
      this.savedText.set(this.i18n.translate('bodyWeight.saved', { value: this.i18n.formatNumber(saved.weightKg, 1) }));
      this.weightKg = null;
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSaving.set(false);
    }
  }
}
