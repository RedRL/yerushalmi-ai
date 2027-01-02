import { couponDiscountAmount, resolveCoupon } from '../../core/config/coupon.config';
import premium from '../../../../../server/src/journey/premium.json';
import { NgTemplateOutlet } from '@angular/common';
import { PRODUCT_VISUALS } from '../configurator/experience/experience.config';
import { findPackage } from '../../core/config/packages.config';
import { Router } from '@angular/router';
import { OCCASION_OPTIONS, OccasionOption } from '../../core/config/occasion.config';
import { EventDate } from './date';
import counts from '../../../../../server/src/journey/quantities.json';
import {
  Component,
  inject,
  signal,
  viewChild,
  afterNextRender,
  afterEveryRender,
  HostListener,
  ElementRef,
  Injectable,
  DestroyRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CONFIGURATOR_EXPERIENCE_MODE } from '../configurator/experience/experience-mode';
import { PricingCalculatorService } from '../../core/services/pricing-calculator.service';
import { scrollToConfigurator, stopAnimatedScroll } from '../../shared/utils/scroll-to.util';
import { SectionHeadingComponent } from '../../shared/components/section-heading/section-heading.component';
import { api, Limits, PackageChoice, Product, validEmail, View } from './common';

// Transfer the viewport anchor in memory only, never via URL or navigation history.
@Injectable({ providedIn: 'root' })
class InquiryTransfer {
  pending?: ReturnType<ConfiguratorComponent['snapshot']>;
}

@Component({
  selector: 'app-configurator',
  imports: [EventDate, FormsModule, NgTemplateOutlet, SectionHeadingComponent],
  templateUrl: './inquiry.html',
  styleUrl: './journey.scss',
})
export class ConfiguratorComponent extends View {
  get photoLimits() {
    return this.product === 'premium' ? premium.photos : counts.medium;
  }
  occasions = OCCASION_OPTIONS;

  visuals = { ...PRODUCT_VISUALS, premium: { image: '/configurator/video-still-16x9.jpg' } };
  price(p: Product) {
    return this.currency.format(p === 'premium' ? premium.sale : findPackage(p).introPrice);
  }
  choice = inject(PackageChoice);
  pricing = inject(PricingCalculatorService);
  experience = inject(CONFIGURATOR_EXPERIENCE_MODE, { optional: true }) ?? 'clips';
  products: Product[] = ['song_only', 'video_existing_song', 'video_new_song', 'premium'];
  date = '';
  flexible = false;
  selectedOccasion = this.experience === 'weddings' ? 'wedding' : '';
  occasion = this.experience === 'weddings' ? 'wedding' : '';
  name = '';
  phone = '';
  email = '';
  description = '';
  coupon = '';
  couponApplied = false;
  couponError = false;
  consent = false;
  lastKey?: { hash: string; request: string; eventId: string };
  started = false;
  inquiryStarted = false;
  busy = signal(false);
  error = signal('');
  result = signal<{
    reference: string;
    total: number;
    limits: Limits | null;
    created: boolean;
    product: Product;
  } | null>(null);
  private readonly router = inject(Router);
  private readonly transfer = inject(InquiryTransfer);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly destroy = inject(DestroyRef);
  notesOpen = false;
  customOccasion = '';

  snapshot(anchor?: HTMLElement) {
    const {
      date,
      flexible,
      name,
      phone,
      email,
      description,
      coupon,
      couponApplied,
      consent,
      started,
      selectedOccasion,
      occasion,
      customOccasion,
    } = this;
    return {
      product: this.product!,
      fields: {
        date,
        flexible,
        name,
        phone,
        email,
        description,
        coupon,
        couponApplied,
        consent,
        started,
        inquiryStarted: this.inquiryStarted,
        selectedOccasion,
        occasion,
        customOccasion,
      },
      notesOpen: !!this.host.nativeElement.querySelector<HTMLDetailsElement>(
        'details:not(.occasion-menu)',
      )?.open,
      dateText: this.datePicker()?.eventDateText(),
      top: anchor?.getBoundingClientRect().top ?? 0,
    };
  }

  private readonly draftKey = 'yerushalmi.inquiry.v1';
  private lastDraft = '';
  storageFailed = false;

  @HostListener('window:pagehide')
  persistDraft() {
    if (!this.product || this.result()) return;
    try {
      const saved = JSON.stringify({
        ...this.snapshot(),
        experience: this.experience,
      });
      if (saved !== this.lastDraft) {
        localStorage.setItem(this.draftKey, saved);
        this.lastDraft = saved;
      }
    } catch {
      this.storageFailed = true;
    }
  }

