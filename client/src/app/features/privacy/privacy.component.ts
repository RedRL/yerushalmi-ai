import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { HeaderComponent } from '../../shared/components/header/header.component';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { CONTACT_EMAIL_CONFIG, SITE_CONFIG, WHATSAPP_CONFIG } from '../../core/config/site.config';
import { LocaleService } from '../../core/i18n/locale.service';
import type { L10nText } from '../../core/i18n/locale.types';
import { EmailComposeDirective } from '../../shared/directives/email-compose.directive';
import { resetPageScrollPosition } from '../../shared/utils/scroll-restoration.util';
import { fillTerms, parseStrong } from '../terms/terms.content';
import { PRIVACY_CONTENT } from './privacy.content';

interface PrivacySegment {
  kind: 'text' | 'strong' | 'email' | 'link';
  text: string;
  href?: string;
}

interface PrivacySectionView {
  title: string;
  paragraphs: PrivacySegment[][];
  bullets: PrivacySegment[][];
}

const EMAIL_TOKEN = /(\{email\})/g;
const LINK_TOKEN = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;

@Component({
  selector: 'app-privacy',
  imports: [RouterLink, NgTemplateOutlet, HeaderComponent, FooterComponent, EmailComposeDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './privacy.component.html',
  styleUrls: ['../terms/terms.component.scss', './privacy.component.scss'],
  host: {
    '[class.terms-page--weddings]': 'isWeddings()',
  },
})
export class PrivacyComponent {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(LocaleService);

  readonly content = PRIVACY_CONTENT;
  readonly brandName = SITE_CONFIG.brandName;
  readonly contactEmail = CONTACT_EMAIL_CONFIG.address;
  readonly contactMailto = CONTACT_EMAIL_CONFIG.mailtoUrl;
  readonly contactPhone = WHATSAPP_CONFIG.localPhone;

  private readonly path = signal(this.currentPath());
  readonly isWeddings = computed(() => this.path().startsWith('/weddings'));
  readonly homePath = computed(() => (this.isWeddings() ? '/weddings' : '/clips'));

  readonly intro = computed(() => this.segments(this.content.intro));

  readonly sections = computed<readonly PrivacySectionView[]>(() =>
    this.content.sections.map((section) => ({
      title: fillTerms(this.i18n.tx(section.title), { brand: this.brandName }),
      paragraphs: (section.paragraphs ?? []).map((paragraph) => this.segments(paragraph)),
      bullets: (section.bullets ?? []).map((bullet) => this.segments(bullet)),
    })),
  );

  constructor() {
    this.syncWeddingsTheme(this.isWeddings());

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.path.set(this.currentPath());
        this.syncWeddingsTheme(this.isWeddings());
      });

    this.destroyRef.onDestroy(() => {
      this.document.documentElement.classList.remove('weddings-theme');
    });
  }

  goHome(event: Event): void {
    if (!window.matchMedia('(max-width: 1023px)').matches) return;

    event.preventDefault();
    const home = this.homePath();
    resetPageScrollPosition(home);
    void this.router.navigateByUrl(home);
  }

  private currentPath(): string {
    return this.router.url.split('?')[0].split('#')[0];
  }

  private syncWeddingsTheme(enabled: boolean): void {
    this.document.documentElement.classList.toggle('weddings-theme', enabled);
  }

  private segments(value: L10nText): PrivacySegment[] {
    const filled = fillTerms(this.i18n.tx(value), { brand: this.brandName }).replaceAll('{phone}', this.contactPhone);

    return filled
      .split(EMAIL_TOKEN)
      .filter((part) => part.length > 0)
      .flatMap((part): PrivacySegment[] => (part === '{email}' ? [{ kind: 'email', text: this.contactEmail }] : this.linkSegments(part)));
  }

  private linkSegments(part: string): PrivacySegment[] {
    const segments: PrivacySegment[] = [];
    let cursor = 0;
    for (const match of part.matchAll(LINK_TOKEN)) {
      const index = match.index ?? 0;
      if (index > cursor) segments.push(...this.strongSegments(part.slice(cursor, index)));
      segments.push({ kind: 'link', text: match[1], href: match[2] });
      cursor = index + match[0].length;
    }
    if (cursor < part.length) segments.push(...this.strongSegments(part.slice(cursor)));
    return segments;
  }

  private strongSegments(part: string): PrivacySegment[] {
    return parseStrong(part).map((segment): PrivacySegment => ({
      kind: segment.strong ? 'strong' : 'text',
      text: segment.text,
    }));
  }
}
