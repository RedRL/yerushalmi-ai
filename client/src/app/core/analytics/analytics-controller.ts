import {
  campaignSearch,
  leadAttribution,
  mergeFirstTouch,
  noteLandingPath,
  parseAcquisition,
  type Acquisition,
  type LeadAttribution,
} from './attribution';
import { ANALYTICS_CATALOG, type AnalyticsEventName } from './analytics-catalog';
import { analyticsPath, isCollectionPath, isPersonalAreaPath, pageNameFromPath, sanitizeParams, type AnalyticsParamValue } from './analytics-sanitize';
import {
  acknowledgeNotice,
  bannerMode,
  denyAll,
  grantAll,
  initialConsent,
  providerActive,
  savePreferences,
  showConsentSettings,
  type ActivationPolicy,
  type BannerMode,
  type ConsentChoices,
} from './consent-policy';

export interface PageSnapshot {
  page_path: string;
  page_location: string;
  page_name: string;
  page_section: string;
  locale: 'he' | 'en';
}

export interface AnalyticsTransport {
  ensureGa(measurementId: string, consent: { analytics: boolean; marketing: boolean }): Promise<'ready' | 'blocked'>;
  ensureMeta(pixelId: string): Promise<'ready' | 'blocked'>;
  updateConsent(consent: { analytics: boolean; marketing: boolean }): void;
  gaEvent(name: string, params: Record<string, AnalyticsParamValue>, options?: { eventId?: string }): void;
  metaEvent(
    name: string,
    kind: 'standard' | 'custom',
    params: Record<string, AnalyticsParamValue>,
    eventId?: string,
  ): void;
  revokeMarketing(): void;
  grantMarketing(): void;
  setAnalyticsDisabled(measurementId: string, disabled: boolean): void;
  clearTrackingCookies(consent: { analytics: boolean; marketing: boolean }): void;
}

export interface MemoryStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export interface AnalyticsHost {
  enabled: boolean;
  /** When false, scripts and events stay off, but the notice can still render. */
  showNotice: boolean;
  ga4MeasurementId: string;
  metaPixelId: string;
  analyticsPolicy: ActivationPolicy;
  marketingPolicy: ActivationPolicy;
  path(): string;
  locale(): 'he' | 'en';
  origin(): string;
  initialPath: string;
  initialSearch: string;
  transport: AnalyticsTransport;
  local: MemoryStorage | null;
  session: MemoryStorage | null;
}

export interface AnalyticsUiState {
  banner: BannerMode;
  preferencesOpen: boolean;
  /** True after Cookie settings or Back, so a privacy page can show the notice on request. */
  bannerForced: boolean;
  showSettings: boolean;
  analyticsGranted: boolean;
  marketingGranted: boolean;
  analyticsChoiceRequired: boolean;
  marketingChoiceRequired: boolean;
}

const CONSENT_KEY = 'yerushalmi.consent.v1';
const ATTRIBUTION_KEY = 'yerushalmi.attribution.v1';

export interface DispatchedEvent {
  name: AnalyticsEventName;
  destination: 'ga4' | 'meta';
  params: Record<string, AnalyticsParamValue>;
  eventId?: string;
}

type ProviderState = 'idle' | 'loading' | 'ready' | 'blocked';

interface QueuedGaEvent {
  name: AnalyticsEventName;
  params: Record<string, AnalyticsParamValue>;
  eventId?: string;
  occurredAt: number;
  campaignPageView: boolean;
}

interface QueuedMetaEvent {
  name: string;
  kind: 'standard' | 'custom';
  params: Record<string, AnalyticsParamValue>;
  eventId?: string;
  occurredAt: number;
}

export class AnalyticsController {
  private consent: ConsentChoices = initialConsent();
  private acquisition: Acquisition;
  private preferencesOpen = false;
  /** Back returns to the main notice without writing a new choice. */
  private returnToBanner = false;
  private readonly sentIds = new Set<string>();
  private lastNavigationId: number | null = null;
  private gaState: ProviderState = 'idle';
  private metaState: ProviderState = 'idle';
  private campaignReserved = false;
  private campaignDelivered = false;
  private lastPagePath: string | null = null;
  private gaPageViewNav: number | null = null;
  private metaPageViewNav: number | null = null;
  private readonly gaQueue: QueuedGaEvent[] = [];
  private readonly metaQueue: QueuedMetaEvent[] = [];
  readonly dispatched: DispatchedEvent[] = [];

