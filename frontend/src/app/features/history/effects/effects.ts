import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { formatMetricValue } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { MetricEffect, TagEffect } from '../../../core/models/api.models';
import { JournalService } from '../../../core/services/journal.service';
import { HistoryTabs } from '../history-tabs/history-tabs';

const MIN_TAGGED_NIGHTS = 3;

/** Whether a change of this metric is good news (HRV and sleep up, resting heart rate down). */
const HIGHER_IS_BETTER: Record<string, boolean> = {
  'heart-rate-variability': true,
  'resting-heart-rate': false,
  'sleep-duration': true,
};

interface EffectRow {
  type: string;
  difference: string;
  isUnfavourable: boolean;
  basis: string;
}

@Component({
  selector: 'app-effects',
  imports: [TranslatePipe, HistoryTabs],
  templateUrl: './effects.html',
})
export class Effects implements OnInit {
  private readonly journalService = inject(JournalService);
  private readonly i18n = inject(I18nService);

  protected readonly effects = signal<TagEffect[] | null>(null);
  protected readonly minTaggedNights = MIN_TAGGED_NIGHTS;

  /** Tags with data first, most frequently used first. */
  protected readonly cards = computed(() =>
    [...(this.effects() ?? [])]
      .filter((effect) => effect.taggedDays > 0)
      .sort((left, right) => Number(right.hasEnoughData) - Number(left.hasEnoughData) || right.taggedDays - left.taggedDays)
      .map((effect) => ({ ...effect, rows: effect.effects.map((entry) => this.toRow(entry)) })),
  );

  ngOnInit(): void {
    void this.load();
  }

  private toRow(effect: MetricEffect): EffectRow {
    const isRise = effect.difference > 0;
    const difference =
      effect.type === 'heart-rate-variability'
        ? `${isRise ? '+' : ''}${this.i18n.formatNumber(effect.relativePercent)} %`
        : effect.type === 'sleep-duration'
          ? this.i18n.translate('effects.minutes', { value: `${isRise ? '+' : ''}${this.i18n.formatNumber(effect.difference)}` })
          : `${isRise ? '+' : ''}${this.i18n.formatNumber(effect.difference, 1)} ${this.i18n.translate(`metric.unit.${effect.type}`)}`;
    return {
      type: effect.type,
      difference,
      isUnfavourable: isRise !== HIGHER_IS_BETTER[effect.type],
      basis: this.i18n.translate('effects.basis', {
        tagged: effect.taggedNights,
        other: effect.otherNights,
        usual: formatMetricValue(this.i18n, effect.type, effect.otherMean),
      }),
    };
  }

  private async load(): Promise<void> {
    this.effects.set(await this.journalService.getEffects());
  }
}
