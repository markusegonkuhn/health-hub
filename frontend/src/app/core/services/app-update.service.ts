import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { HeartRateMonitorService } from './heart-rate-monitor.service';

/** Pages with input that a reload would throw away. */
const PAGES_WITH_INPUT = ['/blood-pressure'];

/**
 * Keeps the installed app current. Without this, a downloaded version only
 * takes over once every window of the app was closed, which on a phone can
 * take days. A new version is swapped in as soon as it is ready, or when the
 * app comes back to the foreground, but never while the H10 is connected
 * (a reload would drop the Bluetooth link and any running recording) and
 * never on a page with unsaved input.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly router = inject(Router);
  private readonly monitor = inject(HeartRateMonitorService);
  private hasVersionWaiting = false;

  start(): void {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
      .subscribe(async () => {
        await this.swUpdate.activateUpdate();
        this.hasVersionWaiting = true;
        this.applyWaitingVersion();
      });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      this.applyWaitingVersion();
      void this.swUpdate.checkForUpdate();
    });
  }

  private isBusy(): boolean {
    const state = this.monitor.connectionState();
    const isMonitorActive = state === 'connected' || state === 'connecting';
    return isMonitorActive || PAGES_WITH_INPUT.includes(this.router.url.split(/[?#]/)[0]);
  }

  private applyWaitingVersion(): void {
    if (!this.hasVersionWaiting || this.isBusy()) {
      return;
    }
    this.hasVersionWaiting = false;
    location.reload();
  }
}
