import type { AnalyticsTransport } from './analytics-controller';
import type { AnalyticsParamValue } from './analytics-sanitize';
import { clearFirstPartyTrackingCookies } from './tracking-cookies';

interface GtagWindow extends Window {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  fbq?: Fbq;
  _fbq?: Fbq;
  __yerushalmiGa?: boolean;
  __yerushalmiMeta?: boolean;
}

interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  loaded?: boolean;
  version?: string;
  push?: Fbq;
  disablePushState?: boolean;
  allowDuplicatePageViews?: boolean;
}

function consentPayload(consent: { analytics: boolean; marketing: boolean }) {
  return {
    analytics_storage: consent.analytics ? 'granted' : 'denied',
    ad_storage: consent.marketing ? 'granted' : 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    functionality_storage: 'denied',
    personalization_storage: 'denied',
    security_storage: 'granted',
  };
}

function loadScript(src: string): Promise<'ready' | 'blocked'> {
  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve('ready');
      return;
    }
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    const finish = (status: 'ready' | 'blocked') => resolve(status);
    script.onload = () => finish('ready');
    script.onerror = () => finish('blocked');
    window.setTimeout(() => finish('blocked'), 8000);
    document.head.appendChild(script);
  });
}

/** Loads GA4 and the Meta pixel once. A blocked script does not throw. */
export class BrowserAnalyticsTransport implements AnalyticsTransport {
  private gaConsented = false;

  async ensureGa(
    measurementId: string,
    consent: { analytics: boolean; marketing: boolean },
  ): Promise<'ready' | 'blocked'> {
    const win = window as GtagWindow;
    win.dataLayer = win.dataLayer ?? [];
    if (!win.gtag) {
      // gtag.js processes Arguments objects only. A rest-parameter array is ignored.
      win.gtag = function gtag() {
        win.dataLayer?.push(arguments);
      };
    }
    win.gtag('consent', 'default', { ...consentPayload(consent), wait_for_update: 500 });
    if (win.__yerushalmiGa) return 'ready';
    win.__yerushalmiGa = true;
    // gtag/js?id= auto-configures the destination and sends page_view unless this
    // is set before js. The later config flag alone does not stop that hit.
    win.gtag('set', 'send_page_view', false);
    win.gtag('js', new Date());
    const debugMode =
      new URLSearchParams(window.location.search).get('debug_mode') === 'true' ||
      window.sessionStorage.getItem('yerushalmi.ga_debug') === '1';
    if (debugMode) window.sessionStorage.setItem('yerushalmi.ga_debug', '1');
    win.gtag('config', measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      debug_mode: debugMode,
    });
    if (debugMode) win.gtag('set', { debug_mode: true });
    const status = await loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`);
    if (status === 'blocked') win.__yerushalmiGa = false;
    return status;
  }

  async ensureMeta(pixelId: string): Promise<'ready' | 'blocked'> {
    const win = window as GtagWindow;
    if (!win.fbq) {
      // fbevents.js processes Arguments objects only. A rest-parameter array is ignored.
      const fbq = function fbqStub() {
        const stub = fbqStub as Fbq;
        if (stub.callMethod) stub.callMethod.apply(stub, arguments as unknown as unknown[]);
        else stub.queue?.push(arguments);
      } as Fbq;
      fbq.queue = [];
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.push = fbq;
      win.fbq = fbq;
      if (!win._fbq) win._fbq = fbq;
    }
    // SPA navigations send PageView from the app. Meta drops later PageViews
    // unless duplicates are allowed, and auto pushState PageViews would double-count.
    win.fbq.disablePushState = true;
    win.fbq.allowDuplicatePageViews = true;
    if (win.__yerushalmiMeta) return 'ready';
    win.__yerushalmiMeta = true;
    win.fbq('set', 'autoConfig', false, pixelId);
    win.fbq('consent', 'grant');
    win.fbq('init', pixelId);
    const status = await loadScript('https://connect.facebook.net/en_US/fbevents.js');
    if (status === 'blocked') win.__yerushalmiMeta = false;
    return status;
  }

  updateConsent(consent: { analytics: boolean; marketing: boolean }): void {
    const win = window as GtagWindow;
    this.gaConsented = consent.analytics;
    win.gtag?.('consent', 'update', consentPayload(consent));
  }

  gaEvent(name: string, params: Record<string, AnalyticsParamValue>, options?: { eventId?: string }): void {
    if (!this.gaConsented) return;
    const win = window as GtagWindow;
    const payload: Record<string, AnalyticsParamValue> = options?.eventId
      ? { ...params, event_id: options.eventId }
      : { ...params };
    // Config-level debug_mode did not put site events into DebugView. Event-level
    // debug_mode did, and it stays off the page_location query.
    if (window.sessionStorage.getItem('yerushalmi.ga_debug') === '1') payload['debug_mode'] = true;
    win.gtag?.('event', name, payload);
  }

  metaEvent(
    name: string,
    kind: 'standard' | 'custom',
    params: Record<string, AnalyticsParamValue>,
    eventId?: string,
  ): void {
    const win = window as GtagWindow;
    const extra = eventId ? { eventID: eventId } : undefined;
    if (kind === 'custom') win.fbq?.('trackCustom', name, params, extra);
    else win.fbq?.('track', name, params, extra);
  }

  revokeMarketing(): void {
    const win = window as GtagWindow;
    win.fbq?.('consent', 'revoke');
  }

  grantMarketing(): void {
    const win = window as GtagWindow;
    win.fbq?.('consent', 'grant');
  }

  setAnalyticsDisabled(measurementId: string, disabled: boolean): void {
    (window as unknown as Record<string, boolean>)[`ga-disable-${measurementId}`] = disabled;
  }

  clearTrackingCookies(consent: { analytics: boolean; marketing: boolean }): void {
    clearFirstPartyTrackingCookies(consent);
  }
}
