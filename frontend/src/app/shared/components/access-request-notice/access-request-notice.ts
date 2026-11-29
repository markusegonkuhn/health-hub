import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AccessRequestsService } from '../../../core/services/access-requests.service';
import { AccountService } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';

/** For the admin on "Today": open requests from the landing page, so none waits unnoticed. */
@Component({
  selector: 'app-access-request-notice',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './access-request-notice.html',
})
export class AccessRequestNotice implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly accountService = inject(AccountService);
  private readonly accessRequestsService = inject(AccessRequestsService);

  protected readonly openCount = signal(0);

  async ngOnInit(): Promise<void> {
    if (this.authService.currentUser()?.role !== 'admin') {
      return;
    }
    try {
      if ((await this.accountService.getInstanceInfo()).acceptsAccessRequests) {
        this.openCount.set((await this.accessRequestsService.list()).length);
      }
    } catch {
      // A missing hint is no reason to disturb the start page.
    }
  }
}
