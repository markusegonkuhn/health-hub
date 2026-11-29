import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { GoogleHealthService } from '../../core/services/google-health.service';

/**
 * First step after the consent: offers the Fitbit connection, which is a
 * separate permission at Google. Skipped when there is nothing to offer.
 */
@Component({
  selector: 'app-welcome',
  imports: [TranslatePipe],
  templateUrl: './welcome.html',
})
export class Welcome implements OnInit {
  private readonly googleHealthService = inject(GoogleHealthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly isReady = signal(false);
  protected readonly isConnecting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const status = await this.googleHealthService.getStatus();
      if (!status.isConfigured || status.isConnected) {
        await this.skip();
        return;
      }
      this.isReady.set(true);
    } catch {
      await this.skip();
    }
  }

  protected async connect(): Promise<void> {
    this.isConnecting.set(true);
    this.errorMessage.set(null);
    try {
      await this.googleHealthService.startConnection();
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
      this.isConnecting.set(false);
    }
  }

  protected async skip(): Promise<void> {
    await this.router.navigate(['/today'], { replaceUrl: true });
  }
}