  private restoreDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.draftKey) || 'null');
      if (!saved || !this.products.includes(saved.product) || !saved.fields) return;
      const defaults = this.snapshot().fields;
      for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
        if (key === 'started' || key === 'inquiryStarted' || typeof saved.fields[key] !== typeof defaults[key]) continue;
        if (saved.experience !== this.experience && (key === 'occasion' || key === 'selectedOccasion'))
          continue;
        Object.assign(this, { [key]: saved.fields[key] });
      }
      this.notesOpen = saved.notesOpen === true;
      this.choice.beginWithPackage(saved.product);
      this.started = true;
      this.inquiryStarted =
        saved.fields.inquiryStarted === true ||
        !!(
          saved.fields.name ||
          saved.fields.phone ||
          saved.fields.email ||
          saved.fields.description ||
          saved.fields.occasion
        );
      this.analytics.track('configurator_entry', {
        experience: this.experience,
        product_id: saved.product,
        resumed: true,
      });
      afterNextRender(() => {
        const picker = this.datePicker();
        if (picker && !picker.mobile() && typeof saved.dateText === 'string')
          picker.eventDateText.set(saved.dateText);
      });
    } catch {
      this.storageFailed = true;
    }
  }

  constructor() {
    super();
    afterEveryRender(() => this.persistDraft());
    const draft = this.transfer.pending;
    if (!draft || (draft.fields.selectedOccasion === 'wedding') !== (this.experience === 'weddings')) {
      this.restoreDraft();
      return;
    }
    this.transfer.pending = undefined;
    Object.assign(this, draft.fields);
    this.notesOpen = draft.notesOpen;
    this.choice.beginWithPackage(draft.product);
    afterNextRender(() => {
      const picker = this.datePicker();
      if (picker && !picker.mobile() && draft.dateText !== undefined)
        picker.eventDateText.set(draft.dateText);
      const chip = this.host.nativeElement.querySelector<HTMLElement>(
        this.experience === 'weddings' ? '.occasion-menu summary' : '.occasions [aria-pressed="true"]',
      );
      if (!chip) return;
      chip.focus({ preventScroll: true });
      const align = () => {
        const dy = chip.getBoundingClientRect().top - draft.top;
        if (Math.abs(dy) > 0.5) window.scrollBy({ top: dy, behavior: 'instant' });
      };
      align();
      // Correct late layout changes, but never fight a user scrolling the page.
      const controller = new AbortController();
      const stop = () => controller.abort();
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
        window.addEventListener(event, stop, { signal: controller.signal, passive: true });
      let frames = 0;
      let stable = 0;
      let lastHeight = document.documentElement.scrollHeight;
      const check = () => {
        if (controller.signal.aborted) return;
        align();
        const height = document.documentElement.scrollHeight;
        stable = height === lastHeight ? stable + 1 : 0;
        lastHeight = height;
        if (++frames < 45 && stable < 8) requestAnimationFrame(check);
        else stop();
      };
      requestAnimationFrame(check);
      this.destroy.onDestroy(stop);
    });
  }

  async chooseOccasion(option: OccasionOption, anchor: HTMLElement) {
    if (this.selectedOccasion === 'other') this.customOccasion = this.occasion;
    this.selectedOccasion = option.id;
    this.occasion =
      option.id === 'other'
        ? this.customOccasion
        : option.id === 'wedding'
          ? 'wedding'
          : this.i.tx(option.label);
    const target = option.id === 'wedding' ? 'weddings' : 'clips';
    if (target === this.experience && target === 'weddings')
      anchor.closest('details')?.removeAttribute('open');
    if (target === this.experience || !this.product) return;
    const draft = this.snapshot(anchor);
    this.transfer.pending = draft;
    stopAnimatedScroll();
    const anchorTop = draft.top;
    const navigate = async () => {
      const y = window.scrollY;
      await this.router.navigate(['/', target], {
        replaceUrl: true,
        info: { keepInquiryPosition: true },
      });
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      await this.holdInquiryAnchor(anchorTop, target === 'weddings');
    };
    try {
      if (!anchor.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await navigate();
        return;
      }

      // Keep the layer outside the routed page so navigation cannot destroy it.
      const rect = anchor.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
      const layer = document.createElement('div');
      layer.className = 'occasion-wave occasion-wave--' + target;
      layer.setAttribute('aria-hidden', 'true');
      layer.style.setProperty('--origin', x + 'px ' + y + 'px');
      document.body.append(layer);
      const circle = (r: number) => 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)';
      try {
        const cover = layer.animate([{ clipPath: circle(0) }, { clipPath: circle(radius) }], {
          duration: 260,
          easing: 'cubic-bezier(.32,0,.55,1)',
          fill: 'both',
        });
        await cover.finished;
        await navigate();
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        await layer.animate(
          [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(1.3)' },
          ],
          { duration: 290, easing: 'ease-out', fill: 'both' },
        ).finished;
      } finally {
        layer.remove();
      }
    } finally {
      // Child components may render just after the router resolves.
      requestAnimationFrame(() => {
        if (this.transfer.pending === draft) this.transfer.pending = undefined;
      });
    }
  }
  private holdInquiryAnchor(top: number, weddings: boolean) {
    return new Promise<void>((resolve) => {
      let frames = 0;
      let stable = 0;
      const tick = () => {
        const chip = document.querySelector<HTMLElement>(
          weddings
            ? '#configurator .occasion-menu summary'
            : '#configurator .occasions [aria-pressed="true"]',
        );
        if (chip) {
          const dy = chip.getBoundingClientRect().top - top;
          if (Math.abs(dy) > 0.5) window.scrollBy({ top: dy, behavior: 'instant' });
          stable = Math.abs(chip.getBoundingClientRect().top - top) <= 1 ? stable + 1 : 0;
        }
        if ((chip && stable >= 4) || ++frames >= 45) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  get product() {
    return this.choice.product();
  }
  // The editable text is a draft, never a submission requirement.
  editCoupon(value: string) {
    this.coupon = value;
    this.couponApplied = this.couponError = false;
  }
  get appliedCode() {
    return this.couponApplied ? resolveCoupon(this.coupon)?.code : undefined;
  }
  applyCoupon() {
    const code = resolveCoupon(this.coupon)?.code;
    this.couponError = !code;
    this.couponApplied = !!code;
    if (code) this.coupon = code;
  }
  removeCoupon() {
    this.editCoupon('');
  }
  get estimate() {
    const p = this.product;
    if (!p || p === 'premium') {
      const couponCode = this.appliedCode;
      const subtotal = premium.sale;
      return { total: subtotal - couponDiscountAmount(subtotal, couponCode), subtotal, couponCode };
    }
    return this.pricing.calculate({
      mainProduct: p,
      songLength: 'short',
      videoLength: 'short',
      videoSource: 'customer_photos',
      addons: [],
      couponCode: this.appliedCode,
    });
  }
  start() {
    if (this.started) return;
    this.started = true;
    this.analytics.track('configurator_entry', {
      experience: this.experience,
      ...(this.product ? { product_id: this.product } : {}),
      resumed: false,
    });
  }
  markInquiryStarted() {
    this.start();
    if (this.inquiryStarted) return;
    this.inquiryStarted = true;
    this.analytics.track('inquiry_started', {
      experience: this.experience,
      ...(this.product ? { product_id: this.product } : {}),
    });
  }
  select(p: Product) {
    this.start();
    this.choice.beginWithPackage(p);
    this.analytics.track('select_product', {
      product_id: p,
      entry: 'configurator_card',
    });
    this.markInquiryStarted();
  }
  readonly datePicker = viewChild(EventDate);
  get missingFields() {
    const fields: string[] = [];
    if (!this.occasion.trim()) fields.push(this.t('סוג האירוע', 'Occasion'));
    if (
      !this.flexible &&
      (!this.date || this.datePicker()?.error() || this.date < (this.datePicker()?.minEventDate() ?? ''))
    )
      fields.push(this.t('מועד מסירה מבוקש או סימון תאריך גמיש', 'Requested delivery date or flexible date'));
    if (!this.name.trim()) fields.push(this.t('שם', 'Name'));
    if (!this.phone.trim()) fields.push(this.t('טלפון', 'Phone'));
    if (!this.email.trim()) fields.push(this.t('מייל', 'Email'));
    if (!this.consent)
      fields.push(this.t('הסכמה ליצירת קשר ולתקנון', 'Consent to contact and acceptance of the terms'));
    return fields.join(', ');
  }
  get invalidPhone() {
    return (
      !!this.phone.trim() &&
      (!/^[+() 0-9-]+$/.test(this.phone.trim()) || this.phone.replace(/\D/g, '').length < 7)
    );
  }
  get invalidEmail() {
    return !!this.email.trim() && !validEmail(this.email);
  }
  get inquiryTip() {
    if (this.missingFields)
      return this.i.tf('validation.completeFields', { fields: this.missingFields });
    if (this.invalidPhone) return this.i.t('validation.phoneInvalid');
    if (this.invalidEmail) return this.i.t('validation.emailInvalid');
    return this.error();
  }
  get inquiryBlocked() {
    return !!this.missingFields || this.invalidPhone || this.invalidEmail;
  }
  private failureMessage(failure: unknown) {
    if (failure === 403)
      return this.t('הגישה לשליחת פנייה נחסמה (403). בדקו שאתם באתר המורשה.',
        'Submission blocked (403). Check the site address.');
    if (failure === 429)
      return this.t(
        'נשלחו פניות רבות בזמן קצר. נסו שוב בעוד כמה דקות.',
        'Too many requests. Try again in a few minutes.',
      );
    if (failure === 400 || failure === 422)
      return this.t(
        'השרת לא קיבל את פרטי הפנייה. בדקו את הפרטים ונסו שוב.',
        'The server rejected the inquiry details. Please review them and retry.',
      );
    if (typeof failure === 'number')
      return (
        this.t(
          'לא התקבל אישור מהשרת. נסו שוב בעוד רגע.',
          'No confirmation from the server. Please retry shortly.',
        ) +
        ' (' +
        failure +
        ')'
      );
    if (
      failure instanceof TypeError ||
      (failure instanceof DOMException && failure.name === 'TimeoutError')
    )
      return this.t(
        'לא התקבל מענה מהשרת. בדקו את החיבור ונסו שוב.',
        'No response from the server. Check your connection and retry.',
      );
    return this.t(
      'לא הצלחנו לאשר את השליחה. נסו שוב.',
      'We could not confirm your submission. Please retry.',
    );
  }
  async submit() {
    const product = this.product;
    if (!product || this.busy() || this.result()) return;
    this.markInquiryStarted();
    this.analytics.track('configurator_submit_attempt', {
      experience: this.experience,
      product_id: product,
    });
    if (this.inquiryBlocked) {
      this.analytics.track('configurator_validation_failed', {
        experience: this.experience,
        product_id: product,
      });
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const data = {
        experience: this.experience,
        product,
        occasion: this.occasion,
        date: this.flexible ? null : this.date,
        duration: 'medium',
        description: this.description,
        coupon: this.appliedCode ?? '',
        name: this.name,
        phone: this.phone,
        email: this.email,
        consent: this.consent,
      };
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data))),
        ),
      ).join('.');
      let request = this.lastKey?.hash === hash ? this.lastKey.request : (crypto.randomUUID() as string);
      let eventId =
        this.lastKey?.hash === hash && this.lastKey.eventId
          ? this.lastKey.eventId
          : (crypto.randomUUID() as string);
      let pendingRetry = this.lastKey?.hash === hash && !!this.lastKey.eventId;
      try {
        const saved = JSON.parse(sessionStorage.getItem('lead-key') || 'null');
        if (saved?.hash === hash) {
          request = saved.request;
          if (typeof saved.eventId === 'string' && saved.eventId) {
            eventId = saved.eventId;
            pendingRetry = true;
          }
        }
        sessionStorage.setItem('lead-key', JSON.stringify({ hash, request, eventId }));
      } catch {}
      this.lastKey = { hash, request, eventId };
      const r = await api<{ reference: string; total: number; limits: Limits | null; created: boolean }>(
        'inquiries',
        {
          ...data,
          request,
          language: this.i.locale(),
          attribution: this.analytics.leadRecord('/' + this.experience),
        },
      );
      this.result.set({ ...r, product });
      try {
        localStorage.removeItem(this.draftKey);
        sessionStorage.removeItem('lead-key');
      } catch {
        this.storageFailed = true;
      }
      if (r.created || pendingRetry)
        this.analytics.track(
          'generate_lead',
          {
            experience: this.experience,
            product_id: product,
            quoted_price_ils: r.total,
            has_video: product !== 'song_only',
            coupon_applied: !!data.coupon,
          },
          { eventId },
        );
      setTimeout(() => {
        scrollToConfigurator();
        document.getElementById('received')?.focus({ preventScroll: true });
      });
    } catch (failure) {
      if (this.result()) return;
      this.error.set(this.failureMessage(failure));
      this.analytics.track('lead_submit_failed');
    } finally {
      this.busy.set(false);
    }
  }
}
