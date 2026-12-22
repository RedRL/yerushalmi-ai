import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { AnalyticsService } from './analytics.service';
import { LocaleService } from '../i18n/locale.service';
import { navigationPath } from './analytics-sanitize';

@Component({
  selector: 'app-cookie-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cookie-notice.component.html',
  styleUrl: './cookie-notice.component.scss',
})
export class CookieNoticeComponent {
  private readonly router = inject(Router);
  readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);
  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => navigationPath(this.router.url)),
    ),
    { initialValue: navigationPath(this.router.url) },
  );
  readonly onPrivacyPage = computed(() => {
    const path = this.path();
    return path === '/clips/privacy' || path === '/weddings/privacy' || path === '/privacy';
  });

  privacyLink(): string {
    return this.path().startsWith('/weddings') ? '/weddings/privacy' : '/clips/privacy';
  }

  /** Privacy pages stay readable without the automatic notice. Cookie settings can still open it. */
  showAutomaticBanner(bannerForced: boolean): boolean {
    return !this.onPrivacyPage() || bannerForced;
  }
}
