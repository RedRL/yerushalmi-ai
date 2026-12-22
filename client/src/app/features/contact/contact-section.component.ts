import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { FIELD_LIMITS } from '../../core/config/field-limits.config';
import { LocaleService } from '../../core/i18n/locale.service';
import { ContactApiService } from '../../core/services/contact-api.service';
import { CONTACT_EMAIL_CONFIG, WHATSAPP_CONFIG } from '../../core/config/site.config';
import { EmailComposeDirective } from '../../shared/directives/email-compose.directive';
import { WhatsappClickDirective } from '../../shared/directives/whatsapp-click.directive';
import { RevealOnScrollDirective } from '../../shared/directives/reveal-on-scroll.directive';

@Component({
  selector: 'app-contact-section',
  imports: [ReactiveFormsModule, RevealOnScrollDirective, EmailComposeDirective, WhatsappClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './contact-section.component.html',
  styleUrl: './contact-section.component.scss',
})
export class ContactSectionComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly contactApi = inject(ContactApiService);
  private readonly analytics = inject(AnalyticsService);
  private readonly router = inject(Router);
  readonly i18n = inject(LocaleService);

  readonly whatsappUrl = computed(() =>
    WHATSAPP_CONFIG.buildUrl(this.i18n.t('site.whatsappDefaultMessage')),
  );
  privacyPath(): string {
    const path = this.router.url.split('?')[0].split('#')[0];
    return path.startsWith('/weddings') ? '/weddings/privacy' : '/clips/privacy';
  }

  readonly contactEmail = CONTACT_EMAIL_CONFIG.address;
  readonly contactEmailUrl = CONTACT_EMAIL_CONFIG.mailtoUrl;

  readonly isSubmitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submitSuccess = signal(false);

  readonly form = this.fb.group({
    name: this.fb.control('', [Validators.required, Validators.maxLength(FIELD_LIMITS.contactName)]),
    phone: this.fb.control('', [
      Validators.required,
      Validators.pattern(/^[0-9+\-\s()]{7,20}$/),
      Validators.maxLength(FIELD_LIMITS.contactPhone),
    ]),
    email: this.fb.control('', [
      Validators.required,
      Validators.email,
      Validators.maxLength(FIELD_LIMITS.contactEmail),
    ]),
    message: this.fb.control('', [
      Validators.required,
      Validators.minLength(5),
      Validators.maxLength(FIELD_LIMITS.simpleContactMessage),
    ]),
  });

  readonly limits = FIELD_LIMITS;

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.isSubmitting() || this.submitSuccess()) return;

    const page = this.analytics.capturePage('contact');
    this.isSubmitting.set(true);
    this.submitError.set(null);

    try {
      const value = this.form.getRawValue();
      const response = await firstValueFrom(
        this.contactApi.submitMessage({
          name: value.name.trim(),
          phone: value.phone.trim(),
          email: value.email.trim(),
          message: value.message.trim(),
          attribution: page ? this.analytics.leadRecord(page.page_path) : undefined,
        }),
      );
      this.submitSuccess.set(true);
      this.analytics.track(
        'contact_request',
        { page_section: 'contact' },
        { page, eventId: response.data.messageId, section: 'contact' },
      );
      this.form.reset({ name: '', phone: '', email: '', message: '' });
    } catch (error) {
      this.submitError.set(error instanceof Error ? error.message : this.i18n.t('simpleContact.failed'));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
