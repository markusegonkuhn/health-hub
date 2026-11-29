import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { I18nService } from './core/i18n/i18n.service';
import { AppUpdateService } from './core/services/app-update.service';
import { AuthService } from './core/services/auth.service';
import { BottomNav } from './shared/components/bottom-nav/bottom-nav';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNav],
  templateUrl: './app.html',
})
export class App {
  private readonly authService = inject(AuthService);

  protected readonly showNavigation = computed(() => {
    const user = this.authService.currentUser();
    return user !== null && !user.needsConsent;
  });

  constructor() {
    document.title = inject(I18nService).translate('app.documentTitle');
    inject(AppUpdateService).start();
  }
}
