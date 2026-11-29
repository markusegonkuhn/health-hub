import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { InstanceInfo } from '../../core/models/api.models';
import { AccessRequestsService } from '../../core/services/access-requests.service';
import { AccountService } from '../../core/services/account.service';
import { LegalLinks } from '../../shared/components/legal-links/legal-links';

/** The four questions the app answers, shown as the promise of the landing page. */
const QUESTION_KEYS = ['cardiovascular', 'fitness', 'earlyDetection', 'longTerm'];

/** Start page for visitors of a shared instance: what it is, use it here or host it yourself. */
@Component({
  selector: 'app-landing',
  imports: [FormsModule, RouterLink, TranslatePipe, LegalLinks],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing implements OnInit {
  private readonly accountService = inject(AccountService);
  private readonly accessRequestsService = inject(AccessRequestsService);
  private readonly i18n = inject(I18nService);

  protected readonly questions = QUESTION_KEYS;
  protected readonly instance = signal<InstanceInfo | null>(null);
  protected email = '';
  protected message = '';
  /** Honeypot, hidden from people. */
  protected website = '';
  protected readonly isSubmitting = signal(false);
  protected readonly isReceived = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    this.instance.set(await this.accountService.getInstanceInfo());
  }

  protected async requestAccess(): Promise<void> {
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      await this.accessRequestsService.submit(this.email, this.message, this.website);
      this.isReceived.set(true);
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
