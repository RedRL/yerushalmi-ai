import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AnalyticsService } from '../../../core/analytics/analytics.service';
import { CONTACT_EMAIL_CONFIG, SITE_CONFIG, WHATSAPP_CONFIG } from '../../../core/config/site.config';
import { LocaleService } from '../../../core/i18n/locale.service';
import { EmailComposeDirective } from '../../directives/email-compose.directive';
import { WhatsappClickDirective } from '../../directives/whatsapp-click.directive';
import { resetPageScrollPosition } from '../../utils/scroll-restoration.util';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, EmailComposeDirective, WhatsappClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);

  readonly brandName = SITE_CONFIG.brandName;
  readonly contactEmail = CONTACT_EMAIL_CONFIG.address;
  readonly contactEmailUrl = CONTACT_EMAIL_CONFIG.mailtoUrl;
  readonly currentYear = new Date().getFullYear();

  readonly tagline = computed(() => this.i18n.t('site.tagline'));
  readonly whatsappUrl = computed(() =>
    WHATSAPP_CONFIG.buildUrl(this.i18n.t('site.whatsappDefaultMessage')),
  );

  termsPath(): string {
    return this.onWeddings() ? '/weddings/terms' : '/clips/terms';
  }

  privacyPath(): string {
    return this.onWeddings() ? '/weddings/privacy' : '/clips/privacy';
  }

  openCookieSettings(): void {
    this.analytics.showCookieNotice();
  }

  onLegalPageClick(target: string, event: Event): void {
    const path = this.currentPath();
    if (path !== target) return;

    event.preventDefault();
    resetPageScrollPosition(path);
  }

  private onWeddings(): boolean {
    return this.currentPath().startsWith('/weddings');
  }

  private currentPath(): string {
    return this.router.url.split('?')[0].split('#')[0];
  }
}
