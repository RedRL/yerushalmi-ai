import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AnalyticsService } from './core/analytics/analytics.service';
import { CookieNoticeComponent } from './core/analytics/cookie-notice.component';
import { ScrollTrackingService } from './core/analytics/scroll-tracking.service';
import { LocaleService } from './core/i18n/locale.service';
import { ScrollRestorationService } from './core/services/scroll-restoration.service';
import { DocumentScrollbarComponent } from './shared/components/document-scrollbar/document-scrollbar.component';
import { EmailComposeDialogComponent } from './shared/components/email-compose-dialog/email-compose-dialog.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, EmailComposeDialogComponent, DocumentScrollbarComponent, CookieNoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private readonly scrollRestoration = inject(ScrollRestorationService);
  /** Eagerly construct so document lang/dir, titles, and measurement boot together. */
  private readonly locale = inject(LocaleService);
  private readonly analytics = inject(AnalyticsService);
  private readonly scrollTracking = inject(ScrollTrackingService);

  ngOnInit(): void {
    this.scrollRestoration.init();
    document.addEventListener('invalid', (event) => event.preventDefault(), true);
    void this.locale;
    void this.analytics;
    void this.scrollTracking;
  }
}
