import { inject, Injectable, signal, ChangeDetectorRef } from '@angular/core';
import { journeyBaseUrl } from '../../../environments/journey-api';
import { LocaleService } from '../../core/i18n/locale.service';
import { CurrencyService } from '../../core/i18n/currency.service';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { MainProductId } from '../../shared/models/pricing.model';
import { findPackage } from '../../core/config/packages.config';

export type Product = MainProductId | 'premium';
export interface Limits {
  min: number;
  range: string;
  max: number;
}
@Injectable()
export class PackageChoice {
  product = signal<Product | null>(null);
  beginWithPackage(id: Product) {
    this.product.set(id);
  }
}
export { validEmail } from '../../shared/utils/email.util';
export async function api<T = void>(path: string, body: object) {
  const response = await fetch(journeyBaseUrl + '/' + path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Journey': '1' },
    body: JSON.stringify(body),
    // The first request can include a cold start of the production API.
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) throw response.status;
  return (path === 'preview' ? await response.blob() : await response.json()) as T;
}
export class View {
  i = inject(LocaleService);
  currency = inject(CurrencyService);
  analytics = inject(AnalyticsService);
  cd = inject(ChangeDetectorRef);
  t(he: string, en: string) {
    return this.i.tx({ he, en });
  }
  joinNames(list: string[]) {
    const names = list.map((name) => name.trim()).filter(Boolean);
    const last = names[names.length - 1] ?? '';
    const head = names.slice(0, -1).join(', ');
    return head ? head + this.t(/^[\u0590-\u05FF]/.test(last) ? ' ו' : ' ו־', ' and ') + last : last;
  }
  label(product: Product) {
    return product === 'premium' ? this.t('פרימיום', 'Premium') : this.i.tx(findPackage(product).title);
  }
  get photoAdvice() {
    return this.t(
      'כדאי להעלות כמה שיותר תמונות עד למגבלה, כדי שנוכל לבחור את המתאימות ביותר לכל רגע בשיר. ייתכן שלא כולן ייכנסו לקליפ הסופי.',
      'Upload as many photos as you can within the limit so we can choose the best ones for each moment in the song. Some may not appear in the final video.',
    );
  }
  quantities(q: Limits) {
    return (
      this.t('מספר התמונות שמומלץ להעלות לפרויקט ', 'Recommended number of photos to upload ') +
      '\u2066' +
      q.range +
      '\u2069' +
      ' · ' +
      this.t('מינימום ', 'Minimum ') +
      q.min +
      ' · ' +
      this.t('מקסימום ', 'Maximum ') +
      q.max
    );
  }
}
