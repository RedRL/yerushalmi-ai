import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { AudioPlayerComponent } from '../../../../shared/components/audio-player/audio-player.component';
import { youtubeIdFor, type PortfolioVideo } from '../../../../shared/models/portfolio-video.model';
import {
  bindYouTubePlayer,
  buildYouTubeEmbedUrl,
  disableYouTubeCaptions,
} from '../../../../shared/utils/youtube-embed.util';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

@Component({
  selector: 'app-video-modal',
  imports: [AudioPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './video-modal.component.html',
  styleUrl: './video-modal.component.scss',
})
export class VideoModalComponent implements OnInit, OnDestroy {
  readonly video = input.required<PortfolioVideo>();
  readonly closed = output<void>();
  readonly i18n = inject(LocaleService);

  readonly title = computed(() =>
    this.i18n.isEnglish() ? this.video().titleEn : this.video().titleHe,
  );
  readonly tags = computed(() =>
    this.i18n.isEnglish() ? this.video().tagsEn : this.video().tagsHe,
  );

  private readonly hostRef: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialogRef = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly youtubeFrame = viewChild<ElementRef<HTMLIFrameElement>>('youtubeFrame');
  private previouslyFocusedElement: HTMLElement | null = null;
  private lockedScrollY = 0;
  private savedDocumentDir: string | null = null;
  private readonly onPlayerMessage = (event: MessageEvent): void => this.onYouTubeMessage(event);
  private readonly onFullscreenChange = (): void => this.syncFullscreenDirection();

  readonly isSong = computed(() => this.video().kind === 'song');
  readonly audioSrc = computed(() => {
    const audioUrl = this.video().audioUrl;
    return audioUrl ? encodeURI(audioUrl) : '';
  });

  readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const youtubeId = youtubeIdFor(this.video(), this.i18n.isEnglish());
    if (!youtubeId) return null;

    return this.sanitizer.bypassSecurityTrustResourceUrl(
      buildYouTubeEmbedUrl(youtubeId, {
        autoplay: true,
        origin: window.location.origin,
      }),
    );
  });

  readonly backdropUrl = computed(() => {
    const youtubeId = youtubeIdFor(this.video(), this.i18n.isEnglish());
    return youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg` : '';
  });

  ngOnInit(): void {
    this.lockedScrollY = window.scrollY;
    this.previouslyFocusedElement = document.activeElement as HTMLElement | null;
    this.lockBodyScroll();
    window.addEventListener('message', this.onPlayerMessage);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
    queueMicrotask(() => this.dialogRef()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onPlayerMessage);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
    this.restoreDocumentDirection();
    this.unlockBodyScroll();
    this.restoreFocusWithoutScroll();
  }

  onYouTubeLoad(): void {
    const iframe = this.youtubeFrame()?.nativeElement;
    bindYouTubePlayer(iframe);
    disableYouTubeCaptions(iframe);
  }

  private onYouTubeMessage(event: MessageEvent): void {
    if (event.source !== this.youtubeFrame()?.nativeElement?.contentWindow) return;
    if (typeof event.data !== 'string' || !event.data.includes('info')) return;
    disableYouTubeCaptions(this.youtubeFrame()?.nativeElement);
  }

  /**
   * RTL pages can pin YouTube's native fullscreen to the physical right in
   * landscape. Force LTR on <html> while fullscreen, then restore.
   */
  private syncFullscreenDirection(): void {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const fullscreenEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    const iframe = this.youtubeFrame()?.nativeElement ?? null;
    const isOurPlayer =
      !!fullscreenEl &&
      !!iframe &&
      (fullscreenEl === iframe ||
        fullscreenEl === this.hostRef.nativeElement ||
        this.hostRef.nativeElement.contains(fullscreenEl));

    if (isOurPlayer) {
      if (this.savedDocumentDir === null) {
        this.savedDocumentDir = document.documentElement.getAttribute('dir') || 'rtl';
        document.documentElement.setAttribute('dir', 'ltr');
      }
      return;
    }

    this.restoreDocumentDirection();
  }

  private restoreDocumentDirection(): void {
    if (this.savedDocumentDir === null) return;
    document.documentElement.setAttribute('dir', this.savedDocumentDir);
    this.savedDocumentDir = null;
  }

  private lockBodyScroll(): void {
    document.body.classList.add('scroll-locked');
    document.body.style.top = `-${this.lockedScrollY}px`;
  }

  private unlockBodyScroll(): void {
    const scrollY = this.lockedScrollY;
    document.body.classList.remove('scroll-locked');
    document.body.style.removeProperty('top');
    window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
  }

  private restoreFocusWithoutScroll(): void {
    const element = this.previouslyFocusedElement;
    if (!element?.focus) return;

    try {
      element.focus({ preventScroll: true });
    } catch {
      element.focus();
    }
  }

  close(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusable = this.hostRef.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
