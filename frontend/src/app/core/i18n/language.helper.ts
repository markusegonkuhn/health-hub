export const SUPPORTED_LANGUAGES = ['en', 'de'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Anyone whose browser asks for neither language gets English. */
export const DEFAULT_LANGUAGE: Language = 'en';

const isSupportedLanguage = (value: string | null | undefined): value is Language =>
  SUPPORTED_LANGUAGES.includes(value as Language);

/** An explicit choice wins; otherwise the first browser language we have a catalogue for. */
export function pickLanguage(storedLanguage: string | null, browserLanguages: readonly string[]): Language {
  if (isSupportedLanguage(storedLanguage)) {
    return storedLanguage;
  }
  const match = browserLanguages.map((tag) => tag.toLowerCase().split('-')[0]).find(isSupportedLanguage);
  return match ?? DEFAULT_LANGUAGE;
}

/**
 * Locale for dates and numbers: the browser's own regional tag when it matches the
 * language (en-US keeps US dates), otherwise a sensible 24-hour default.
 */
export function pickLocaleTag(language: Language, browserLanguages: readonly string[]): string {
  const regional = browserLanguages.find((tag) => tag.toLowerCase().startsWith(`${language}-`));
  if (regional) {
    return regional;
  }
  return language === 'de' ? 'de-DE' : 'en-GB';
}
