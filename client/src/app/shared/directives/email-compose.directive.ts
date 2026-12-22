import { Directive, ElementRef, HostListener, inject } from '@angular/core';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { EmailComposeDialogService } from '../components/email-compose-dialog/email-compose-dialog.service';

/** Opens the compose chooser on a real desktop. Touch devices keep the mailto link. */
@Directive({
  selector: 'a[appEmailCompose]',
})
export class EmailComposeDirective {
  private readonly dialog = inject(EmailComposeDialogService);
  private readonly analytics = inject(AnalyticsService);
  private readonly host = inject(ElementRef<HTMLAnchorElement>);

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const placement = this.placement();
    if (!this.isDesktopPointer()) {
      this.analytics.track('email_intent', { placement, method: 'mailto', page_section: placement });
      return;
    }

    event.preventDefault();
    const href = (event.currentTarget as HTMLAnchorElement).getAttribute('href') ?? '';
    const address = decodeURIComponent(href.replace(/^mailto:/i, '').split('?')[0]).trim();
    if (!address) return;
    this.dialog.open(address, placement);
  }

  private placement(): 'footer' | 'contact_section' | 'terms' | 'privacy' {
    const value = this.host.nativeElement.dataset['emailPlacement'];
    if (value === 'footer' || value === 'contact_section' || value === 'terms' || value === 'privacy') return value;
    return 'footer';
  }

  /** Fine pointer with hover. Wide iPads and fold screens stay on the mail link. */
  private isDesktopPointer(): boolean {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }
}
