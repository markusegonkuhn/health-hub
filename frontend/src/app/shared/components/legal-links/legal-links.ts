import { Component, inject, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { InstanceInfo } from '../../../core/models/api.models';
import { AccountService } from '../../../core/services/account.service';

/** Imprint and privacy policy of this instance, where the operator configured them. */
@Component({
  selector: 'app-legal-links',
  imports: [TranslatePipe],
  templateUrl: './legal-links.html',
  styleUrl: './legal-links.scss',
})
export class LegalLinks implements OnInit {
  private readonly accountService = inject(AccountService);
  protected readonly instance = signal<InstanceInfo | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.instance.set(await this.accountService.getInstanceInfo());
    } catch {
      // Without the info there are simply no links.
    }
  }
}
