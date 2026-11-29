import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Invitation } from '../../../core/models/api.models';
import { InvitationsService } from '../../../core/services/invitations.service';

/** Admin only, in invite mode: who may create an account. */
@Component({
  selector: 'app-invitation-list',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './invitation-list.html',
})
export class InvitationList implements OnInit {
  private readonly invitationsService = inject(InvitationsService);
  protected readonly i18n = inject(I18nService);

  protected readonly invitations = signal<Invitation[]>([]);
  protected email = '';
  protected readonly isBusy = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.run(async () => this.invitations.set(await this.invitationsService.list()));
  }

  protected async invite(): Promise<void> {
    await this.run(async () => {
      this.invitations.set(await this.invitationsService.invite(this.email));
      this.email = '';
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
