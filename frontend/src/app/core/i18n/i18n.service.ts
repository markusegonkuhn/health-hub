import { Injectable } from '@angular/core';
import { translationsDe } from './translations.de';

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

/**
 * German only for now. Every visible text still goes through this service, so
 * a second catalogue can be added without touching a template.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly languageTag = 'de-DE';

  translate(key: string, params?: Record<string, string | number>): string {
    const template = translationsDe[key];
    if (template === undefined) {
      return key;
    }
    if (!params) {
      return template;
    }
    return template.replace(PLACEHOLDER_PATTERN, (match, name: string) =>
      params[name] !== undefined ? String(params[name]) : match,
    );
  }

  hasKey(key: string): boolean {
    return translationsDe[key] !== undefined;
  }

  /** The text for an `{ errorKey }` answer from the API, with a generic fallback. */
  translateApiError(error: unknown): string {
    return this.translateErrorKey((error as { error?: { errorKey?: string } })?.error?.errorKey);
  }

  /** Only catalogue keys are shown; anything else (e.g. from a URL) becomes the generic error. */
  translateErrorKey(errorKey: string | null | undefined): string {
    return this.translate(errorKey && translationsDe[errorKey] ? errorKey : 'error.unexpected');
  }

  formatNumber(value: number, fractionDigits = 0): string {
    return new Intl.NumberFormat(this.languageTag, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(value);
  }

  formatDateTime(isoDate: string): string {
    return new Intl.DateTimeFormat(this.languageTag, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));
  }

  formatTime(epochMs: number): string {
    return new Intl.DateTimeFormat(this.languageTag, { hour: '2-digit', minute: '2-digit' }).format(new Date(epochMs));
  }

  formatDayWithYear(day: string): string {
    return new Intl.DateTimeFormat(this.languageTag, { day: '2-digit', month: '2-digit', year: '2-digit' }).format(
      new Date(`${day}T12:00:00`),
    );
  }

  formatLongDay(day: string): string {
    return new Intl.DateTimeFormat(this.languageTag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
      new Date(`${day}T12:00:00`),
    );
  }

  /** Translates `key` if the catalogue has it, otherwise `fallbackKey` (for provider enums we may not know yet). */
  translateOr(key: string, fallbackKey: string): string {
    return this.translate(translationsDe[key] !== undefined ? key : fallbackKey);
  }

  formatDay(day: string): string {
    return new Intl.DateTimeFormat(this.languageTag, { weekday: 'short', day: '2-digit', month: '2-digit' }).format(
      new Date(`${day}T12:00:00`),
    );
  }
}
