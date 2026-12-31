import { describe, expect, it } from 'vitest';
import { AnalyticsController, type AnalyticsHost, type AnalyticsTransport, type MemoryStorage } from './analytics-controller';
import { ANALYTICS_CATALOG, FORBIDDEN_EVENT_NAMES } from './analytics-catalog';
import { isPersonalValue, pageNameFromPath, sanitizeParams } from './analytics-sanitize';
import { isInternalCampaign, leadAttribution, mergeFirstTouch, parseAcquisition } from './attribution';
import { acknowledgeNotice, bannerMode, initialConsent, providerActive } from './consent-policy';
import { buildYouTubeEmbedUrl } from '../../shared/utils/youtube-embed.util';
import { clearFirstPartyTrackingCookies } from './tracking-cookies';
import { BrowserAnalyticsTransport } from './browser-analytics-transport';
import { isConfiguratorStepVisible, screenFieldId } from '../../features/configurator/state/configurator-flow';
import { initialPlaybackState, notePlayback } from './playback-progress';
import { environment as development } from '../../../environments/environment.development';

function storage(): MemoryStorage {
  const data = new Map<string, string>();
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => data.set(key, value),
    remove: (key) => data.delete(key),
  };
}

function transport(log?: string[]): AnalyticsTransport {
  return {
    ensureGa: async () => 'ready',
    ensureMeta: async () => 'ready',
    updateConsent: () => undefined,
    gaEvent: () => undefined,
    metaEvent: () => undefined,
    revokeMarketing: () => log?.push('revoke'),
    grantMarketing: () => log?.push('grant'),
    setAnalyticsDisabled: (_id, disabled) => log?.push(disabled ? 'ga-off' : 'ga-on'),
    clearTrackingCookies: (consent) =>
      log?.push(`clear:${consent.analytics ? 'ga' : ''}${consent.marketing ? 'meta' : ''}`),
  };
}

function host(overrides: Partial<AnalyticsHost> = {}): AnalyticsHost {
  return {
    enabled: true,
    showNotice: true,
    ga4MeasurementId: 'G-TEST',
    metaPixelId: '1',
    analyticsPolicy: 'consent-required',
    marketingPolicy: 'consent-required',
    path: () => '/clips',
    locale: () => 'he',
    origin: () => 'https://yerushalmi.ai',
    initialPath: '/clips',
    initialSearch: '',
    transport: transport(),
    local: storage(),
    session: storage(),
    ...overrides,
  };
}

