import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { AnalyticsService } from '../../../core/analytics/analytics.service';
import { NAV_LINKS, SITE_CONFIG } from '../../../core/config/site.config';
import { CurrencyService } from '../../../core/i18n/currency.service';
import { LocaleService } from '../../../core/i18n/locale.service';
import { beginScrollRestoration } from '../../utils/scroll-restoration.util';
import { scrollToPageTop, scrollToSectionFromNav } from '../../utils/scroll-to.util';

const MOBILE_MENU_CLOSE_MS = 180;
/** Cover locale/currency scroll restore (mobile settle up to ~700ms). */
const SUPPRESS_SCROLL_CLOSE_MS = 1000;
/** Collapse when actions spill past the inner edge by more than this. */
const TOOLS_COLLAPSE_SLOP_PX = 1;
/** Require this much free space past the actions before expanding again. */
const TOOLS_EXPAND_SLACK_PX = 24;

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent implements AfterViewInit {
  get area(){return this.router.url.startsWith('/weddings')?'/weddings/projects':'/clips/projects'}
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);
  readonly currency = inject(CurrencyService);
  private closeMenuTimer: ReturnType<typeof setTimeout> | null = null;
  private suppressScrollCloseUntil = 0;
  private toolsMeasureFrame = 0;

  readonly brandName = SITE_CONFIG.brandName;
  readonly navLinks = NAV_LINKS;

  readonly isScrolled = signal(false);
  readonly isMobileMenuOpen = signal(false);
  readonly isMobileMenuClosing = signal(false);
  /** Compact viewport: keep lang/currency in the bar until they no longer fit. */
  readonly toolsInHeader = signal(true);

  constructor() {
    const onDocumentScroll = (event: Event): void => this.onNestedScroll(event);
    document.addEventListener('scroll', onDocumentScroll, { capture: true, passive: true });
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('scroll', onDocumentScroll, { capture: true });
      if (this.toolsMeasureFrame) cancelAnimationFrame(this.toolsMeasureFrame);
    });

    // Label widths change with locale / currency — re-check fit.
    effect(() => {
      this.i18n.locale();
      this.currency.currency();
      this.queueToolsPlacementSync();
    });
  }

  ngAfterViewInit(): void {
    // Sync once so a restored scroll position does not leave a solid bar at the top.
    this.syncScrolledState();
    this.syncToolsPlacement();

    const inner = this.hostRef.nativeElement.querySelector('.header__inner');
    if (inner && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.queueToolsPlacementSync());
      observer.observe(inner);
      this.destroyRef.onDestroy(() => observer.disconnect());
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.syncScrolledState();

    // Locale/currency toggles can shift layout and fire scroll; keep the menu open.
    if (this.shouldSuppressScrollClose()) return;

    if (this.isMobileMenuOpen() && this.isMobileViewport()) {
      this.closeMobileMenu();
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.queueToolsPlacementSync();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isMobileMenuOpen() || !this.isMobileViewport()) return;

    const target = event.target;
    if (!(target instanceof Node) || this.hostRef.nativeElement.contains(target)) return;

    this.closeMobileMenu();
  }

  private onNestedScroll(event: Event): void {
    if (!this.isMobileMenuOpen() || !this.isMobileViewport()) return;
    // Locale restore uses window.scrollBy / nested scrollTop — same suppress window.
    if (this.shouldSuppressScrollClose()) return;

    const mobileNav = this.hostRef.nativeElement.querySelector('.header__mobile-nav');
    if (event.target instanceof Node && mobileNav?.contains(event.target)) return;

    this.closeMobileMenu();
  }

  private shouldSuppressScrollClose(): boolean {
    return (
      this.suppressScrollCloseUntil > Date.now() ||
      document.documentElement.classList.contains('scroll-restoring')
    );
  }

  toggleMobileMenu(event: Event): void {
    event.stopPropagation();

    if (this.isMobileMenuOpen()) {
      this.closeMobileMenu();
      return;
    }

    this.isMobileMenuClosing.set(false);
    this.isMobileMenuOpen.set(true);
  }

  onLocaleToggle(event: Event): void {
    event.stopPropagation();
    this.suppressScrollCloseUntil = Date.now() + SUPPRESS_SCROLL_CLOSE_MS;
    const from = this.i18n.locale();
    this.i18n.toggleLocale();
    this.analytics.track('locale_change', {
      control: 'locale',
      from,
      to: this.i18n.locale(),
      page_section: 'header',
    });
  }

  onCurrencyToggle(event: Event): void {
    event.stopPropagation();
    this.suppressScrollCloseUntil = Date.now() + SUPPRESS_SCROLL_CLOSE_MS;
    const from = this.currency.currency();
    this.currency.toggleCurrency();
    this.analytics.track('currency_change', {
      control: 'currency',
      from,
      to: this.currency.currency(),
      page_section: 'header',
    });
  }

  closeMobileMenu(): void {
    if (!this.isMobileMenuOpen()) return;

    this.isMobileMenuOpen.set(false);
    this.isMobileMenuClosing.set(true);

    if (this.closeMenuTimer) clearTimeout(this.closeMenuTimer);
    this.closeMenuTimer = setTimeout(() => {
      this.isMobileMenuClosing.set(false);
      this.closeMenuTimer = null;
    }, MOBILE_MENU_CLOSE_MS);
  }

  navigateTo(sectionId: string, surface: 'header' | 'mobile' = 'header'): void {
    this.closeMobileMenu();
    if (sectionId !== 'top') {
      this.analytics.track('nav_click', { section_id: sectionId, surface, page_section: sectionId });
    }

    const path = this.router.url.split('?')[0].split('#')[0];
    const landingPath = path.startsWith('/weddings') ? '/weddings' : '/clips';
    const onLanding = path === landingPath;

    if (!onLanding) {
      if (sectionId !== 'top') {
        beginScrollRestoration();
      }
      void this.router.navigate([landingPath], {
        state: { sectionId: sectionId === 'top' ? null : sectionId },
      });
      return;
    }

    if (sectionId === 'top') {
      scrollToPageTop();
      return;
    }

    scrollToSectionFromNav(sectionId);
  }

  isHeaderSolid(): boolean {
    // Do not keep the solid bar during the close animation — that left a brief
    // white/cream strip on the header after the menu started closing.
    return this.isScrolled() || this.isMobileMenuOpen();
  }

  private syncScrolledState(): void {
    this.isScrolled.set(window.scrollY > 24);
  }

  private isMobileViewport(): boolean {
    return window.matchMedia('(max-width: 1023px)').matches;
  }

  private queueToolsPlacementSync(): void {
    if (this.toolsMeasureFrame) cancelAnimationFrame(this.toolsMeasureFrame);
    this.toolsMeasureFrame = requestAnimationFrame(() => {
      this.toolsMeasureFrame = 0;
      this.syncToolsPlacement();
    });
  }

  /**
   * Below lg, nav links live in the hamburger. Lang + currency stay in the bar
   * when both fit beside brand / CTA / toggle; otherwise both move into the menu.
   *
   * Fit is checked via real layout overflow (not summed widths) so odd/even
   * subpixel viewports don't flip the result.
   */
  private syncToolsPlacement(): void {
    const root = this.hostRef.nativeElement;
    if (!this.isMobileViewport()) {
      this.toolsInHeader.set(true);
      root.classList.remove('header--measuring-tools');
      return;
    }

    const inner = root.querySelector('.header__inner') as HTMLElement | null;
    const brand = root.querySelector('.header__brand') as HTMLElement | null;
    const actions = root.querySelector('.header__actions') as HTMLElement | null;

    if (!inner || !brand || !actions) return;

    root.classList.add('header--measuring-tools');

    const innerRect = inner.getBoundingClientRect();
    const brandRect = brand.getBoundingClientRect();
    const actionsRect = actions.getBoundingClientRect();

    // Inner is LTR chrome: brand on the left, actions on the right.
    const overflowRight = actionsRect.right - innerRect.right;
    const overlapBrand = brandRect.right - actionsRect.left;
    const freeSlack = innerRect.right - actionsRect.right;

    root.classList.remove('header--measuring-tools');

    const overflows =
      overflowRight > TOOLS_COLLAPSE_SLOP_PX || overlapBrand > TOOLS_COLLAPSE_SLOP_PX;

    if (this.toolsInHeader()) {
      if (overflows) this.toolsInHeader.set(false);
      return;
    }

    if (!overflows && freeSlack >= TOOLS_EXPAND_SLACK_PX) {
      this.toolsInHeader.set(true);
    }
  }
}
