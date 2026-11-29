import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { SUPPORTED_LANGUAGES } from '../../core/i18n/language.helper';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { GoogleHealthStatus, RegistrationMode } from '../../core/models/api.models';
import { AccountService } from '../../core/services/account.service';
import { AuthService } from '../../core/services/auth.service';
import { GoogleHealthService } from '../../core/services/google-health.service';
import { HeartRateMonitorService } from '../../core/services/heart-rate-monitor.service';
import { AccountSettings } from './account-settings/account-settings';
import { InvitationList } from './invitation-list/invitation-list';

/** `?google=` values the OAuth callback redirects back with. */
const CALLBACK_RESULTS = ['connected', 'denied', 'failed'];
/** How often the page re-reads the status while the server syncs. */
const SYNC_POLL_INTERVAL_MS = 4000;

@Component({
  selector: 'app-connections',
  imports: [TranslatePipe, AccountSettings, InvitationList],
  templateUrl: './connections.html',
  styleUrl: './connections.scss',
})
export class Connections implements OnInit {
  private readonly googleHealthService = inject(GoogleHealthService);
  private readonly authService = inject(AuthService);
  private readonly accountService = inject(AccountService);
  protected readonly i18n = inject(I18nService);
  protected readonly monitor = inject(HeartRateMonitorService);
  protected readonly languages = SUPPORTED_LANGUAGES;

  /** Bound from the query string by the router. */
  readonly google = input<string>();

  protected readonly status = signal<GoogleHealthStatus | null>(null);
  private readonly registrationMode = signal<RegistrationMode | null>(null);
  /** Invitations only matter to the admin, and only while the instance runs on invitations. */
  protected readonly canManageInvitations = computed(
    () => this.authService.currentUser()?.role === 'admin' && this.registrationMode() === 'invite',
  );
  protected readonly isBusy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly failedSources = computed(() =>
    (this.status()?.lastSyncResults ?? []).filter((result) => result.errorMessage),
  );
  protected readonly totalArchivedPoints = computed(() =>
    (this.status()?.archive ?? []).reduce((sum, source) => sum + source.points, 0),
  );

  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopPolling());
  }

  ngOnInit(): void {
    const callbackResult = this.google();
    if (callbackResult && CALLBACK_RESULTS.includes(callbackResult)) {
      this.message.set(this.i18n.translate(`connections.google.callback.${callbackResult}`));
    }
    void this.loadStatus();
    void this.loadRegistrationMode();
  }

  private async loadRegistrationMode(): Promise<void> {
    try {
      this.registrationMode.set((await this.accountService.getInstanceInfo()).registrationMode);
    } catch {
      // Without it the invitation card just stays hidden.
    }
  }

  protected async connectGoogle(): Promise<void> {
    this.isBusy.set(true);
    try {
      await this.googleHealthService.startConnection();
    } catch (error) {
      this.message.set(this.i18n.translateApiError(error));
      this.isBusy.set(false);
    }
  }

  protected async syncNow(): Promise<void> {
    this.message.set(null);
    try {
      await this.googleHealthService.startSync();
    } catch (error) {
      this.message.set(this.i18n.translateApiError(error));
    }
    await this.loadStatus();
  }

  protected async disconnectGoogle(): Promise<void> {
    if (!confirm(this.i18n.translate('connections.google.confirmDisconnect'))) {
      return;
    }
    await this.googleHealthService.disconnect();
    await this.loadStatus();
  }

  protected logout(): void {
    void this.authService.logout();
  }

  protected formatCount(value: number): string {
    return this.i18n.formatNumber(value);
  }

  /** Keeps re-reading while the server reports a running sync. */
  private async loadStatus(): Promise<void> {
    this.stopPolling();
    const status = await this.googleHealthService.getStatus();
    this.status.set(status);
    if (status.isSyncing) {
      this.pollTimer = setTimeout(() => void this.loadStatus(), SYNC_POLL_INTERVAL_MS);
    }
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
