import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from './i18n.service';

/**
 * Impure on purpose: a pure pipe caches its result per input, so switching the
 * language would leave every already-rendered string in the old one. Resolving
 * a key is a map lookup, so running it on each check costs next to nothing.
 */
@Pipe({ name: 'translate', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string, params?: Record<string, string | number>): string {
    return this.i18n.translate(key, params);
  }
}
