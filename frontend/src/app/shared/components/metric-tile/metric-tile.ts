import { Component, computed, inject, input } from '@angular/core';
import { formatMetricValue, metricFractionDigits } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { MetricOverview } from '../../../core/models/api.models';

/** One Fitbit Air metric: latest value, its day and the person's own normal range. */
@Component({
  selector: 'app-metric-tile',
  imports: [TranslatePipe],
  templateUrl: './metric-tile.html',
})
export class MetricTile {
  private readonly i18n = inject(I18nService);

  readonly metric = input.required<MetricOverview>();

  protected readonly valueLabel = computed(() => {
    const { latest, type } = this.metric();
    return latest ? formatMetricValue(this.i18n, type, latest.value) : null;
  });

  protected readonly dayLabel = computed(() => {
    const latest = this.metric().latest;
    return latest ? this.i18n.formatDay(latest.day) : null;
  });

  protected readonly rangeLabel = computed(() => {
    const { normalRange, type } = this.metric();
    if (!normalRange || type === 'sleep-duration') {
      return null;
    }
    const digits = metricFractionDigits(type);
    return this.i18n.translate('metric.normalRange', {
      low: this.i18n.formatNumber(normalRange.low, digits),
      high: this.i18n.formatNumber(normalRange.high, digits),
    });
  });
}
