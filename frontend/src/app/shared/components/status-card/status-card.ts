import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatSleepDuration } from '../../../core/helpers/metric-format.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { StatusAnswer, StatusLevel, StatusParams } from '../../../core/models/api.models';

/** Params with these names get special formatting before they go into a text. */
const SIGNED_PARAMS = new Set(['change']);
const DAY_PARAMS = new Set(['day']);
const METRIC_LIST_PARAMS = new Set(['signalTypes']);
/** Minutes shown as "6 h 41 min". */
const DURATION_PARAMS = new Set(['weekSleep', 'usualSleep', 'lastSleep', 'deficit']);
const DECIMAL_DIGITS = 1;
const CALENDAR_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SECTION_NUMBER_DIGITS = 2;

interface FactRow {
  label: string;
  /** null for facts that are a sentence only (e.g. a flag). */
  value: string | null;
  note: string | null;
  level: StatusLevel | null;
}

/**
 * One of the dashboard questions in the Fitnesslogger look: numbered kicker,
 * the answer as one bold sentence, and the facts as hairline rows with the
 * value on the right.
 */
@Component({
  selector: 'app-status-card',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './status-card.html',
  styleUrl: './status-card.scss',
})
export class StatusCard {
  private readonly i18n = inject(I18nService);

  /** i18n key of the question, e.g. "Wie steht es um Herz und Kreislauf?". */
  readonly questionKey = input.required<string>();
  readonly answer = input.required<StatusAnswer>();
  /** Position on the screen, shown as "— 01". */
  readonly number = input.required<number>();
  /** Optional link to the screen with the details. */
  readonly detailsLink = input<string | null>(null);
  /** Optional i18n key of a footnote, e.g. how an estimate is made. */
  readonly noteKey = input<string | null>(null);

  protected readonly sectionNumber = computed(() =>
    this.i18n.translate('status.sectionNumber', { number: String(this.number()).padStart(SECTION_NUMBER_DIGITS, '0') }),
  );

  protected readonly summary = computed(() =>
    this.i18n.translate(this.answer().summaryKey, this.formatParams(this.answer().params)),
  );

  protected readonly facts = computed<FactRow[]>(() =>
    this.answer().facts.map((fact) => {
      const params = this.formatParams(fact.params);
      if (!this.i18n.hasKey(`${fact.key}.label`)) {
        return { label: this.i18n.translate(fact.key, params), value: null, note: null, level: fact.level };
      }
      return {
        label: this.i18n.translate(`${fact.key}.label`, params),
        value: this.i18n.translate(`${fact.key}.value`, params),
        note: this.i18n.hasKey(`${fact.key}.note`) ? this.i18n.translate(`${fact.key}.note`, params) : null,
        level: fact.level,
      };
    }),
  );

  private formatParams(params: StatusParams): StatusParams {
    return Object.fromEntries(Object.entries(params).map(([name, value]) => [name, this.formatParam(name, value)]));
  }

  private formatParam(name: string, value: string | number): string {
    if (METRIC_LIST_PARAMS.has(name)) {
      return String(value)
        .split(',')
        .filter(Boolean)
        .map((type) => this.i18n.translate(`metric.name.${type}`))
        .join(', ');
    }
    if (DURATION_PARAMS.has(name)) {
      return formatSleepDuration(this.i18n, Number(value));
    }
    if (DAY_PARAMS.has(name)) {
      // An unparsable day must never take the whole card down.
      return CALENDAR_DAY_PATTERN.test(String(value)) ? this.i18n.formatDay(String(value)) : '';
    }
    if (typeof value !== 'number') {
      return value;
    }
    const formatted = this.i18n.formatNumber(value, Number.isInteger(value) ? 0 : DECIMAL_DIGITS);
    return SIGNED_PARAMS.has(name) && value > 0 ? `+${formatted}` : formatted;
  }
}
