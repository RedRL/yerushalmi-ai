import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { environment } from '../environments/environment';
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
  readonly pilotStatus = signal('');
  private checking = false;
  private lastCheck = 0;

  private async checkPilot() {
    if (this.checking || document.hidden || Date.now() - this.lastCheck < 600000) return;
    this.checking = true;
    const timer = setTimeout(() => this.pilotStatus.set(this.locale.tx({
      he: 'מתחברים לשרת הפיילוט. זה עשוי לקחת כדקה. אפשר להמשיך למלא פרטים.',
      en: 'Connecting to the pilot server. This may take a minute. You can keep filling in the form.',
    })), 2000);
    try {
      const response = await fetch('/pilot-api/ready', {
        credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(90000),
      });
      if (!response.ok || (await response.text()).trim() !== 'OK') throw Error();
      this.lastCheck = Date.now();
      this.pilotStatus.set('');
    } catch {
      this.pilotStatus.set(this.locale.tx({
        he: 'אין כרגע חיבור לשרת הפיילוט. לחצו כאן לבדיקה חוזרת.',
        en: 'Pilot server unavailable. Click to retry.',
      }));
    } finally {
      clearTimeout(timer);
      this.checking = false;
    }
  }
  readonly retryPilot = () => void this.checkPilot();
  private readonly scrollRestoration = inject(ScrollRestorationService);
  /** Eagerly construct so document lang/dir, titles, and measurement boot together. */
  private readonly locale = inject(LocaleService);
  private readonly analytics = inject(AnalyticsService);
  private readonly scrollTracking = inject(ScrollTrackingService);

  ngOnInit(): void {
    if (environment.apiBaseUrl === '/pilot-api') {
      this.retryPilot();
      document.addEventListener('visibilitychange', this.retryPilot);
    }
    this.scrollRestoration.init();
    document.addEventListener('invalid', (event) => event.preventDefault(), true);
    void this.locale;
    void this.analytics;
    void this.scrollTracking;
  }
}