  constructor(private readonly host: AnalyticsHost) {
    this.acquisition = isCollectionPath(host.initialPath) || isPersonalAreaPath(host.initialPath)
      ? { utm: {} } : parseAcquisition(host.initialSearch);
    this.acquisition = noteLandingPath(this.acquisition, analyticsPath(host.initialPath));
  }

  start(): void {
    this.consent = this.readConsent();
    this.restoreAttribution();
    this.persistAttribution();
    this.applyProviderConsent();
    void this.syncProviders();
  }

  uiState(): AnalyticsUiState {
    const config = this.policyConfig();
    return {
      banner: this.visibleBanner(config),
      preferencesOpen: this.preferencesOpen,
      bannerForced: this.returnToBanner,
      showSettings: this.host.showNotice && showConsentSettings(config) && !this.needsConsentDecision(),
      analyticsGranted: providerActive(true, config.analytics, this.consent.analytics),
      marketingGranted: providerActive(true, config.marketing, this.consent.marketing),
      analyticsChoiceRequired: config.analytics === 'consent-required',
      marketingChoiceRequired: config.marketing === 'consent-required',
    };
  }

  acknowledge(): void {
    this.consent = acknowledgeNotice(this.consent);
    this.preferencesOpen = false;
    this.returnToBanner = false;
    this.writeConsent();
  }

  acceptAll(): void {
    this.consent = grantAll(this.consent);
    this.preferencesOpen = false;
    this.returnToBanner = false;
    this.afterConsentChange();
  }

  rejectAll(): void {
    this.consent = denyAll(this.consent);
    this.preferencesOpen = false;
    this.returnToBanner = false;
    this.afterConsentChange();
  }

  showMainNotice(): void {
    this.preferencesOpen = false;
    this.returnToBanner = true;
  }

  openPreferences(): void {
    this.preferencesOpen = true;
  }

  closePreferences(): void {
    this.preferencesOpen = false;
    this.returnToBanner = true;
  }

  savePreferences(analytics: boolean, marketing: boolean): void {
    this.consent = savePreferences(this.consent, this.policyConfig(), analytics, marketing);
    this.preferencesOpen = false;
    this.returnToBanner = false;
    this.afterConsentChange();
  }

  withdraw(): void {
    this.rejectAll();
    this.preferencesOpen = true;
  }

  capturePage(section?: string): PageSnapshot {
    return this.pageFromPath(this.host.path(), section);
  }

  noteNavigation(navigation: { id: number; path: string }): void {
    if (this.lastNavigationId === navigation.id) return;
    this.lastNavigationId = navigation.id;
    const path = analyticsPath(navigation.path);
    this.lastPagePath = path;
    this.acquisition = noteLandingPath(this.acquisition, path);
    this.persistAttribution();
    // Route changes can suspend tracking without changing the visitor's choices.
    this.applyProviderConsent();
    this.discardWithdrawnQueues();
    this.syncProviders();
    this.emitPageView(path);
  }

  track(
    name: AnalyticsEventName,
    params: Record<string, AnalyticsParamValue | null | undefined> = {},
    options: { page?: PageSnapshot; eventId?: string; section?: string } = {},
  ): void {
    if (!this.host.enabled) return;
    const spec = ANALYTICS_CATALOG[name];
    if (!spec) return;
    const captured = options.page ?? this.capturePage(options.section);
    const page = this.pageFromPath(captured.page_path, captured.page_section);
    page.locale = captured.locale;
    if (isCollectionPath(page.page_path) || (!this.analyticsAllowed() && !this.marketingAllowed())) return;
    const eventId = options.eventId?.trim();
    if (eventId) {
      const dedupeKey = `${name}:${eventId}`;
      if (this.sentIds.has(dedupeKey)) return;
      this.sentIds.add(dedupeKey);
    }
    const clean = sanitizeParams({
      ...params,
      page_path: page.page_path,
      page_location: page.page_location,
      page_title: page.page_name,
      page_name: page.page_name,
      page_section: options.section ?? params['page_section'] ?? page.page_section,
      locale: page.locale,
      ...(eventId ? { event_id: eventId } : {}),
    });

    const occurredAt = Date.now();
    if (spec.ga4 && this.analyticsAllowed() && this.gaState !== 'blocked') {
      if (!this.pageViewAlreadyQueued('ga4', name)) {
        const gaParams = name === 'page_view' ? this.gaPageViewParams(page, clean) : clean;
        this.dispatched.push({ name, destination: 'ga4', params: gaParams, eventId });
        this.enqueueGa({
          name,
          params: gaParams,
          eventId,
          occurredAt,
          campaignPageView: name === 'page_view' && gaParams['page_location'] !== clean['page_location'],
        });
        if (name === 'page_view') this.gaPageViewNav = this.lastNavigationId;
      }
    }
    if (spec.meta && !isPersonalAreaPath(page.page_path) && this.marketingAllowed() && this.metaState !== 'blocked') {
      if (!this.pageViewAlreadyQueued('meta', name) && metaEventAllowed(name, clean)) {
        const metaParams = metaParameters(name, clean);
        this.dispatched.push({ name, destination: 'meta', params: metaParams, eventId });
        this.enqueueMeta({
          name: spec.meta.name,
          kind: spec.meta.kind,
          params: metaParams,
          eventId,
          occurredAt,
        });
        if (name === 'page_view') this.metaPageViewNav = this.lastNavigationId;
      }
    }
  }

