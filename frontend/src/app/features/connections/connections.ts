import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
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
const CALLBACK_RESULTS = ['denied', 'failed'];
/** Google consented: code and state wait in the fragment to be handed in by the signed-in user. */
const CALLBACK_COMPLETE = 'complete';
const CODE_FRAGMENT_PARAM = 'healthCode';
const STATE_FRAGMENT_PARAM = 'healthState';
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
  private readonly router = inject(Router);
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
    if (callbackResult === CALLBACK_COMPLETE) {
      void this.completeGoogleConnection();
    } else {
      void this.loadStatus();
    }
    void this.loadRegistrationMode();
  }

  private async completeGoogleConnection(): Promise<void> {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const code = fragment.get(CODE_FRAGMENT_PARAM);
    const state = fragment.get(STATE_FRAGMENT_PARAM);
    // Neither may stay in the address bar or the history.
    history.replaceState(null, '', window.location.pathname);
    if (code && state) {
      this.isBusy.set(true);
      try {
        await this.googleHealthService.completeConnection(code, state);
        this.message.set(this.i18n.translate('connections.google.callback.connected'));
      } catch (error) {
        this.message.set(this.i18n.translateApiError(error));
      } finally {
        this.isBusy.set(false);
      }
    }
    // The router keeps its own copy of the URL and would restore it after a cancelled navigation.
    await this.router.navigate([], { queryParams: {}, replaceUrl: true });
    await this.loadStatus();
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
