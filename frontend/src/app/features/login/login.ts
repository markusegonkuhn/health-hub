import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { RegistrationMode } from '../../core/models/api.models';
import { AccountService } from '../../core/services/account.service';
import { AuthService } from '../../core/services/auth.service';
import { LegalLinks } from '../../shared/components/legal-links/legal-links';

const CODE_FRAGMENT_PARAM = 'signInCode';
const ERROR_QUERY_PARAM = 'error';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, TranslatePipe, LegalLinks],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly accountService = inject(AccountService);

  protected email = '';
  protected password = '';
  protected readonly isSubmitting = signal(false);
  protected readonly isPasswordFormVisible = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly registrationMode = signal<RegistrationMode | null>(null);

  ngOnInit(): void {
    void this.takeOverGoogleSignInResult();
    void this.loadRegistrationMode();
  }

  private async loadRegistrationMode(): Promise<void> {
    try {
      this.registrationMode.set((await this.accountService.getInstanceInfo()).registrationMode);
    } catch {
      // The hint under the button is optional.
    }
  }

  protected signInWithGoogle(): void {
    this.isSubmitting.set(true);
    this.authService.startGoogleSignIn();
  }

  protected showPasswordForm(): void {
    this.isPasswordFormVisible.set(true);
  }

  protected async submit(): Promise<void> {
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      await this.authService.login(this.email, this.password);
      await this.router.navigate(['/today']);
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  /** The server redirects back with `#signInCode=…` on success or `?error=<key>` on failure. */
  private async takeOverGoogleSignInResult(): Promise<void> {
    const signInCode = new URLSearchParams(window.location.hash.slice(1)).get(CODE_FRAGMENT_PARAM);
    const errorKey = new URLSearchParams(window.location.search).get(ERROR_QUERY_PARAM);
    if (errorKey) {
      this.errorMessage.set(this.i18n.translateErrorKey(errorKey));
    }
    if (!signInCode) {
      return;
    }
    // The code must not stay in the address bar or the history.
    history.replaceState(null, '', window.location.pathname);
    this.isSubmitting.set(true);
    try {
      await this.authService.completeGoogleSignIn(signInCode);
      await this.router.navigate(['/today']);
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
      // The router keeps its own copy of the URL and would restore the spent code.
      await this.router.navigate([], { queryParams: {}, replaceUrl: true });
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