describe('analytics controller', () => {
  it('does not send production hits when tracking is disabled', () => {
    expect(development.analytics.enabled).toBe(false);
    const controller = new AnalyticsController(host({ enabled: false }));
    controller.start();
    controller.acceptAll();
    controller.noteNavigation({ id: 1, path: '/weddings' });
    controller.track('generate_lead', { value: 190, currency: 'ILS', product_id: 'song_only' }, { eventId: '48123456' });
    expect(controller.dispatched).toEqual([]);
  });

  it('waits for consent, then sends one page view for the resolved route', () => {
    const controller = new AnalyticsController(host());
    controller.start();
    controller.noteNavigation({ id: 1, path: '/weddings' });
    controller.noteNavigation({ id: 1, path: '/weddings' });
    expect(controller.dispatched).toEqual([]);
    controller.acceptAll();
    const views = controller.dispatched.filter((event) => event.name === 'page_view');
    expect(views.map((event) => event.params['page_path'])).toEqual(['/weddings', '/weddings']);
    expect(new Set(views.map((event) => event.destination))).toEqual(new Set(['ga4', 'meta']));
  });

  it('keeps the page where an action started after the route changes', () => {
    let path = '/clips';
    const controller = new AnalyticsController(host({ path: () => path, analyticsPolicy: 'notice-only', marketingPolicy: 'notice-only' }));
    controller.start();
    const page = controller.capturePage('configurator');
    path = '/weddings';
    controller.track('generate_lead', { value: 1390, currency: 'ILS', product_id: 'video_new_song', coupon_applied: false }, { page: page ?? undefined, eventId: 'lead-1' });
    controller.track('generate_lead', { value: 1, currency: 'ILS' }, { eventId: 'lead-1' });
    const leads = controller.dispatched.filter((event) => event.name === 'generate_lead' && event.destination === 'ga4');
    expect(leads).toHaveLength(1);
    expect(leads[0]?.params['page_path']).toBe('/clips');
    expect(leads[0]?.params['value']).toBe(1390);
    expect(leads[0]?.params['currency']).toBe('ILS');
  });

  it('does not treat notice acknowledgement as consent', () => {
    const choices = acknowledgeNotice(initialConsent());
    expect(providerActive(true, 'consent-required', choices.analytics)).toBe(false);
    expect(bannerMode(true, { analytics: 'notice-only', marketing: 'notice-only' }, initialConsent())).toBe('notice');
    expect(bannerMode(true, { analytics: 'consent-required', marketing: 'consent-required' }, initialConsent())).toBe('consent');
  });

  it('opens the main cookie banner from cookie settings without changing a saved choice', () => {
    const local = storage();
    const controller = new AnalyticsController(host({ local }));
    controller.start();
    controller.acceptAll();
    const stored = local.get('yerushalmi.consent.v1');
    controller.openPreferences();
    controller.showMainNotice();
    expect(controller.uiState().preferencesOpen).toBe(false);
    expect(controller.uiState().banner).toBe('consent');
    expect(controller.uiState().bannerForced).toBe(true);
    expect(local.get('yerushalmi.consent.v1')).toBe(stored);
    expect(controller.uiState().analyticsGranted).toBe(true);
    expect(controller.uiState().marketingGranted).toBe(true);
  });

  it('returns to the main cookie banner from preferences without changing a saved choice', () => {
    const local = storage();
    const controller = new AnalyticsController(host({ local }));
    controller.start();
    controller.acceptAll();
    expect(controller.uiState().banner).toBe('hidden');
    const stored = local.get('yerushalmi.consent.v1');
    controller.openPreferences();
    controller.closePreferences();
    expect(controller.uiState().preferencesOpen).toBe(false);
    expect(controller.uiState().banner).toBe('consent');
    expect(local.get('yerushalmi.consent.v1')).toBe(stored);
    expect(controller.uiState().analyticsGranted).toBe(true);
    expect(controller.uiState().marketingGranted).toBe(true);
    controller.savePreferences(false, false);
    expect(controller.uiState().banner).toBe('hidden');
    expect(controller.uiState().analyticsGranted).toBe(false);
  });

  it('stops events after rejection and withdrawal', () => {
    const controller = new AnalyticsController(host());
    controller.start();
    controller.acceptAll();
    controller.track('hero_cta', { cta: 'configurator' });
    expect(controller.dispatched.some((event) => event.name === 'hero_cta')).toBe(true);
    controller.withdraw();
    controller.track('hero_cta', { cta: 'examples' });
    expect(controller.dispatched.filter((event) => event.name === 'hero_cta')).toHaveLength(1);
  });

  it('grants Meta again after withdrawal and keeps analytics and marketing independent', async () => {
    const log: string[] = [];
    const controller = new AnalyticsController(host({ transport: transport(log) }));
    controller.start();
    controller.acceptAll();
    await Promise.resolve();
    await Promise.resolve();
    controller.savePreferences(true, false);
    expect(controller.uiState().analyticsGranted).toBe(true);
    expect(controller.uiState().marketingGranted).toBe(false);
    expect(log).toContain('revoke');
    expect(log).toContain('clear:meta');
    controller.track('page_view');
    expect(controller.dispatched.some((event) => event.destination === 'ga4' && event.name === 'page_view')).toBe(true);
    const metaViewsAfterPartialWithdraw = controller.dispatched.filter(
      (event) => event.destination === 'meta' && event.name === 'page_view',
    ).length;
    controller.savePreferences(true, true);
    const grantsAfterReapproval = log.filter((entry) => entry === 'grant').length;
    expect(grantsAfterReapproval).toBeGreaterThan(0);
    controller.track('page_view');
    expect(
      controller.dispatched.filter((event) => event.destination === 'meta' && event.name === 'page_view').length,
    ).toBeGreaterThan(metaViewsAfterPartialWithdraw);
    controller.savePreferences(false, false);
    const pageViewsBeforeNav = controller.dispatched.filter((event) => event.name === 'page_view').length;
    controller.noteNavigation({ id: 2, path: '/weddings' });
    expect(controller.dispatched.filter((event) => event.name === 'page_view')).toHaveLength(pageViewsBeforeNav);
    expect(log).toContain('ga-off');
    expect(log).toContain('clear:gameta');
  });

  it('strips personal fields and blocks checkout events', () => {
    expect(isPersonalValue('person@example.com')).toBe(true);
    const clean = sanitizeParams({ email: 'person@example.com', product_id: 'song_only', value: 190 });
    expect(clean).toEqual({ product_id: 'song_only', value: 190 });
    expect(FORBIDDEN_EVENT_NAMES.every((name) => !(name in ANALYTICS_CATALOG))).toBe(true);
    expect(ANALYTICS_CATALOG.generate_lead.meta?.name).toBe('Lead');
    expect(ANALYTICS_CATALOG.contact_request.meta?.name).toBe('Contact');
    expect(ANALYTICS_CATALOG.configurator_step_view.meta).toBeNull();
    expect(ANALYTICS_CATALOG.whatsapp_click.conversion).toBe('no');
    expect(ANALYTICS_CATALOG.video_open.meta).toEqual({ name: 'VideoOpen', kind: 'custom' });
    expect(ANALYTICS_CATALOG.configurator_entry.meta).toEqual({ name: 'ConfiguratorEntry', kind: 'custom' });
    expect(ANALYTICS_CATALOG.video_open.conversion).toBe('no');
    expect(ANALYTICS_CATALOG.configurator_entry.conversion).toBe('no');
  });

  it('does not allow unrecognized parameters or caller-supplied URLs to leak private data', () => {
    const controller = new AnalyticsController(host({ analyticsPolicy: 'notice-only', marketingPolicy: 'notice-only' }));
    controller.start();
    controller.track('video_open', { content_id: 'babylicious', private_field: 'Private Name', page_location: 'https://example.org/private', page_path: '/private', placement: 'sent to person@example.com' });
    expect(controller.dispatched[0]?.params).toMatchObject({ page_path: '/clips', page_location: 'https://yerushalmi.ai/clips', content_id: 'babylicious' });
    expect(JSON.stringify(controller.dispatched)).not.toMatch(/Private Name|example.org|person@example.com/);
  });

  it('suspends Meta in personal areas and both providers on collection routes, then resumes public tracking', async () => {
    let path = '/clips';
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(host({ path: () => path, transport: deferredTransport({ delivered }) }));
    controller.start();
    controller.acceptAll();
    controller.noteNavigation({ id: 1, path });
    await settle();
    path = '/weddings/projects/private-reference?token=secret';
    controller.noteNavigation({ id: 2, path });
    controller.track('project_opened', { experience: 'weddings', product_id: 'song_only' });
    expect(delivered.filter(e => e.destination === 'meta')).toHaveLength(1);
    expect(delivered.find(e => e.name === 'project_opened')?.params['page_location']).toBe('https://yerushalmi.ai/weddings/projects');
    path = '/collect#private-collection-token';
    controller.noteNavigation({ id: 3, path });
    const before = delivered.length;
    controller.track('photo_collection_completed');
    expect(delivered).toHaveLength(before);
    expect(controller.uiState().banner).toBe('hidden');
    path = '/weddings';
    controller.noteNavigation({ id: 4, path });
    expect(delivered.filter(e => e.destination === 'meta' && e.name === 'PageView')).toHaveLength(2);
    expect(JSON.stringify(delivered)).not.toMatch(/private-reference|token=secret|private-collection-token/);
  });

  it('does not load either provider on a direct collection visit, even with stored consent', async () => {
    const local = storage();
    const granted = new AnalyticsController(host({ local }));
    granted.start();
    granted.acceptAll();
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(host({ local, initialPath: '/collect', path: () => '/collect', transport: deferredTransport({ delivered }) }));
    controller.start();
    controller.noteNavigation({ id: 1, path: '/collect#secret' });
    await settle();
    expect(controller.dispatched).toEqual([]);
    expect(delivered).toEqual([]);
  });

  it('includes UTMs but not gclid when only analytics consent is granted', () => {
    const controller = new AnalyticsController(host({ initialSearch: '?utm_source=instagram&gclid=abcDEF123456' }));
    controller.start();
    controller.noteNavigation({ id: 1, path: '/clips' });
    controller.savePreferences(true, false);
    const page = controller.dispatched.find(e => e.name === 'page_view');
    expect(page?.params['page_location']).toContain('utm_source=instagram');
    expect(page?.params['page_location']).not.toContain('gclid');
  });

  it('attributes the same film to the route, not the content id', () => {
    expect(pageNameFromPath('/clips')).toBe('clips');
    expect(pageNameFromPath('/weddings')).toBe('weddings');
    expect(pageNameFromPath('/clips/privacy')).toBe('clips_privacy');
    expect(pageNameFromPath('/weddings/privacy')).toBe('weddings_privacy');
    expect(pageNameFromPath('/clips/projects')).toBe('clips_projects');
    expect(pageNameFromPath('/weddings/projects')).toBe('weddings_projects');
    const clips = new AnalyticsController(host({ path: () => '/clips', analyticsPolicy: 'notice-only', marketingPolicy: 'consent-required' }));
    const weddings = new AnalyticsController(host({ path: () => '/weddings', analyticsPolicy: 'notice-only', marketingPolicy: 'consent-required' }));
    clips.start();
    weddings.start();
    clips.track('video_open', { content_id: 'babylicious', section: 'gallery' });
    weddings.track('video_open', { content_id: 'babylicious', section: 'weddings_demo' });
    expect(clips.dispatched[0]?.params['page_path']).toBe('/clips');
    expect(weddings.dispatched[0]?.params['page_path']).toBe('/weddings');
  });

  it('maps intentional video opens and configurator entries to Meta without treating them as leads', () => {
    let path = '/clips';
    const controller = new AnalyticsController(
      host({ path: () => path, analyticsPolicy: 'notice-only', marketingPolicy: 'notice-only' }),
    );
    controller.start();
    controller.track('video_open', {
      content_id: 'babylicious',
      youtube_id: '7pcjSw9pBPc',
      section: 'gallery',
    });
    controller.track('configurator_entry', {
      source: 'pricing_card',
      resumed: false,
      experience: 'clips',
      product_id: 'song_only',
    });
    path = '/weddings';
    controller.track('video_open', { content_id: 'babylicious', section: 'weddings_demo' });
    controller.track('configurator_entry', {
      source: 'configurator_card',
      resumed: false,
      experience: 'weddings',
      product_id: 'video_new_song',
    });
    controller.track('configurator_entry', {
      source: 'resumed_draft',
      resumed: true,
      experience: 'weddings',
      product_id: 'song_only',
    });

    const metaVideos = controller.dispatched.filter(
      (event) => event.destination === 'meta' && event.name === 'video_open',
    );
    const metaEntries = controller.dispatched.filter(
      (event) => event.destination === 'meta' && event.name === 'configurator_entry',
    );
    expect(metaVideos.map((event) => event.params)).toEqual([
      { content_id: 'babylicious', page_path: '/clips', locale: 'he' },
      { content_id: 'babylicious', page_path: '/weddings', locale: 'he' },
    ]);
    expect(metaEntries.map((event) => event.params['page_path'])).toEqual(['/clips', '/weddings']);
    expect(controller.dispatched.filter((event) => event.destination === 'ga4' && event.name === 'video_open')).toHaveLength(2);
    expect(
      controller.dispatched.filter((event) => event.destination === 'ga4' && event.name === 'configurator_entry'),
    ).toHaveLength(3);
    expect(controller.dispatched.some((event) => event.name === 'generate_lead')).toBe(false);
    expect(ANALYTICS_CATALOG.video_open.meta?.name).toBe('VideoOpen');
    expect(ANALYTICS_CATALOG.configurator_entry.meta?.name).toBe('ConfiguratorEntry');
  });

  it('does not send Meta video or configurator events without marketing consent, including after withdrawal', () => {
    const controller = new AnalyticsController(host());
    controller.start();
    controller.savePreferences(true, false);
    controller.track('video_open', { content_id: 'babylicious', section: 'gallery' });
    controller.track('configurator_entry', { source: 'pricing_card', resumed: false, product_id: 'song_only' });
    expect(controller.dispatched.filter((event) => event.destination === 'meta')).toEqual([]);
    expect(controller.dispatched.filter((event) => event.destination === 'ga4' && event.name === 'video_open')).toHaveLength(1);

    controller.savePreferences(true, true);
    controller.track('video_open', { content_id: 'babylicious', section: 'gallery' });
    expect(
      controller.dispatched.filter((event) => event.destination === 'meta' && event.name === 'video_open'),
    ).toHaveLength(1);
    controller.withdraw();
    controller.track('video_open', { content_id: 'almog', section: 'gallery' });
    controller.track('configurator_entry', { source: 'step_continue', resumed: false });
    expect(
      controller.dispatched.filter((event) => event.destination === 'meta' && event.name === 'video_open'),
    ).toHaveLength(1);
    expect(
      controller.dispatched.filter((event) => event.destination === 'meta' && event.name === 'configurator_entry'),
    ).toHaveLength(0);
  });
});

