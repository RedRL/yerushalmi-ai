import premium from '../../../../../../../server/src/journey/premium.json';
import { CurrencyService } from '../../../../core/i18n/currency.service';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { PACKAGE_DEFINITIONS } from '../../../../core/config/packages.config';
import { MAIN_PRODUCT_INTRO_PRICES } from '../../../../core/config/pricing.config';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { SectionHeadingComponent } from '../../../../shared/components/section-heading/section-heading.component';
import { PackageCardComponent } from '../../../../shared/components/package-card/package-card.component';
import { RevealOnScrollDirective } from '../../../../shared/directives/reveal-on-scroll.directive';
import { TrackSectionDirective } from '../../../../shared/directives/track-section.directive';
import type { MainProductId } from '../../../../shared/models/pricing.model';
import { scrollToConfigurator } from '../../../../shared/utils/scroll-to.util';
import { PackageChoice } from '../../../journey/common';
import { HOME_MESSAGES } from '../../home.messages';

@Component({
  selector: 'app-pricing-section',
  imports: [
    SectionHeadingComponent,
    PackageCardComponent,
    RevealOnScrollDirective,
    TrackSectionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pricing-section.component.html',
  styleUrl: './pricing-section.component.scss',
})
export class PricingSectionComponent {
  readonly premium = premium;
  readonly currency = inject(CurrencyService);
  private readonly store = inject(PackageChoice);
  private readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);
  readonly msg = HOME_MESSAGES.pricing;

  readonly packages = PACKAGE_DEFINITIONS;

  startWithPackage(id: MainProductId | 'premium'): void {
    this.analytics.track('select_product', {
      product_id: id,
      entry: 'pricing_card',
      list_price_ils: id === 'premium' ? premium.sale : MAIN_PRODUCT_INTRO_PRICES[id],
      page_section: 'pricing',
    });
    this.store.beginWithPackage(id);
    scrollToConfigurator();
  }
}
