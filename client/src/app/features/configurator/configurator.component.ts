import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, HostListener, inject, PLATFORM_ID, signal, viewChild } from '@angular/core';



import { CurrencyService } from '../../core/i18n/currency.service';
import { LocaleService } from '../../core/i18n/locale.service';

import { SectionHeadingComponent } from '../../shared/components/section-heading/section-heading.component';



import { PriceSummaryComponent } from '../../shared/components/price-summary/price-summary.component';



import { RevealOnScrollDirective } from '../../shared/directives/reveal-on-scroll.directive';

import { PersistentScrollbarDirective } from '../../shared/directives/persistent-scrollbar.directive';



import { ConfiguratorProgressComponent } from './components/configurator-progress/configurator-progress.component';



import { ProductStepComponent } from './components/steps/product-step/product-step.component';



import { SongStepComponent } from './components/steps/song-step/song-step.component';



import { VideoStepComponent } from './components/steps/video-step/video-step.component';



import { ProjectDetailsStepComponent } from './components/steps/project-details-step/project-details-step.component';



import { OptionalDetailsStepComponent } from './components/steps/optional-details-step/optional-details-step.component';



import { UploadStepComponent } from './components/steps/upload-step/upload-step.component';



import { SummaryStepComponent } from './components/steps/summary-step/summary-step.component';



import { ContactStepComponent } from './components/steps/contact-step/contact-step.component';



import { ConfiguratorStoreService } from './state/configurator-store.service';







@Component({



  selector: 'app-configurator',



  imports: [



    SectionHeadingComponent,



    PriceSummaryComponent,



    RevealOnScrollDirective,

    PersistentScrollbarDirective,



    ConfiguratorProgressComponent,



    ProductStepComponent,



    SongStepComponent,



    VideoStepComponent,



    ProjectDetailsStepComponent,



    OptionalDetailsStepComponent,



    UploadStepComponent,



    SummaryStepComponent,



    ContactStepComponent,



  ],



  changeDetection: ChangeDetectionStrategy.OnPush,



  templateUrl: './configurator.component.html',



  styleUrl: './configurator.component.scss',



})



export class ConfiguratorComponent implements AfterViewInit {

  private static readonly MOBILE_HINT_FADE_MS = 200;
  /** Price sidebar appears at xl (1280). Below that, center the next-button hint. */
  private static readonly NO_PRICE_SIDEBAR_MAX_WIDTH = 1279;
  private static readonly VIEWPORT_LOCK_WIDTH_DELTA = 60;
  private static readonly VIEWPORT_LOCK_HEIGHT_DELTA = 120;

  readonly nextHintVisible = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly configuratorBody = viewChild<ElementRef<HTMLElement>>('configuratorBody');
  private readonly navNextWrap = viewChild<ElementRef<HTMLElement>>('navNextWrap');
  private readonly navTooltip = viewChild<ElementRef<HTMLElement>>('navTooltip');
  private nextHintTimer: ReturnType<typeof setTimeout> | null = null;
  private nextHintFadeTimer: ReturnType<typeof setTimeout> | null = null;
  private tooltipReturnHost: HTMLElement | null = null;
  private lastStepIndex = 0;
  private lastSubStepIndex = 0;
  private lockedViewportWidth = 0;
  private lockedViewportHeight = 0;

  readonly i18n = inject(LocaleService);
  readonly money = inject(CurrencyService);

