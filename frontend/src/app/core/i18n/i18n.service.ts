import { Injectable, computed, signal } from '@angular/core';
import { Language, pickLanguage, pickLocaleTag } from './language.helper';
import { translationsDe } from './translations.de';
import { translationsEn } from './translations.en';

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
const LANGUAGE_STORAGE_KEY = 'healthhub.language';

const CATALOGUES: Record<Language, Record<string, string>> = {
  de: translationsDe,
  en: translationsEn,
};

/**
 * Every visible text goes through this service. The language is a signal, so
 * computed texts and the impure translate pipe follow a switch without a reload.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly browserLanguages = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  private readonly languageSignal = signal<Language>(pickLanguage(readStoredLanguage(), this.browserLanguages));

  readonly language = this.languageSignal.asReadonly();
  private readonly localeTag = computed(() => pickLocaleTag(this.languageSignal(), this.browserLanguages));
  private readonly catalogue = computed(() => CATALOGUES[this.languageSignal()]);

  constructor() {
    document.documentElement.lang = this.languageSignal();
  }

  /** BCP 47 tag for Intl formatting in the current language. */
  get languageTag(): string {
    return this.localeTag();
  }

  setLanguage(language: Language): void {
    this.languageSignal.set(language);
    document.documentElement.lang = language;
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }

  translate(key: string, params?: Record<string, string | number>): string {
    const template = this.catalogue()[key];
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
    return this.catalogue()[key] !== undefined;
  }

  /** The text for an `{ errorKey }` answer from the API, with a generic fallback. */
  translateApiError(error: unknown): string {
    return this.translateErrorKey((error as { error?: { errorKey?: string } })?.error?.errorKey);
  }

  /** Only catalogue keys are shown; anything else (e.g. from a URL) becomes the generic error. */
  translateErrorKey(errorKey: string | null | undefined): string {
    return this.translate(errorKey && this.catalogue()[errorKey] ? errorKey : 'error.unexpected');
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
    return this.translate(this.catalogue()[key] !== undefined ? key : fallbackKey);
  }

  formatDay(day: string): string {
    return new Intl.DateTimeFormat(this.languageTag, { weekday: 'short', day: '2-digit', month: '2-digit' }).format(
      new Date(`${day}T12:00:00`),
    );
  }
}

function readStoredLanguage(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}
