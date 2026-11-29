import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { isOutsideReference } from '../../core/helpers/lab-reference.helper';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { LabResult } from '../../core/models/api.models';
import { LabResultsService } from '../../core/services/lab-results.service';

const DECIMAL_DIGITS = 2;

/** The latest lab report, line by line, with values outside the printed range marked. */
@Component({
  selector: 'app-lab-results',
  imports: [TranslatePipe],
  templateUrl: './lab-results.html',
  styleUrl: './lab-results.scss',
})
export class LabResults implements OnInit {
  private readonly labResultsService = inject(LabResultsService);
  protected readonly i18n = inject(I18nService);

  protected readonly labResult = signal<LabResult | null | undefined>(undefined);

  protected readonly rows = computed(() =>
    (this.labResult()?.values ?? []).map((entry) => ({
      name: entry.name,
      value: this.i18n.formatNumber(entry.value, Number.isInteger(entry.value) ? 0 : DECIMAL_DIGITS),
      unit: entry.unit,
      reference: entry.reference ?? null,
      isOutside: isOutsideReference(entry.value, entry.reference),
    })),
  );

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    this.labResult.set(await this.labResultsService.getLatest());
  }
}