  constructor(readonly store: ConfiguratorStoreService) {
    this.lastStepIndex = store.currentStepIndex();
    this.lastSubStepIndex = store.subStepIndex();

    effect(() => {
      const index = this.store.currentStepIndex();
      const subStep = this.store.subStepIndex();
      this.dismissMobileNextHint(true);
      if (index === this.lastStepIndex && subStep === this.lastSubStepIndex) return;
      this.lastStepIndex = index;
      this.lastSubStepIndex = subStep;
      this.resetBodyScroll();
    });

    effect(() => {
      if (!this.store.submitResult()) return;
      this.resetBodyScroll();
    });

    effect(() => {
      this.store.canContinueForward();
      this.store.isCurrentStepValid();
      this.store.isSubmissionValid();
      this.dismissMobileNextHint(true);
    });

    this.destroyRef.onDestroy(() => {
      this.dismissMobileNextHint(true);
    });

    if (isPlatformBrowser(this.platformId)) {
      this.syncStableViewportHeight();
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const onResize = () => this.syncStableViewportHeight();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    });
  }

  private resetBodyScroll(): void {
    queueMicrotask(() => {
      requestAnimationFrame(() => {
        const body = this.configuratorBody()?.nativeElement;
        if (body) {
          body.scrollTop = 0;
        }
      });
    });
  }







  get isFinalStep(): boolean {



    return this.store.currentStep().id === 'contact';



  }







  get showBack(): boolean {
    return this.store.currentStepIndex() > 0 || this.store.subStepIndex() > 0;
  }

  get showFooterNext(): boolean {
    return !this.isFinalStep && !this.store.managesOwnAdvance();
  }







  get showSidebarPrice(): boolean {
    return !this.store.submitResult() && !!this.store.mainProduct();
  }

  get showInlinePrice(): boolean {
    return this.showSidebarPrice && !!this.store.priceBreakdown();
  }

  get showIntroPricing(): boolean {
    const intro = this.store.priceBreakdown()?.total;
    const original = this.store.originalPriceTotal();
    return intro != null && original != null && original > intro;
  }







  @HostListener('focusin', ['$event'])
  onWizardFieldFocus(event: FocusEvent): void {
    if (!this.isMobileEntry()) return;
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) {
      target.enterKeyHint = 'enter';
      return;
    }
    if (!this.isSingleLineField(target)) return;
    target.enterKeyHint = this.findNextTextField(target) || !this.isFinalStep ? 'next' : 'done';
  }

  @HostListener('keydown', ['$event'])
  onWizardKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) {
      return;
    }
    if (event.target instanceof HTMLTextAreaElement) return;
    if (!this.isMobileEntry() || this.store.submitResult()) return;
    if (!this.isSingleLineField(event.target)) return;

    const nextField = this.findNextTextField(event.target);
    if (nextField) {
      event.preventDefault();
      nextField.focus();
      return;
    }

    event.preventDefault();

    if (this.isFinalStep) {
      if (this.store.isSubmissionValid() && !this.store.isSubmitting()) {
        this.submitContact();
        return;
      }
      this.store.contactForm.markAllAsTouched();
      this.showMobileNextHint();
      return;
    }

    if (!this.store.canContinueForward()) {
      this.store.markCurrentStepTouched();
      this.showMobileNextHint();
      return;
    }

    this.goNext();
  }

  goNext(): void {
    this.dismissMobileNextHint(true);
    this.store.continueForward();
  }

  private isMobileEntry(): boolean {
    return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  private isSingleLineField(target: EventTarget | null): target is HTMLInputElement {
    if (!(target instanceof HTMLInputElement)) return false;
    return !['button', 'submit', 'checkbox', 'radio', 'file', 'range', 'color', 'hidden'].includes(target.type);
  }

  /** Next text field on the current screen. Textareas count as a destination, not as an Enter source. */
  private findNextTextField(current: HTMLInputElement): HTMLInputElement | HTMLTextAreaElement | null {
    const scope =
      current.closest('form, .flow-step, .step') ??
      this.configuratorBody()?.nativeElement ??
      this.host.nativeElement;
    const fields = Array.from(scope.querySelectorAll('input, textarea')).filter(
      (field): field is HTMLInputElement | HTMLTextAreaElement => this.isTextField(field),
    );
    const index = fields.indexOf(current);
    if (index < 0 || index >= fields.length - 1) return null;
    return fields[index + 1] ?? null;
  }

  private isTextField(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
    if (target instanceof HTMLTextAreaElement) return this.isVisibleField(target);
    if (!this.isSingleLineField(target)) return false;
    return this.isVisibleField(target);
  }

  private isVisibleField(field: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (field.disabled || field.hidden || field.tabIndex < 0) return false;
    if (field.getAttribute('aria-hidden') === 'true') return false;
    return field.getClientRects().length > 0;
  }

  onNextWrapClick(): void {
    const blocked = this.isFinalStep
      ? !this.store.isSubmissionValid()
      : !this.store.canContinueForward();
    if (!blocked) return;

    this.store.markCurrentStepTouched();
    if (this.isCenteredHintViewport()) {
      this.showMobileNextHint();
    }
  }

  onNextHintEnter(): void {
    if (!this.isCenteredHintViewport() || !this.isHoverDevice()) return;
    const blocked = this.isFinalStep
      ? !this.store.isSubmissionValid()
      : !this.store.canContinueForward();
    if (!blocked) return;
    this.store.markCurrentStepTouched();
    this.showMobileNextHint();
  }

  onNextHintLeave(): void {
    if (!this.isCenteredHintViewport() || !this.isHoverDevice()) return;
    this.hideMobileNextHint();
  }

  private showMobileNextHint(): void {
    this.clearNextHintTimer();

    requestAnimationFrame(() => {
      if (!this.applyMobileTooltipPosition()) {
        return;
      }

      if (!this.nextHintVisible()) {
        requestAnimationFrame(() => this.nextHintVisible.set(true));
      }

      this.nextHintTimer = setTimeout(() => this.hideMobileNextHint(), 3000);
    });
  }

  private hideMobileNextHint(): void {
    if (!this.nextHintVisible()) {
      this.clearMobileTooltipPosition();
      this.nextHintTimer = null;
      return;
    }

    this.nextHintVisible.set(false);
    this.nextHintTimer = null;
    this.nextHintFadeTimer = setTimeout(() => {
      this.clearMobileTooltipPosition();
      this.nextHintFadeTimer = null;
    }, ConfiguratorComponent.MOBILE_HINT_FADE_MS);
  }

  private dismissMobileNextHint(immediate = false): void {
    this.clearNextHintTimer();
    this.nextHintVisible.set(false);

    if (immediate) {
      this.clearMobileTooltipPosition();
      return;
    }

    this.nextHintFadeTimer = setTimeout(() => {
      this.clearMobileTooltipPosition();
      this.nextHintFadeTimer = null;
    }, ConfiguratorComponent.MOBILE_HINT_FADE_MS);
  }

  private clearNextHintTimer(): void {
    if (this.nextHintTimer !== null) {
      clearTimeout(this.nextHintTimer);
      this.nextHintTimer = null;
    }

    if (this.nextHintFadeTimer !== null) {
      clearTimeout(this.nextHintFadeTimer);
      this.nextHintFadeTimer = null;
    }
  }

  private applyMobileTooltipPosition(): boolean {
    if (!this.isCenteredHintViewport()) {
      return false;
    }

    const wrap = this.navNextWrap()?.nativeElement;
    const tooltip = this.navTooltip()?.nativeElement;
    if (!wrap || !tooltip) {
      return false;
    }

    if (tooltip.parentElement !== document.body) {
      this.tooltipReturnHost = wrap;
      document.body.appendChild(tooltip);
    }

    const nav = wrap.closest('.configurator__nav');
    const rect = (nav instanceof HTMLElement ? nav : wrap).getBoundingClientRect();
    const gap = 8;
    tooltip.style.setProperty('position', 'fixed');
    tooltip.style.setProperty('left', '50%');
    tooltip.style.setProperty('right', 'auto');
    tooltip.style.setProperty('top', `${Math.max(8, rect.top - gap)}px`);
    tooltip.style.setProperty('bottom', 'auto');
    tooltip.style.setProperty('transform', 'translate(-50%, -100%)');
    tooltip.style.setProperty('z-index', '1000');
    return true;
  }

  private clearMobileTooltipPosition(): void {
    this.restoreMobileTooltip();

    const tooltip = this.navTooltip()?.nativeElement;
    if (!tooltip) {
      return;
    }

    tooltip.style.removeProperty('position');
    tooltip.style.removeProperty('left');
    tooltip.style.removeProperty('right');
    tooltip.style.removeProperty('top');
    tooltip.style.removeProperty('bottom');
    tooltip.style.removeProperty('transform');
    tooltip.style.removeProperty('z-index');
  }

  private restoreMobileTooltip(): void {
    const tooltip = this.navTooltip()?.nativeElement;
    if (!tooltip || !this.tooltipReturnHost) {
      return;
    }

    if (tooltip.parentElement === document.body) {
      this.tooltipReturnHost.appendChild(tooltip);
    }

    this.tooltipReturnHost = null;
  }

  private isCenteredHintViewport(): boolean {
    return window.matchMedia(`(max-width: ${ConfiguratorComponent.NO_PRICE_SIDEBAR_MAX_WIDTH}px)`).matches;
  }

  private isHoverDevice(): boolean {
    return window.matchMedia('(hover: hover)').matches;
  }

  private syncStableViewportHeight(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const widthChanged = Math.abs(width - this.lockedViewportWidth) > ConfiguratorComponent.VIEWPORT_LOCK_WIDTH_DELTA;
    const heightChangedALot =
      Math.abs(height - this.lockedViewportHeight) > ConfiguratorComponent.VIEWPORT_LOCK_HEIGHT_DELTA;
    if (this.lockedViewportHeight && !widthChanged && !heightChangedALot) {
      return;
    }

    this.lockedViewportWidth = width;
    this.lockedViewportHeight = height;
    const host = this.host.nativeElement;
    host.style.setProperty('--configurator-stable-vh', `${height}px`);
    host.classList.toggle('configurator-host--short', height <= 840);
    host.classList.toggle('configurator-host--shorter', height <= 720);
  }

  onNextButtonClick(event: Event): void {
    if (this.store.canContinueForward()) {
      event.stopPropagation();
      this.goNext();
    }
  }

  onSubmitButtonClick(event: Event): void {
    if (this.store.isSubmissionValid() && !this.store.isSubmitting()) {
      event.stopPropagation();
      this.submitContact();
    }
  }







  goBack(): void {
    this.store.goBack();
  }

  submitContact(): void {
    if (this.store.isSubmitting() || this.store.submitResult()) return;
    if (!this.store.isSubmissionValid()) {
      this.store.noteValidationFailed();
      this.store.contactForm.markAllAsTouched();
      return;
    }
    void this.store.submit();
  }
}



