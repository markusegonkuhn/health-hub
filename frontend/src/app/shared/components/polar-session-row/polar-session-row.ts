import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { PolarSessionListItem } from '../../../core/models/api.models';

/** Studies tie a 60 s heart rate recovery of 12 bpm or less to higher risk (concept §5.6). */
const LOW_HEART_RATE_RECOVERY_BPM = 12;
const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;

@Component({
  selector: 'app-polar-session-row',
  imports: [TranslatePipe],
  templateUrl: './polar-session-row.html',
})
export class PolarSessionRow {
  private readonly i18n = inject(I18nService);

  readonly session = input.required<PolarSessionListItem>();

  protected readonly startedAtLabel = computed(() => this.i18n.formatDateTime(this.session().startedAt));
  protected readonly durationMinutes = computed(() =>
    Math.max(1, Math.round(this.session().summary.durationSeconds / SECONDS_PER_MINUTE)),
  );
  protected readonly rmssdLabel = computed(() => {
    const rmssd = this.session().summary.rmssdMs;
    return rmssd === null ? null : this.i18n.formatNumber(rmssd);
  });
  protected readonly artefactPercent = computed(() => Math.round(this.session().summary.artefactShare * PERCENT));
  protected readonly isRecoveryLow = computed(() => {
    const recovery = this.session().summary.heartRateRecovery;
    return recovery !== null && recovery.drop <= LOW_HEART_RATE_RECOVERY_BPM;
  });
}
