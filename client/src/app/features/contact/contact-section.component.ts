import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { validEmail } from '../../shared/utils/email.util';

function emailAddress(control: AbstractControl) {
  const value = String(control.value ?? '').trim();
  return !value || validEmail(value) ? null : { email: true };
}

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
      emailAddress,
      Validators.maxLength(FIELD_LIMITS.contactEmail),
    ]),
    message: this.fb.control('', [
      Validators.required,
      Validators.minLength(5),
      Validators.maxLength(FIELD_LIMITS.simpleContactMessage),
    ]),
  });

  readonly limits = FIELD_LIMITS;
  get missingFields() {
    const fields: string[] = [];
    const label = (
      key: 'simpleContact.name' | 'simpleContact.phone' | 'simpleContact.email' | 'simpleContact.message',
    ) => this.i18n.t(key).replace(/\s*\*$/, '');
    if (this.form.controls.name.invalid) fields.push(label('simpleContact.name'));
    if (this.form.controls.phone.invalid) fields.push(label('simpleContact.phone'));
    if (this.form.controls.email.invalid) fields.push(label('simpleContact.email'));
    if (this.form.controls.message.invalid) fields.push(label('simpleContact.message'));
    return fields.join(', ');
  }
  get submitTip() {
    const email = this.form.controls.email.value.trim();
    const phone = this.form.controls.phone.value.trim();
    if (email && this.form.controls.email.invalid) return this.i18n.t('validation.emailInvalid');
    if (phone && this.form.controls.phone.invalid) return this.i18n.t('validation.phoneInvalid');
    if (this.missingFields)
      return this.i18n.tf('validation.completeFields', { fields: this.missingFields });
    return this.submitError() ?? '';
  }

  constructor() {
    const reference = /^#contact-(\d+)$/.exec(location.hash)?.[1];
    if (reference) {
      this.form.controls.message.setValue(
        this.i18n.isEnglish()
          ? `Hi, I’d like to change the package or duration for inquiry #${reference}.`
          : `שלום, אשמח לשנות את החבילה או את האורך בפנייה מספר ${reference}.`,
      );
    }
  }

  async submit(): Promise<void> {
    if (this.missingFields || this.isSubmitting() || this.submitSuccess()) return;

    const page = this.analytics.capturePage('contact');
    this.isSubmitting.set(true);
    this.submitError.set(null);

    try {
      const value = this.form.getRawValue();
      const payload = {
        name: value.name.trim(),
        phone: value.phone.trim(),
        email: value.email.trim(),
        message: value.message.trim(),
      };
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))),
      ).join('.');
      let eventId = crypto.randomUUID();
      try {
        const saved = JSON.parse(sessionStorage.getItem('contact-key') || 'null');
        if (saved?.hash === hash && typeof saved.eventId === 'string' && saved.eventId) eventId = saved.eventId;
        sessionStorage.setItem('contact-key', JSON.stringify({ hash, eventId }));
      } catch {}
      const response = await firstValueFrom(
        this.contactApi.submitMessage({
          ...payload,
          attribution: page ? this.analytics.leadRecord(page.page_path) : undefined,
        }),
      );
      this.submitSuccess.set(true);
      this.analytics.track(
        'contact_request',
        { page_section: 'contact' },
        { page, eventId, section: 'contact' },
      );
      try {
        sessionStorage.removeItem('contact-key');
      } catch {}
      this.form.reset({ name: '', phone: '', email: '', message: '' });
    } catch (error) {
      this.submitError.set(error instanceof Error ? error.message : this.i18n.t('simpleContact.failed'));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
