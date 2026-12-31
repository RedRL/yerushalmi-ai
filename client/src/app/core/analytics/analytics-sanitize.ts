const EMAIL_PATTERN = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{6,}[0-9]$/;

// Only documented analytics fields are accepted. Never forward arbitrary
// form data, file names, account identifiers, or raw error details.
const ALLOWED_KEYS = new Set([
  'page_path', 'page_location', 'page_title', 'page_name', 'page_section', 'locale',
  'experience', 'product_id', 'event_id', 'value', 'quoted_price_ils', 'currency',
  'has_video', 'coupon_applied', 'entry', 'list_price_ils', 'placement', 'resumed',
  'content_ids', 'content_type', 'content_id', 'youtube_id', 'section', 'kind',
  'progress_percent', 'preview_type', 'preview_id', 'cta', 'section_name',
  'destination', 'control', 'from', 'to', 'section_id', 'surface', 'method',
  'step_id', 'screen_field', 'step_index', 'from_step', 'from_screen', 'to_step',
  'to_screen', 'phase', 'result', 'percent', 'added_count', 'image_count',
  'video_count', 'duration', 'files_added', 'files_failed',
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
    if (!ALLOWED_KEYS.has(normalizedKey)) continue;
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
    const path = analyticsPath(url.pathname);
    if (isCollectionPath(path) || isPersonalAreaPath(path)) return url.origin + path;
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
    return `${url.origin}${path}${query ? `?${query}` : ''}`;
  } catch {
    return 'https://yerushalmi.ai/clips';
  }
}

export function navigationPath(url: string): string {
  const path = url.split('?')[0]?.split('#')[0] || '/';
  if (!path.startsWith('/')) return `/${path}`;
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

/** Only known public routes and coarse private-area names may reach analytics. */
export function isCollectionPath(path: string): boolean {
  return /^\/collect(?:\/|$)/.test(navigationPath(path));
}

export function isPersonalAreaPath(path: string): boolean {
  return /^\/(?:clips|weddings)\/projects(?:\/|$)/.test(navigationPath(path));
}

export function analyticsPath(path: string): string {
  const clean = navigationPath(path);
  if (isCollectionPath(clean)) return '/collect';
  if (isPersonalAreaPath(clean)) return clean.startsWith('/weddings/') ? '/weddings/projects' : '/clips/projects';
  if (/^\/(?:clips|weddings)(?:\/(?:privacy|terms))?$/.test(clean)) return clean;
  if (clean === '/' || clean === '/privacy' || clean === '/terms') return clean;
  return '/other';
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
