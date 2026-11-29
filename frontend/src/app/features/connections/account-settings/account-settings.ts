import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AccountProfile } from '../../../core/models/api.models';
import { AccountService } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';

/** Profile (birth year), data export and account deletion. */
@Component({
  selector: 'app-account-settings',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './account-settings.html',
})
export class AccountSettings implements OnInit {
  private readonly accountService = inject(AccountService);
  private readonly authService = inject(AuthService);
  private readonly i18n = inject(I18nService);

  protected readonly account = signal<AccountProfile | null>(null);
  protected birthYear: number | null = null;
  protected readonly isBusy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const account = await this.accountService.getAccount();
      this.account.set(account);
      this.birthYear = account.birthYear;
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    }
  }

  protected async saveBirthYear(): Promise<void> {
    await this.run(async () => {
      this.account.set(await this.accountService.updateBirthYear(this.birthYear || null));
      this.message.set(this.i18n.translate('account.profileSaved'));
    });
  }

  protected async downloadExport(): Promise<void> {
    await this.run(() => this.accountService.downloadExport());
  }

  protected async deleteAccount(): Promise<void> {
    if (!confirm(this.i18n.translate('account.confirmDelete'))) {
      return;
    }
    await this.run(async () => {
      await this.accountService.deleteAccount();
      this.authService.endLocalSession();
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.isBusy.set(true);
    this.message.set(null);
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
