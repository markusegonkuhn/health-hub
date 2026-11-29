import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { AccountService } from '../../core/services/account.service';
import { AuthService } from '../../core/services/auth.service';
import { LegalLinks } from '../../shared/components/legal-links/legal-links';

/** The paragraphs of the consent text, in reading order (keys under `consent.section.`). */
const CONSENT_SECTIONS = ['data', 'purpose', 'storage', 'thirdParties', 'withdrawal', 'noDiagnosis'];

@Component({
  selector: 'app-consent',
  imports: [FormsModule, TranslatePipe, LegalLinks],
  templateUrl: './consent.html',
})
export class Consent {
  private readonly accountService = inject(AccountService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly sections = CONSENT_SECTIONS;
  protected isAccepted = false;
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected async accept(): Promise<void> {
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const { consentVersion } = await this.accountService.getInstanceInfo();
      await this.accountService.acceptConsent(consentVersion);
      this.authService.markConsentGiven();
      await this.router.navigate(['/welcome']);
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected decline(): void {
    void this.authService.logout();
  }
}