interface DeliveredEvent {
  destination: 'ga4' | 'meta';
  name: string;
  params: Record<string, string | number | boolean>;
}

function deferredTransport(options: {
  ga?: Promise<'ready' | 'blocked'>;
  meta?: Promise<'ready' | 'blocked'>;
  delivered: DeliveredEvent[];
  log?: string[];
}): AnalyticsTransport {
  return {
    ensureGa: async () => options.ga ?? 'ready',
    ensureMeta: async () => options.meta ?? 'ready',
    updateConsent: () => undefined,
    gaEvent: (name, params) => options.delivered.push({ destination: 'ga4', name, params }),
    metaEvent: (name, _kind, params) => options.delivered.push({ destination: 'meta', name, params }),
    revokeMarketing: () => options.log?.push('revoke'),
    grantMarketing: () => options.log?.push('grant'),
    setAnalyticsDisabled: (_id, disabled) => options.log?.push(disabled ? 'ga-off' : 'ga-on'),
    clearTrackingCookies: () => undefined,
  };
}

function deferredStatus(): {
  promise: Promise<'ready' | 'blocked'>;
  resolve: (status: 'ready' | 'blocked') => void;
} {
  let resolve!: (status: 'ready' | 'blocked') => void;
  const promise = new Promise<'ready' | 'blocked'>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('analytics delivery', () => {
  it('delivers the initial page view after delayed script loading', async () => {
    const ga = deferredStatus();
    const meta = deferredStatus();
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        path: () => '/weddings',
        initialPath: '/weddings',
        transport: deferredTransport({ ga: ga.promise, meta: meta.promise, delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/weddings' });
    controller.acceptAll();
    controller.track('hero_cta', { cta: 'configurator' });
    expect(delivered).toEqual([]);
    ga.resolve('ready');
    await settle();
    expect(delivered.map((event) => `${event.destination}:${event.name}`)).toEqual(['ga4:page_view', 'ga4:hero_cta']);
    meta.resolve('ready');
    await settle();
    expect(delivered.map((event) => `${event.destination}:${event.name}`)).toEqual([
      'ga4:page_view',
      'ga4:hero_cta',
      'meta:PageView',
    ]);
    expect(delivered.filter((event) => event.name === 'page_view' || event.name === 'PageView')).toHaveLength(2);
  });

  it('delivers the landing page view for a returning visitor while scripts load', async () => {
    const local = storage();
    local.set(
      'yerushalmi.consent.v1',
      JSON.stringify({ analytics: 'granted', marketing: 'granted', noticeAcknowledged: true }),
    );
    const ga = deferredStatus();
    const meta = deferredStatus();
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        local,
        path: () => '/weddings',
        initialPath: '/weddings',
        transport: deferredTransport({ ga: ga.promise, meta: meta.promise, delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/weddings' });
    expect(delivered).toEqual([]);
    ga.resolve('ready');
    meta.resolve('ready');
    await settle();
    expect(delivered.filter((event) => event.destination === 'ga4' && event.name === 'page_view')).toHaveLength(1);
    expect(delivered.filter((event) => event.destination === 'meta' && event.name === 'PageView')).toHaveLength(1);
    expect(delivered[0]?.params['page_path']).toBe('/weddings');
  });

  it('does not replay actions from before consent, and tracks the current page once when consent is granted', async () => {
    const ga = deferredStatus();
    const meta = deferredStatus();
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        path: () => '/clips',
        transport: deferredTransport({ ga: ga.promise, meta: meta.promise, delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/clips' });
    controller.track('hero_cta', { cta: 'examples' });
    controller.acceptAll();
    ga.resolve('ready');
    meta.resolve('ready');
    await settle();
    expect(delivered.some((event) => event.name === 'hero_cta')).toBe(false);
    expect(delivered.filter((event) => event.destination === 'ga4' && event.name === 'page_view')).toHaveLength(1);
    expect(delivered.filter((event) => event.destination === 'meta' && event.name === 'PageView')).toHaveLength(1);
  });

  it('sends one page view per SPA navigation and ignores a repeated navigation id', async () => {
    const delivered: DeliveredEvent[] = [];
    let path = '/clips';
    const controller = new AnalyticsController(
      host({
        path: () => path,
        transport: deferredTransport({ delivered }),
      }),
    );
    controller.start();
    controller.acceptAll();
    await settle();
    controller.noteNavigation({ id: 1, path: '/clips' });
    controller.noteNavigation({ id: 1, path: '/clips' });
    path = '/weddings';
    controller.noteNavigation({ id: 2, path: '/weddings' });
    path = '/weddings/privacy';
    controller.noteNavigation({ id: 3, path: '/weddings/privacy' });
    const gaViews = delivered.filter((event) => event.destination === 'ga4' && event.name === 'page_view');
    const metaViews = delivered.filter((event) => event.destination === 'meta' && event.name === 'PageView');
    expect(gaViews.map((event) => event.params['page_path'])).toEqual(['/clips', '/weddings', '/weddings/privacy']);
    expect(metaViews.map((event) => event.params['page_path'])).toEqual(['/clips', '/weddings', '/weddings/privacy']);
  });

  it('keeps campaign attribution on the first delivered GA4 page view', async () => {
    const ga = deferredStatus();
    const meta = deferredStatus();
    const delivered: DeliveredEvent[] = [];
    let path = '/weddings';
    const controller = new AnalyticsController(
      host({
        path: () => path,
        initialPath: '/weddings',
        initialSearch: '?utm_source=instagram&utm_medium=paid&gclid=abcDEF123456&fbclid=xyzXYZ123456',
        transport: deferredTransport({ ga: ga.promise, meta: meta.promise, delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/weddings' });
    controller.acceptAll();
    ga.resolve('ready');
    meta.resolve('ready');
    await settle();
    const firstGaView = delivered.find((event) => event.destination === 'ga4' && event.name === 'page_view');
    expect(String(firstGaView?.params['page_location'])).toContain('utm_source=instagram');
    expect(String(firstGaView?.params['page_location'])).toContain('gclid=abcDEF123456');
    expect(String(firstGaView?.params['page_location'])).not.toContain('fbclid');
    path = '/weddings/privacy';
    controller.noteNavigation({ id: 2, path: '/weddings/privacy' });
    const laterGaView = delivered.filter((event) => event.destination === 'ga4' && event.name === 'page_view')[1];
    expect(String(laterGaView?.params['page_location'])).toBe('https://yerushalmi.ai/weddings/privacy');
  });

  it('discards queued events when consent is withdrawn before the scripts are ready', async () => {
    const ga = deferredStatus();
    const meta = deferredStatus();
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        path: () => '/clips',
        transport: deferredTransport({ ga: ga.promise, meta: meta.promise, delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/clips' });
    controller.acceptAll();
    controller.track('hero_cta', { cta: 'configurator' });
    controller.withdraw();
    ga.resolve('ready');
    meta.resolve('ready');
    await settle();
    expect(delivered).toEqual([]);
    controller.track('hero_cta', { cta: 'examples' });
    expect(delivered).toEqual([]);
  });

  it('tracks the current page once after reapproval and does not replay withdrawn events', async () => {
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        path: () => '/clips',
        transport: deferredTransport({ delivered }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/clips' });
    controller.acceptAll();
    await settle();
    controller.track('hero_cta', { cta: 'configurator' });
    controller.withdraw();
    const afterWithdraw = delivered.length;
    controller.acceptAll();
    await settle();
    const resumed = delivered.slice(afterWithdraw);
    expect(resumed.filter((event) => event.destination === 'ga4' && event.name === 'page_view')).toHaveLength(1);
    expect(resumed.filter((event) => event.destination === 'meta' && event.name === 'PageView')).toHaveLength(1);
    expect(resumed.some((event) => event.name === 'hero_cta')).toBe(false);
  });

  it('keeps the other provider working when one script fails', async () => {
    const delivered: DeliveredEvent[] = [];
    const controller = new AnalyticsController(
      host({
        path: () => '/clips',
        transport: deferredTransport({
          ga: Promise.resolve('blocked'),
          meta: Promise.resolve('ready'),
          delivered,
        }),
      }),
    );
    controller.start();
    controller.noteNavigation({ id: 1, path: '/clips' });
    expect(() => controller.acceptAll()).not.toThrow();
    await settle();
    expect(delivered.some((event) => event.destination === 'ga4')).toBe(false);
    expect(delivered.filter((event) => event.destination === 'meta' && event.name === 'PageView')).toHaveLength(1);
    controller.track('whatsapp_click', { placement: 'footer' });
    expect(delivered.some((event) => event.destination === 'meta' && event.name === 'WhatsAppClick')).toBe(true);
  });

  it('delivers VideoOpen and ConfiguratorEntry as custom Meta events with route attribution', async () => {
    const delivered: DeliveredEvent[] = [];
    let path = '/clips';
    const controller = new AnalyticsController(
      host({
        path: () => path,
        transport: deferredTransport({ delivered }),
      }),
    );
    controller.start();
    controller.acceptAll();
    await settle();
    controller.track('video_open', { content_id: 'babylicious', youtube_id: '7pcjSw9pBPc', section: 'gallery' });
    controller.track('configurator_entry', { source: 'pricing_card', resumed: false, product_id: 'song_only' });
    path = '/weddings';
    controller.track('video_open', { content_id: 'babylicious', section: 'weddings_demo' });
    controller.track('configurator_entry', { source: 'resumed_draft', resumed: true, product_id: 'song_only' });
    const videoOpens = delivered.filter((event) => event.destination === 'meta' && event.name === 'VideoOpen');
    const entries = delivered.filter((event) => event.destination === 'meta' && event.name === 'ConfiguratorEntry');
    expect(videoOpens.map((event) => event.params)).toEqual([
      { content_id: 'babylicious', page_path: '/clips', locale: 'he' },
      { content_id: 'babylicious', page_path: '/weddings', locale: 'he' },
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.params).toEqual({ page_path: '/clips', locale: 'he' });
    expect(delivered.some((event) => event.name === 'Lead' || event.name === 'Purchase')).toBe(false);
  });
});

describe('attribution', () => {
  it('keeps the first external campaign and drops internal utm and click ids without marketing consent', () => {
    const first = parseAcquisition('?utm_source=instagram&utm_medium=paid&gclid=abcDEF123456&fbclid=xyzXYZ123456');
    const internal = parseAcquisition('?utm_source=internal&utm_medium=internal&utm_campaign=menu');
    expect(isInternalCampaign('internal', 'internal')).toBe(true);
    expect(internal.utm.source).toBeUndefined();
    const merged = mergeFirstTouch(first, internal);
    expect(merged.utm.source).toBe('instagram');
    const withoutMarketing = leadAttribution({
      pagePath: '/weddings',
      locale: 'he',
      acquisition: { ...merged, landingPath: '/clips' },
      analyticsAllowed: true,
      marketingAllowed: false,
    });
    expect(withoutMarketing?.utmSource).toBe('instagram');
    expect(withoutMarketing?.gclid).toBeUndefined();
    expect(withoutMarketing?.fbclid).toBeUndefined();
    const withMarketing = leadAttribution({
      pagePath: '/weddings',
      locale: 'en',
      acquisition: { ...merged, landingPath: '/clips' },
      analyticsAllowed: true,
      marketingAllowed: true,
    });
    expect(withMarketing?.gclid).toBe('abcDEF123456');
    expect(withMarketing?.pagePath).toBe('/weddings');
    expect(withMarketing?.landingPath).toBe('/clips');
  });
});

describe('youtube embed', () => {
  it('uses privacy-enhanced nocookie embedding', () => {
    expect(buildYouTubeEmbedUrl('7pcjSw9pBPc', { autoplay: true, mute: true })).toContain(
      'https://www.youtube-nocookie.com/embed/7pcjSw9pBPc?',
    );
    expect(buildYouTubeEmbedUrl('7pcjSw9pBPc', { autoplay: true, mute: true })).toContain('enablejsapi=1');
  });
});

describe('browser analytics transport', () => {
  it('queues GA4 and Meta commands as arguments objects, not arrays', () => {
    const win = window as unknown as Record<string, unknown>;
    delete win['gtag'];
    delete win['dataLayer'];
    delete win['fbq'];
    delete win['_fbq'];
    delete win['__yerushalmiGa'];
    delete win['__yerushalmiMeta'];
    const appendChild = document.head.appendChild.bind(document.head);
    document.head.appendChild = ((node: Node) => {
      if (node instanceof HTMLScriptElement && /googletagmanager|facebook\.net/.test(node.src)) return node;
      return appendChild(node);
    }) as typeof document.head.appendChild;
    try {
      const transport = new BrowserAnalyticsTransport();
      void transport.ensureGa('G-TEST', { analytics: true, marketing: true });
      void transport.ensureMeta('1');
      const gaCommands = ((win['dataLayer'] as unknown[] | undefined) ?? []).map((item) => item as IArguments);
      const gaCommand = gaCommands[0];
      const fbq = win['fbq'] as ((...args: unknown[]) => void) & { queue?: unknown[] } | undefined;
      fbq?.('ping');
      const metaCommand = fbq?.queue?.[0] as IArguments | undefined;
      const pingCommand = fbq?.queue?.at(-1) as IArguments | undefined;
      expect(Array.isArray(gaCommand)).toBe(false);
      expect(Object.prototype.toString.call(gaCommand)).toBe('[object Arguments]');
      expect(gaCommand?.[0]).toBe('consent');
      expect(gaCommands.map((command) => command[0])).toEqual(['consent', 'set', 'js', 'config']);
      expect(gaCommands[1]?.[1]).toBe('send_page_view');
      expect(gaCommands[1]?.[2]).toBe(false);
      expect(gaCommands[3]?.[2]).toMatchObject({ send_page_view: false });
      expect(Array.isArray(metaCommand)).toBe(false);
      expect(Object.prototype.toString.call(metaCommand)).toBe('[object Arguments]');
      expect(metaCommand?.[0]).toBe('set');
      expect(Object.prototype.toString.call(pingCommand)).toBe('[object Arguments]');
      expect(pingCommand?.[0]).toBe('ping');
      expect((fbq as { disablePushState?: boolean } | undefined)?.disablePushState).toBe(true);
      expect((fbq as { allowDuplicatePageViews?: boolean } | undefined)?.allowDuplicatePageViews).toBe(true);
    } finally {
      document.head.appendChild = appendChild;
    }
  });
});

describe('tracking cookies', () => {
  it('clears GA and Meta cookies without touching unrelated cookies', () => {
    document.cookie = '_ga=GA1.1.1; path=/';
    document.cookie = '_fbp=fb.1.1; path=/';
    document.cookie = 'yerushalmi_keep=1; path=/';
    clearFirstPartyTrackingCookies({ analytics: true, marketing: true });
    expect(document.cookie).not.toContain('_ga=');
    expect(document.cookie).not.toContain('_fbp=');
    expect(document.cookie).toContain('yerushalmi_keep=1');
  });
});

describe('playback progress', () => {
  it('does not treat a seek as watched time and can replay after completion', () => {
    let state = initialPlaybackState();
    let result = notePlayback(state, { currentTime: 1, duration: 100, playing: true, ended: false });
    state = result.state;
    expect(result.signals).toContain('start');
    result = notePlayback(state, { currentTime: 80, duration: 100, playing: true, ended: false });
    state = result.state;
    expect(result.signals).not.toContain(25);
    result = notePlayback(state, { currentTime: 26, duration: 100, playing: true, ended: false });
    expect(result.signals).not.toContain(25);
    state = initialPlaybackState();
    for (let time = 1; time <= 95; time += 1) {
      result = notePlayback(state, { currentTime: time, duration: 100, playing: true, ended: false });
      state = result.state;
    }
    expect(state.milestones).toEqual([25, 50, 75]);
    expect(state.completed).toBe(true);
    result = notePlayback(state, { currentTime: 0.2, duration: 100, playing: true, ended: false });
    expect(result.signals).toContain('start');
  });
});

describe('configurator flow', () => {
  it('hides extras on weddings and skips video steps for a song', () => {
    expect(isConfiguratorStepVisible('extras', 'video_new_song', 'weddings')).toBe(false);
    expect(isConfiguratorStepVisible('extras', 'video_new_song', 'clips')).toBe(true);
    expect(isConfiguratorStepVisible('video', 'song_only', 'clips')).toBe(false);
    expect(isConfiguratorStepVisible('upload', 'song_only', 'weddings')).toBe(false);
    expect(isConfiguratorStepVisible('upload', 'video_existing_song', 'weddings')).toBe(true);
    expect(screenFieldId('details', 'howMet')).toBe('howMet');
    expect(screenFieldId('upload', undefined)).toBe('files');
    expect(screenFieldId('details', 'occasion')).toBe('occasion');
  });
});
