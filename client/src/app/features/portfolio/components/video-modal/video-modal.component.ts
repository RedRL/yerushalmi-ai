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
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { initialPlaybackState, notePlayback, type PlaybackState } from '../../../../core/analytics/playback-progress';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { AudioPlayerComponent } from '../../../../shared/components/audio-player/audio-player.component';
import { youtubeIdFor, type PortfolioVideo } from '../../../../shared/models/portfolio-video.model';
import {
  bindYouTubePlayer,
  buildYouTubeEmbedUrl,
  disableYouTubeCaptions,
  parseYouTubePlayback,
  requestYouTubePlayback,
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
  readonly section = input('gallery');
  readonly closed = output<void>();
  readonly i18n = inject(LocaleService);
  private readonly analytics = inject(AnalyticsService);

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
  private readonly onFullscreenChange = (): void => this.ensureFullscreenCentering();
  private readonly onViewportChange = (): void => this.ensureFullscreenCentering();
  private playback: PlaybackState = initialPlaybackState();
  private playbackSample = { currentTime: 0, duration: 0, playerState: -1 };
  private playbackTimer = 0;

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
    // Force LTR for the whole modal lifetime — waiting for fullscreenchange is
    // too late on many phones (iframe already laid out against the RTL edge).
    this.forceDocumentLtr();
    window.addEventListener('message', this.onPlayerMessage);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
    window.addEventListener('orientationchange', this.onViewportChange);
    window.addEventListener('resize', this.onViewportChange);
    queueMicrotask(() => this.dialogRef()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onPlayerMessage);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
    window.removeEventListener('orientationchange', this.onViewportChange);
    window.removeEventListener('resize', this.onViewportChange);
    window.clearInterval(this.playbackTimer);
    this.restoreDocumentDirection();
    this.unlockBodyScroll();
    this.restoreFocusWithoutScroll();
  }

  onYouTubeLoad(): void {
    const iframe = this.youtubeFrame()?.nativeElement;
    bindYouTubePlayer(iframe);
    disableYouTubeCaptions(iframe);
    window.clearInterval(this.playbackTimer);
    this.playbackTimer = window.setInterval(() => requestYouTubePlayback(iframe), 1000);
  }

  private onYouTubeMessage(event: MessageEvent): void {
    if (event.source !== this.youtubeFrame()?.nativeElement?.contentWindow) return;
    if (typeof event.data !== 'string' || !event.data.includes('info')) return;
    disableYouTubeCaptions(this.youtubeFrame()?.nativeElement);
    const info = parseYouTubePlayback(event.data);
    if (!info) return;
    if (info.currentTime !== undefined) this.playbackSample.currentTime = info.currentTime;
    if (info.duration !== undefined) this.playbackSample.duration = info.duration;
    if (info.playerState !== undefined) this.playbackSample.playerState = info.playerState;
    const result = notePlayback(this.playback, {
      currentTime: this.playbackSample.currentTime,
      duration: this.playbackSample.duration,
      playing: this.playbackSample.playerState === 1,
      ended: this.playbackSample.playerState === 0,
    });
    this.playback = result.state;
    const youtubeId = youtubeIdFor(this.video(), this.i18n.isEnglish());
    for (const signal of result.signals) {
      const name = signal === 'start' ? 'video_start' : signal === 'complete' ? 'video_complete' : 'video_progress';
      this.analytics.track(name, {
        content_id: this.video().id,
        youtube_id: youtubeId,
        section: this.section(),
        kind: this.video().kind ?? 'video',
        page_section: 'portfolio',
        ...(typeof signal === 'number' ? { progress_percent: signal } : {}),
      });
    }
  }

  /**
   * RTL pages pin YouTube iframe fullscreen to the physical right in landscape.
   * Keep <html dir="ltr"> while the modal is open so fullscreen opens centered.
   */
  private forceDocumentLtr(): void {
    const html = document.documentElement;
    if (this.savedDocumentDir === null) {
      this.savedDocumentDir = html.getAttribute('dir') || 'rtl';
    }
    if (html.getAttribute('dir') !== 'ltr') {
      html.setAttribute('dir', 'ltr');
    }
    html.classList.add('video-modal-open');
  }

  private ensureFullscreenCentering(): void {
    this.forceDocumentLtr();
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const fullscreenEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    const iframe = this.youtubeFrame()?.nativeElement ?? null;
    if (!fullscreenEl || !iframe) return;
    if (fullscreenEl !== iframe && !iframe.contains(fullscreenEl) && fullscreenEl !== this.hostRef.nativeElement) {
      return;
    }
    // Re-assert physical centering after rotate / fullscreen settle.
    iframe.style.setProperty('inset', '0');
    iframe.style.setProperty('left', '0');
    iframe.style.setProperty('right', '0');
    iframe.style.setProperty('top', '0');
    iframe.style.setProperty('bottom', '0');
    iframe.style.setProperty('margin', 'auto');
    iframe.style.setProperty('transform', 'none');
  }

  private restoreDocumentDirection(): void {
    document.documentElement.classList.remove('video-modal-open');
    if (this.savedDocumentDir === null) return;
    document.documentElement.setAttribute('dir', this.savedDocumentDir);
    this.savedDocumentDir = null;
    const iframe = this.youtubeFrame()?.nativeElement;
    if (!iframe) return;
    iframe.style.removeProperty('inset');
    iframe.style.removeProperty('left');
    iframe.style.removeProperty('right');
    iframe.style.removeProperty('top');
    iframe.style.removeProperty('bottom');
    iframe.style.removeProperty('margin');
    iframe.style.removeProperty('transform');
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
