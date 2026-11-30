import type { Locale } from './locale.types';

type ShareCurrency = 'ILS' | 'USD';

type SharePreferences = {
  locale: Locale | null;
  currency: ShareCurrency | null;
};

let cached: SharePreferences | null = null;

/**
 * One-shot parse of share-link query prefs (`lang` / `locale`, `currency`).
 * Values win over localStorage for that visit, then params are stripped so
 * toggles are not fought by a stale URL on refresh.
 */
function readSharePreferences(): SharePreferences {
  if (cached) return cached;

  if (typeof window === 'undefined') {
    cached = { locale: null, currency: null };
    return cached;
  }

  const params = new URLSearchParams(window.location.search);
  const localeRaw = (params.get('lang') ?? params.get('locale') ?? '').trim().toLowerCase();
  const currencyRaw = (params.get('currency') ?? '').trim().toLowerCase();

  let locale: Locale | null = null;
  if (localeRaw === 'en' || localeRaw === 'english') locale = 'en';
  else if (localeRaw === 'he' || localeRaw === 'iw' || localeRaw === 'hebrew') locale = 'he';

  let currency: ShareCurrency | null = null;
  if (currencyRaw === 'usd' || currencyRaw === 'dollar' || currencyRaw === '$') currency = 'USD';
  else if (currencyRaw === 'ils' || currencyRaw === 'nis' || currencyRaw === '₪') currency = 'ILS';

  cached = { locale, currency };

  if (locale || currency) {
    const url = new URL(window.location.href);
    url.searchParams.delete('lang');
    url.searchParams.delete('locale');
    url.searchParams.delete('currency');
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', next);
  }

  return cached;
}

export function shareLocalePreference(): Locale | null {
  return readSharePreferences().locale;
}

export function shareCurrencyPreference(): ShareCurrency | null {
  return readSharePreferences().currency;
}
