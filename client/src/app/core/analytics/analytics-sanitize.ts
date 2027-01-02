const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{6,}[0-9]$/;

const BLOCKED_KEYS = new Set([
  'project_id',
  'projectid',
  'token',
  'access_token',
  'collection_token',
  'note',
  'description',
  'email',
  'phone',
  'name',
  'full_name',
  'first_name',
  'last_name',
  'message',
  'story',
  'coupon',
  'coupon_code',
  'filename',
  'file_name',
  'address',
  'contact',
]);

export type AnalyticsParamValue = string | number | boolean;

export function isPersonalValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (EMAIL_PATTERN.test(trimmed)) return true;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7 && PHONE_PATTERN.test(trimmed)) return true;
  return false;
}

export function sanitizeParams(
  input: Record<string, AnalyticsParamValue | null | undefined>,
): Record<string, AnalyticsParamValue> {
  const clean: Record<string, AnalyticsParamValue> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    const normalizedKey = key.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(normalizedKey)) continue;
    if (BLOCKED_KEYS.has(normalizedKey)) continue;
    if (typeof value === 'string') {
      const trimmed = value.trim().slice(0, 120);
      if (!trimmed || isPersonalValue(trimmed)) continue;
      clean[normalizedKey] = trimmed;
      continue;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      clean[normalizedKey] = value;
      continue;
    }
    clean[normalizedKey] = value;
  }
  return clean;
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export function sanitizeTrackedUrl(input: string, options: { includeGclid?: boolean } = {}): string {
  try {
    const url = new URL(input, 'https://yerushalmi.ai');
    if (/^\/(collect|(clips|weddings)\/projects)(\/|$)/.test(url.pathname)) return url.origin + '/' + url.pathname.split('/').slice(1,url.pathname.startsWith('/collect')?2:3).join('/');
    const kept = new URLSearchParams();
    for (const key of UTM_KEYS) {
      const value = url.searchParams.get(key);
      if (!value || isPersonalValue(value)) continue;
      kept.set(key, value.trim().slice(0, 120));
    }
    if (options.includeGclid) {
      const gclid = url.searchParams.get('gclid');
      if (gclid && !isPersonalValue(gclid)) kept.set('gclid', gclid.trim().slice(0, 200));
    }
    const query = kept.toString();
    return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
  } catch {
    return 'https://yerushalmi.ai/clips';
  }
}

export function isCollectionPath(path: string): boolean {
  const clean = navigationPath(path);
  return clean === '/collect' || clean.startsWith('/collect/');
}

export function navigationPath(url: string): string {
  const path = url.split('?')[0]?.split('#')[0] || '/';
  if (!path.startsWith('/')) return `/${path}`;
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

export type PageName =
  | 'clips'
  | 'weddings'
  | 'clips_terms'
  | 'weddings_terms'
  | 'clips_privacy'
  | 'weddings_privacy'
  | 'clips_projects'
  | 'weddings_projects'
  | 'other';

export function pageNameFromPath(path: string): PageName {
  const clean = navigationPath(path);
  if (clean === '/weddings/privacy') return 'weddings_privacy';
  if (clean === '/clips/privacy' || clean === '/privacy') return 'clips_privacy';
  if (clean === '/weddings/terms') return 'weddings_terms';
  if (clean === '/clips/terms' || clean === '/terms') return 'clips_terms';
  if (clean === '/weddings/projects' || clean.startsWith('/weddings/projects/')) return 'weddings_projects';
  if (clean === '/clips/projects' || clean.startsWith('/clips/projects/')) return 'clips_projects';
  if (clean === '/weddings' || clean.startsWith('/weddings/')) return 'weddings';
  if (clean === '/' || clean === '/clips' || clean.startsWith('/clips/')) return 'clips';
  return 'other';
}
