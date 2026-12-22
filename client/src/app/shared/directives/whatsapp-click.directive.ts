import { Directive, HostListener, inject, input } from '@angular/core';
import { AnalyticsService } from '../../core/analytics/analytics.service';

@Directive({
  selector: 'a[appWhatsappClick]',
})
export class WhatsappClickDirective {
  private readonly analytics = inject(AnalyticsService);
  readonly placement = input.required<'footer' | 'contact_section' | 'inquiry_success'>({ alias: 'appWhatsappClick' });

  @HostListener('click')
  onClick(): void {
    this.analytics.track('whatsapp_click', {
      placement: this.placement(),
      page_section: this.placement(),
    });
  }
}