  leadRecord(pagePath: string, locale: 'he' | 'en'): LeadAttribution | undefined {
    return leadAttribution({
      pagePath,
      locale,
      acquisition: this.acquisition,
      analyticsAllowed: this.analyticsAllowed(),
      marketingAllowed: this.marketingAllowed(),
    });
  }

  private visibleBanner(config: { analytics: ActivationPolicy; marketing: ActivationPolicy }): BannerMode {
    if (this.preferencesOpen || isCollectionPath(this.currentPath())) return 'hidden';
    if (this.returnToBanner) return this.mainBanner();
    return bannerMode(this.host.showNotice, config, this.consent);
  }

  private mainBanner(): BannerMode {
    const config = this.policyConfig();
    if (!this.host.showNotice) return 'hidden';
    if (config.analytics === 'consent-required' || config.marketing === 'consent-required') return 'consent';
    if (config.analytics === 'notice-only' || config.marketing === 'notice-only') return 'notice';
    return 'hidden';
  }

  private needsConsentDecision(): boolean {
    const config = this.policyConfig();
    return (
      (config.analytics === 'consent-required' && this.consent.analytics === 'unset') ||
      (config.marketing === 'consent-required' && this.consent.marketing === 'unset')
    );
  }

  private policyConfig() {
    return { analytics: this.host.analyticsPolicy, marketing: this.host.marketingPolicy };
  }

  private currentPath(): string {
    return this.lastPagePath ?? this.host.initialPath;
  }

  private analyticsConsented(): boolean {
    return providerActive(this.host.enabled, this.host.analyticsPolicy, this.consent.analytics);
  }

  private marketingConsented(): boolean {
    return providerActive(this.host.enabled, this.host.marketingPolicy, this.consent.marketing);
  }

  private analyticsAllowed(): boolean {
    return this.analyticsConsented() && !isCollectionPath(this.currentPath());
  }

  private marketingAllowed(): boolean {
    const path = this.currentPath();
    return this.marketingConsented() && !isCollectionPath(path) && !isPersonalAreaPath(path);
  }

  private afterConsentChange(): void {
    this.writeConsent();
    this.persistAttribution();
    this.applyProviderConsent();
    this.discardWithdrawnQueues();
    this.syncProviders();
    this.flushCurrentPageView();
  }

  private applyProviderConsent(): void {
    const analytics = this.analyticsAllowed();
    const marketing = this.marketingAllowed();
    try {
      this.host.transport.updateConsent({ analytics, marketing });
      this.host.transport.setAnalyticsDisabled(this.host.ga4MeasurementId, !analytics);
      if (!marketing) this.host.transport.revokeMarketing();
      else if (this.metaState === 'ready') this.host.transport.grantMarketing();
      this.host.transport.clearTrackingCookies({ analytics: !this.analyticsConsented(), marketing: !this.marketingConsented() });
    } catch {
      // Consent updates must not break the page if a provider script failed.
    }
  }

  private syncProviders(): void {
    const consent = { analytics: this.analyticsAllowed(), marketing: this.marketingAllowed() };
    this.host.transport.updateConsent(consent);
    if (consent.analytics && this.gaState === 'idle') {
      this.gaState = 'loading';
      try {
        void this.host.transport
          .ensureGa(this.host.ga4MeasurementId, consent)
          .then((status) => this.finishGa(status))
          .catch(() => this.finishGa('blocked'));
      } catch {
        this.finishGa('blocked');
      }
    } else if (consent.analytics && this.gaState === 'ready') {
      this.flushGa();
    }
    if (consent.marketing && this.metaState === 'idle') {
      this.metaState = 'loading';
      try {
        void this.host.transport
          .ensureMeta(this.host.metaPixelId)
          .then((status) => this.finishMeta(status))
          .catch(() => this.finishMeta('blocked'));
      } catch {
        this.finishMeta('blocked');
      }
    } else if (consent.marketing && this.metaState === 'ready') {
      this.host.transport.grantMarketing();
      this.flushMeta();
    }
  }

