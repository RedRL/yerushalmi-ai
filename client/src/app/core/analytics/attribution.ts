import { isPersonalValue, navigationPath, analyticsPath } from './analytics-sanitize';

export interface CampaignTouch {
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
}

export interface ClickIdentifiers {
  gclid?: string;
  fbclid?: string;
  wbraid?: string;
  gbraid?: string;
}

export interface Acquisition extends ClickIdentifiers {
  utm: CampaignTouch;
  landingPath?: string;
}

export interface LeadAttribution {
  pagePath: string;
  landingPath?: string;
  locale?: 'he' | 'en';
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  gclid?: string;
  fbclid?: string;
  wbraid?: string;
  gbraid?: string;
}

const INTERNAL_SOURCES = new Set(['internal', 'yerushalmi', 'yerushalmi.ai', 'www.yerushalmi.ai']);
const INTERNAL_MEDIUMS = new Set(['internal']);

function cleanToken(value: string | null, max = 120): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().slice(0, max);
  if (!trimmed || isPersonalValue(trimmed)) return undefined;
  if (/[\r\n\t]/.test(trimmed)) return undefined;
  return trimmed;
}

function cleanClickId(value: string | null): string | undefined {
  const token = cleanToken(value, 200);
  if (!token || !/^[A-Za-z0-9._~-]{8,200}$/.test(token)) return undefined;
  return token;
}

export function isInternalCampaign(source?: string, medium?: string): boolean {
  if (source && INTERNAL_SOURCES.has(source.toLowerCase())) return true;
  if (medium && INTERNAL_MEDIUMS.has(medium.toLowerCase())) return true;
  return false;
}

export function parseAcquisition(search: string): Acquisition {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  let utm: CampaignTouch = {
    source: cleanToken(params.get('utm_source')),
    medium: cleanToken(params.get('utm_medium')),
    campaign: cleanToken(params.get('utm_campaign')),
    content: cleanToken(params.get('utm_content')),
    term: cleanToken(params.get('utm_term')),
  };
  if (isInternalCampaign(utm.source, utm.medium)) utm = {};
  return {
    utm,
    gclid: cleanClickId(params.get('gclid')),
    fbclid: cleanClickId(params.get('fbclid')),
    wbraid: cleanClickId(params.get('wbraid')),
    gbraid: cleanClickId(params.get('gbraid')),
  };
}

function hasCampaign(utm: CampaignTouch): boolean {
  return Boolean(utm.source || utm.medium || utm.campaign || utm.content || utm.term);
}

/** First external campaign wins. Later internal or empty visits do not replace it. */
export function mergeFirstTouch(current: Acquisition | null, incoming: Acquisition): Acquisition {
  if (!current) return incoming;
  return {
    utm: hasCampaign(current.utm) ? current.utm : incoming.utm,
    gclid: current.gclid ?? incoming.gclid,
    fbclid: current.fbclid ?? incoming.fbclid,
    wbraid: current.wbraid ?? incoming.wbraid,
    gbraid: current.gbraid ?? incoming.gbraid,
    landingPath: current.landingPath ?? incoming.landingPath,
  };
}

export function noteLandingPath(acquisition: Acquisition, path: string): Acquisition {
  const clean = analyticsPath(path);
  if (acquisition.landingPath && acquisition.landingPath !== '/' && acquisition.landingPath !== '') {
    return acquisition;
  }
  if (pageNameBlocked(clean)) return acquisition;
  return { ...acquisition, landingPath: clean };
}

export function leadAttribution(options: {
  pagePath: string;
  locale: 'he' | 'en';
  acquisition: Acquisition;
  analyticsAllowed: boolean;
  marketingAllowed: boolean;
}): LeadAttribution | undefined {
  const pagePath = navigationPath(options.pagePath);
  if (pageNameBlocked(pagePath)) return undefined;

  const record: LeadAttribution = { pagePath, locale: options.locale };
  if (options.analyticsAllowed) {
    if (options.acquisition.landingPath) record.landingPath = options.acquisition.landingPath;
    const utm = options.acquisition.utm;
    if (utm.source) record.utmSource = utm.source;
    if (utm.medium) record.utmMedium = utm.medium;
    if (utm.campaign) record.utmCampaign = utm.campaign;
    if (utm.content) record.utmContent = utm.content;
    if (utm.term) record.utmTerm = utm.term;
  }
  if (options.marketingAllowed) {
    if (options.acquisition.gclid) record.gclid = options.acquisition.gclid;
    if (options.acquisition.fbclid) record.fbclid = options.acquisition.fbclid;
    if (options.acquisition.wbraid) record.wbraid = options.acquisition.wbraid;
    if (options.acquisition.gbraid) record.gbraid = options.acquisition.gbraid;
  }
  return record;
}

function pageNameBlocked(path: string): boolean {
  return !/^\/(clips|weddings)(\/(terms|privacy))?$/.test(path);
}

export function campaignSearch(acquisition: Acquisition, includeGclid: boolean): string {
  const params = new URLSearchParams();
  const utm = acquisition.utm;
  if (utm.source) params.set('utm_source', utm.source);
  if (utm.medium) params.set('utm_medium', utm.medium);
  if (utm.campaign) params.set('utm_campaign', utm.campaign);
  if (utm.content) params.set('utm_content', utm.content);
  if (utm.term) params.set('utm_term', utm.term);
  if (includeGclid && acquisition.gclid) params.set('gclid', acquisition.gclid);
  return params.toString();
}
