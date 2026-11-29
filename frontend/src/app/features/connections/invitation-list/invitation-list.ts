import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AccessRequest, Invitation } from '../../../core/models/api.models';
import { AccessRequestsService } from '../../../core/services/access-requests.service';
import { InvitationsService } from '../../../core/services/invitations.service';

/** Admin only, in invite mode: requests from the landing page and who may create an account. */
@Component({
  selector: 'app-invitation-list',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './invitation-list.html',
})
export class InvitationList implements OnInit {
  private readonly invitationsService = inject(InvitationsService);
  private readonly accessRequestsService = inject(AccessRequestsService);
  protected readonly i18n = inject(I18nService);

  protected readonly invitations = signal<Invitation[]>([]);
  protected readonly accessRequests = signal<AccessRequest[]>([]);
  /** After an invitation: a prepared mail so the person knows they can sign in. */
  protected readonly notifyMailLink = signal<{ email: string; href: string } | null>(null);
  protected email = '';
  protected readonly isBusy = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.run(async () => {
      const [invitations, accessRequests] = await Promise.all([this.invitationsService.list(), this.accessRequestsService.list()]);
      this.invitations.set(invitations);
      this.accessRequests.set(accessRequests);
    });
  }

  protected async invite(): Promise<void> {
    await this.run(async () => {
      const email = this.email;
      this.invitations.set(await this.invitationsService.invite(email));
      this.email = '';
      this.prepareNotifyMail(email);
    });
  }

  protected async inviteRequest(request: AccessRequest): Promise<void> {
    await this.run(async () => {
      this.accessRequests.set(await this.accessRequestsService.invite(request.id));
      this.invitations.set(await this.invitationsService.list());
      this.prepareNotifyMail(request.email);
    });
  }

  protected async declineRequest(request: AccessRequest): Promise<void> {
    if (!confirm(this.i18n.translate('accessRequests.confirmDecline', { email: request.email }))) {
      return;
    }
    await this.run(async () => this.accessRequests.set(await this.accessRequestsService.decline(request.id)));
  }

  private prepareNotifyMail(email: string): void {
    const subject = this.i18n.translate('invitations.mail.subject');
    const body = this.i18n.translate('invitations.mail.body', { url: window.location.origin });
    this.notifyMailLink.set({
      email,
      // The address was validated by the server; mail clients expect the @ unencoded.
      href: `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    });
  }

  protected async withdraw(invitation: Invitation): Promise<void> {
    if (!confirm(this.i18n.translate('invitations.confirmWithdraw', { email: invitation.email }))) {
      return;
    }
    await this.run(async () => this.invitations.set(await this.invitationsService.withdraw(invitation.id)));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.isBusy.set(true);
    this.errorMessage.set(null);
    try {
      await action();
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isBusy.set(false);
    }
  }
}