  private finishGa(status: 'ready' | 'blocked'): void {
    this.gaState = status;
    if (status === 'ready' && this.analyticsAllowed()) {
      this.flushGa();
      return;
    }
    this.discardGaQueue();
  }

  private finishMeta(status: 'ready' | 'blocked'): void {
    this.metaState = status;
    if (status === 'ready' && this.marketingAllowed()) {
      this.host.transport.grantMarketing();
      this.flushMeta();
      return;
    }
    this.metaQueue.length = 0;
  }

  private emitPageView(path: string): void {
    const page = this.pageFromPath(path, pageNameFromPath(path));
    this.track('page_view', {}, { page });
  }

  private flushCurrentPageView(): void {
    if (!this.lastPagePath) return;
    if (!this.analyticsAllowed() && !this.marketingAllowed()) return;
    this.emitPageView(this.lastPagePath);
  }

  private gaPageViewParams(
    page: PageSnapshot,
    clean: Record<string, AnalyticsParamValue>,
  ): Record<string, AnalyticsParamValue> {
    if (this.campaignReserved || this.campaignDelivered) return clean;
    const withCampaign = this.withCampaignLocation(page, true);
    if (withCampaign.page_location === page.page_location) return clean;
    this.campaignReserved = true;
    return sanitizeParams({ ...clean, page_location: withCampaign.page_location });
  }

  private enqueueGa(event: QueuedGaEvent): void {
    if (this.gaState === 'ready') {
      this.deliverGa(event);
      return;
    }
    this.gaQueue.push(event);
  }

  private enqueueMeta(event: QueuedMetaEvent): void {
    if (this.metaState === 'ready') {
      this.deliverMeta(event);
      return;
    }
    this.metaQueue.push(event);
  }

  private flushGa(): void {
    if (this.gaState !== 'ready' || !this.analyticsAllowed()) return;
    const queued = this.gaQueue.splice(0, this.gaQueue.length).sort((left, right) => left.occurredAt - right.occurredAt);
    for (const event of queued) this.deliverGa(event);
  }

  private flushMeta(): void {
    if (this.metaState !== 'ready' || !this.marketingAllowed()) return;
    const queued = this.metaQueue
      .splice(0, this.metaQueue.length)
      .sort((left, right) => left.occurredAt - right.occurredAt);
    for (const event of queued) this.deliverMeta(event);
  }

  private deliverGa(event: QueuedGaEvent): void {
    try {
      this.host.transport.gaEvent(event.name, event.params, { eventId: event.eventId });
    } catch {
      return;
    }
    if (event.campaignPageView) {
      this.campaignDelivered = true;
      this.campaignReserved = true;
    }
  }

  private deliverMeta(event: QueuedMetaEvent): void {
    try {
      this.host.transport.metaEvent(event.name, event.kind, event.params, event.eventId);
    } catch {
      // A provider failure must not interrupt the page or the other provider.
    }
  }

  private pageViewAlreadyQueued(destination: 'ga4' | 'meta', name: AnalyticsEventName): boolean {
    if (name !== 'page_view' || this.lastNavigationId === null) return false;
    return destination === 'ga4'
      ? this.gaPageViewNav === this.lastNavigationId
      : this.metaPageViewNav === this.lastNavigationId;
  }

  private discardWithdrawnQueues(): void {
    if (!this.analyticsAllowed()) {
      this.discardGaQueue();
      this.gaPageViewNav = null;
    }
    if (!this.marketingAllowed()) {
      this.metaQueue.length = 0;
      this.metaPageViewNav = null;
    }
  }

  private discardGaQueue(): void {
    const reservedUndelivered = this.gaQueue.some((event) => event.campaignPageView) && !this.campaignDelivered;
    this.gaQueue.length = 0;
    if (reservedUndelivered) this.campaignReserved = false;
  }

  private pageFromPath(path: string, section?: string): PageSnapshot {
    path = analyticsPath(path);
    const page_name = pageNameFromPath(path);
    return {
      page_path: path,
      page_location: `${this.host.origin()}${path}`,
      page_name,
      page_section: section ?? page_name,
      locale: this.host.locale(),
    };
  }

  private withCampaignLocation(page: PageSnapshot, include: boolean): PageSnapshot {
    if (!include || !this.analyticsAllowed() || isPersonalAreaPath(page.page_path)) return page;
    const query = campaignSearch(this.acquisition, this.marketingAllowed());
    if (!query) return page;
    return { ...page, page_location: `${page.page_location}?${query}` };
  }

