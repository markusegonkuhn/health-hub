import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { AuthService } from '../../core/services/auth.service';

const TOKEN_FRAGMENT_PARAM = 'token';
const ERROR_QUERY_PARAM = 'error';

@Component({
  selector: 'app-login',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected email = '';
  protected password = '';
  protected readonly isSubmitting = signal(false);
  protected readonly isPasswordFormVisible = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.takeOverGoogleSignInResult();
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

  /** The server redirects back with `#token=…` on success or `?error=<key>` on failure. */
  private async takeOverGoogleSignInResult(): Promise<void> {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(TOKEN_FRAGMENT_PARAM);
    const errorKey = new URLSearchParams(window.location.search).get(ERROR_QUERY_PARAM);
    if (errorKey) {
      this.errorMessage.set(this.i18n.translateErrorKey(errorKey));
    }
    if (!token) {
      return;
    }
    // The token must not stay in the address bar or the history.
    history.replaceState(null, '', window.location.pathname);
    this.isSubmitting.set(true);
    if (await this.authService.completeGoogleSignIn(token)) {
      await this.router.navigate(['/today']);
      return;
    }
    this.isSubmitting.set(false);
    this.errorMessage.set(this.i18n.translate('auth.googleSignInFailed'));
  }
}
