import premium from '../../../../../../../server/src/journey/premium.json';
import { CurrencyService } from '../../../../core/i18n/currency.service';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { MAIN_PRODUCT_INTRO_PRICES } from '../../../../core/config/pricing.config';
import { WEDDING_PACKAGE_DEFINITIONS } from '../../../../core/config/wedding-packages.config';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { PackageCardComponent } from '../../../../shared/components/package-card/package-card.component';
import { SectionHeadingComponent } from '../../../../shared/components/section-heading/section-heading.component';
import { RevealOnScrollDirective } from '../../../../shared/directives/reveal-on-scroll.directive';
import { TrackSectionDirective } from '../../../../shared/directives/track-section.directive';
import type { MainProductId } from '../../../../shared/models/pricing.model';
import { scrollToConfigurator } from '../../../../shared/utils/scroll-to.util';
import { PackageChoice } from '../../../journey/common';
import { WEDDINGS_MESSAGES } from '../../weddings.messages';

@Component({
  selector: 'app-weddings-pricing',
  imports: [
    SectionHeadingComponent,
    PackageCardComponent,
    RevealOnScrollDirective,
    TrackSectionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './weddings-pricing.component.html',
  styleUrl: './weddings-pricing.component.scss',
})
export class WeddingsPricingComponent {
  readonly premium = premium;
  readonly currency = inject(CurrencyService);
  private readonly store = inject(PackageChoice);
  private readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);
  readonly msg = WEDDINGS_MESSAGES.pricing;
  readonly packages = WEDDING_PACKAGE_DEFINITIONS;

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
