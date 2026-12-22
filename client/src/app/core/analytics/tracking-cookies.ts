const ANALYTICS_COOKIE_NAMES = ['_ga', '_gid', '_gat', '_gcl_au', '_gcl_aw', '_gcl_gs'];
const MARKETING_COOKIE_NAMES = ['_fbp', '_fbc'];

function cookieDomains(hostname: string): string[] {
  const domains = new Set<string>(['', hostname]);
  if (hostname && !hostname.startsWith('.')) domains.add(`.${hostname}`);
  const parts = hostname.split('.').filter(Boolean);
  if (parts.length >= 2) {
    const root = parts.slice(-2).join('.');
    domains.add(root);
    domains.add(`.${root}`);
  }
  return [...domains];
}

function expireCookie(name: string, domain: string): void {
  const domainAttr = domain ? `; domain=${domain}` : '';
  document.cookie = `${name}=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainAttr}`;
}

function currentCookieNames(): string[] {
  return document.cookie
    .split(';')
    .map((part) => part.split('=')[0]?.trim())
    .filter((name): name is string => Boolean(name));
}

function shouldClearAnalyticsCookie(name: string): boolean {
  return (
    ANALYTICS_COOKIE_NAMES.includes(name) ||
    name.startsWith('_ga_') ||
    name.startsWith('_gat_') ||
    name.startsWith('_gac_')
  );
}

/** Removes first-party GA/Meta cookies. Leaves consent, drafts, language, and currency untouched. */
export function clearFirstPartyTrackingCookies(options: { analytics: boolean; marketing: boolean }): void {
  if (typeof document === 'undefined') return;
  const hostname = typeof location === 'undefined' ? '' : location.hostname;
  const domains = cookieDomains(hostname);
  const names = currentCookieNames();

  for (const name of names) {
    const clearAnalytics = options.analytics && shouldClearAnalyticsCookie(name);
    const clearMarketing = options.marketing && MARKETING_COOKIE_NAMES.includes(name);
    if (!clearAnalytics && !clearMarketing) continue;
    for (const domain of domains) expireCookie(name, domain);
  }
}
