import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocaleService } from '../i18n/locale.service';
import { AnalyticsController, mapStorage, type AnalyticsUiState } from './analytics-controller';
import type { AnalyticsEventName } from './analytics-catalog';
import type { AnalyticsParamValue } from './analytics-sanitize';
import { isCollectionPath, navigationPath } from './analytics-sanitize';
import type { LeadAttribution } from './attribution';
import { BrowserAnalyticsTransport } from './browser-analytics-transport';
import type { PageSnapshot } from './analytics-controller';

const HIDDEN_UI: AnalyticsUiState = {
  banner: 'hidden',
  preferencesOpen: false,
  bannerForced: false,
  showSettings: false,
  analyticsGranted: false,
  marketingGranted: false,
  analyticsChoiceRequired: false,
  marketingChoiceRequired: false,
};

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly locale = inject(LocaleService);
  private readonly controller: AnalyticsController | null;
  readonly ui = signal<AnalyticsUiState>(HIDDEN_UI);
  /** Draft checkbox state. Written only when the visitor saves preferences. */
  readonly analyticsChoice = signal(false);
  readonly marketingChoice = signal(false);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      this.controller = null;
      return;
    }
    const analytics = environment.analytics;
    this.controller = new AnalyticsController({
      enabled: analytics.enabled,
      showNotice: !isCollectionPath(location.pathname),
      ga4MeasurementId: analytics.ga4MeasurementId,
      metaPixelId: analytics.metaPixelId,
      analyticsPolicy: analytics.analyticsPolicy,
      marketingPolicy: analytics.marketingPolicy,
      path: () => navigationPath(this.router.url),
      locale: () => this.locale.locale(),
      origin: () => window.location.origin,
      initialPath: window.location.pathname,
      initialSearch: window.location.search,
      transport: new BrowserAnalyticsTransport(),
      local: mapStorage(window.localStorage),
      session: mapStorage(window.sessionStorage),
    });
    this.controller.start();
    this.publish();

    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => {
      this.noteNavigation(event.id, event.urlAfterRedirects);
    });
  }

  capturePage(section?: string): PageSnapshot | null {
    return this.controller?.capturePage(section) ?? null;
  }

  track(
    name: AnalyticsEventName,
    params: Record<string, AnalyticsParamValue | null | undefined> = {},
    options: { page?: PageSnapshot | null; eventId?: string; section?: string } = {},
  ): void {
    this.controller?.track(name, params, {
      page: options.page ?? undefined,
      eventId: options.eventId,
      section: options.section,
    });
  }

  leadRecord(pagePath: string): LeadAttribution | undefined {
    if (!this.controller) return undefined;
    return this.controller.leadRecord(pagePath, this.locale.locale());
  }

  acknowledge(): void {
    this.controller?.acknowledge();
    this.publish();
  }

  acceptAll(): void {
    this.controller?.acceptAll();
    this.publish();
  }

  rejectAll(): void {
    this.controller?.rejectAll();
    this.publish();
  }

  showCookieNotice(): void {
    const ui = this.ui();
    this.analyticsChoice.set(ui.analyticsGranted);
    this.marketingChoice.set(ui.marketingGranted);
    this.controller?.showMainNotice();
    this.publish();
  }

  openPreferences(): void {
    const ui = this.ui();
    this.analyticsChoice.set(ui.analyticsGranted);
    this.marketingChoice.set(ui.marketingGranted);
    this.controller?.openPreferences();
    this.publish();
  }

  closePreferences(): void {
    const ui = this.ui();
    this.analyticsChoice.set(ui.analyticsGranted);
    this.marketingChoice.set(ui.marketingGranted);
    this.controller?.closePreferences();
    this.publish();
  }

  savePreferences(analytics: boolean, marketing: boolean): void {
    this.controller?.savePreferences(analytics, marketing);
    this.publish();
  }

  withdraw(): void {
    this.controller?.withdraw();
    this.publish();
  }

  private noteNavigation(id: number, url: string): void {
    this.controller?.noteNavigation({ id, path: navigationPath(url) });
    this.publish();
  }

  private publish(): void {
    this.ui.set(this.controller?.uiState() ?? HIDDEN_UI);
  }
}