  private readConsent(): ConsentChoices {
    const raw = this.host.local?.get(CONSENT_KEY);
    if (!raw) return initialConsent();
    try {
      const parsed = JSON.parse(raw) as Partial<ConsentChoices>;
      return {
        analytics: choice(parsed.analytics),
        marketing: choice(parsed.marketing),
        noticeAcknowledged: parsed.noticeAcknowledged === true,
      };
    } catch {
      return initialConsent();
    }
  }

  private writeConsent(): void {
    this.host.local?.set(CONSENT_KEY, JSON.stringify(this.consent));
  }

  private restoreAttribution(): void {
    if (!this.analyticsConsented() && !this.marketingConsented()) return;
    const raw = this.host.session?.get(ATTRIBUTION_KEY);
    if (!raw) return;
    try {
      const stored = JSON.parse(raw) as Acquisition;
      const allowed: Acquisition = {
        utm: this.analyticsConsented() ? (stored.utm ?? {}) : {},
        landingPath: this.analyticsConsented() && stored.landingPath && /^\/(clips|weddings)(\/(privacy|terms))?$/.test(stored.landingPath) ? stored.landingPath : undefined,
        gclid: this.marketingConsented() ? stored.gclid : undefined,
        fbclid: this.marketingConsented() ? stored.fbclid : undefined,
        wbraid: this.marketingConsented() ? stored.wbraid : undefined,
        gbraid: this.marketingConsented() ? stored.gbraid : undefined,
      };
      this.acquisition = mergeFirstTouch(allowed, this.acquisition);
    } catch {
      this.host.session?.remove(ATTRIBUTION_KEY);
    }
  }

  private persistAttribution(): void {
    if (!this.host.session || isCollectionPath(this.currentPath())) return;
    if (!this.analyticsConsented() && !this.marketingConsented()) {
      this.host.session.remove(ATTRIBUTION_KEY);
      return;
    }
    const stored: Acquisition = {
      utm: this.analyticsConsented() ? this.acquisition.utm : {},
      landingPath: this.analyticsConsented() ? this.acquisition.landingPath : undefined,
      ...(this.marketingConsented()
        ? {
            gclid: this.acquisition.gclid,
            fbclid: this.acquisition.fbclid,
            wbraid: this.acquisition.wbraid,
            gbraid: this.acquisition.gbraid,
          }
        : {}),
    };
    this.host.session.set(ATTRIBUTION_KEY, JSON.stringify(stored));
  }
}

function choice(value: unknown): ConsentChoices['analytics'] {
  return value === 'granted' || value === 'denied' ? value : 'unset';
}

function metaParameters(
  name: AnalyticsEventName,
  params: Record<string, AnalyticsParamValue>,
): Record<string, AnalyticsParamValue> {
  if (name === 'generate_lead') {
    return sanitizeParams({
      value: params['value'],
      currency: 'ILS',
      content_ids: params['product_id'],
      content_type: 'product',
      page_path: params['page_path'],
      locale: params['locale'],
    });
  }
  if (name === 'contact_request') {
    return sanitizeParams({ page_path: params['page_path'], locale: params['locale'] });
  }
  if (name === 'select_product') {
    return sanitizeParams({
      content_ids: params['product_id'],
      value: params['list_price_ils'],
      currency: 'ILS',
      page_path: params['page_path'],
    });
  }
  if (name === 'whatsapp_click') {
    return sanitizeParams({
      placement: params['placement'],
      page_path: params['page_path'],
      locale: params['locale'],
    });
  }
  if (name === 'page_view') {
    return sanitizeParams({ page_path: params['page_path'], locale: params['locale'] });
  }
  if (name === 'video_open') {
    return sanitizeParams({
      content_id: params['content_id'],
      page_path: params['page_path'],
      locale: params['locale'],
    });
  }
  if (name === 'configurator_entry') {
    return sanitizeParams({
      page_path: params['page_path'],
      locale: params['locale'],
    });
  }
  return params;
}

function metaEventAllowed(
  name: AnalyticsEventName,
  params: Record<string, AnalyticsParamValue>,
): boolean {
  // Restored drafts still emit the GA4 entry. Meta should count only a visitor action.
  if (name === 'configurator_entry' && params['resumed'] === true) return false;
  return true;
}

export function mapStorage(storage: Storage | null | undefined): MemoryStorage | null {
  if (!storage) return null;
  return {
    get: (key) => {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        storage.setItem(key, value);
      } catch {
        // Private mode and blocked storage must not break the page.
      }
    },
    remove: (key) => {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore.
      }
    },
  };
}
