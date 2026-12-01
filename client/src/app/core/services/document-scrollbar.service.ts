import { isPlatformBrowser } from '@angular/common';
import { Injectable, NgZone, PLATFORM_ID, inject, signal } from '@angular/core';

/**
 * Hides the native document scrollbar (so heroes can be true edge-to-edge) and
 * drives a fixed overlay thumb that paints on top of the page content.
 *
 * The overlay stays hidden until the user scrolls once — first paint often has
 * an understated scrollHeight on mobile, which would otherwise show a near-full
 * thumb until layout settles.
 */
@Injectable({ providedIn: 'root' })
export class DocumentScrollbarService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);

  readonly visible = signal(false);
  readonly thumbHeightPx = signal(48);
  readonly thumbOffsetPx = signal(0);

  private frameId: number | null = null;
  private started = false;
  private revealedByScroll = false;
  private dragging = false;
  private dragPointerId: number | null = null;
  private dragOffsetY = 0;

  start(): void {
    if (this.started || !isPlatformBrowser(this.platformId)) return;
    this.started = true;
    this.revealedByScroll = false;
    this.visible.set(false);

    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onResize, { passive: true });
      this.syncScrollbarWidthVar();
      this.scheduleSync();
    });
  }

  stop(): void {
    if (!this.started || !isPlatformBrowser(this.platformId)) return;
    this.started = false;
    this.revealedByScroll = false;
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.visible.set(false);
    document.documentElement.style.removeProperty('--detected-scrollbar-width');
  }

  onThumbPointerDown(event: PointerEvent, thumb: HTMLElement, rail: HTMLElement): void {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    this.dragging = true;
    this.dragPointerId = event.pointerId;
    thumb.setPointerCapture(event.pointerId);
    const thumbRect = thumb.getBoundingClientRect();
    this.dragOffsetY = event.clientY - thumbRect.top;
    thumb.classList.add('document-scrollbar__thumb--dragging');
    rail.classList.add('document-scrollbar--dragging');
  }

  onThumbPointerMove(event: PointerEvent, rail: HTMLElement): void {
    if (!this.dragging || event.pointerId !== this.dragPointerId) return;
    event.preventDefault();
    const railRect = rail.getBoundingClientRect();
    const thumbHeight = this.thumbHeightPx();
    const maxOffset = Math.max(railRect.height - thumbHeight, 0);
    const nextOffset = Math.min(Math.max(event.clientY - railRect.top - this.dragOffsetY, 0), maxOffset);
    const metrics = this.metrics();
    if (metrics.scrollable <= 0 || maxOffset <= 0) return;
    const ratio = nextOffset / maxOffset;
    document.documentElement.scrollTop = ratio * metrics.scrollable;
    document.body.scrollTop = ratio * metrics.scrollable;
    this.zone.run(() => this.syncFromDom());
  }

  onThumbPointerUp(event: PointerEvent, thumb: HTMLElement, rail: HTMLElement): void {
    if (event.pointerId !== this.dragPointerId) return;
    this.dragging = false;
    this.dragPointerId = null;
    try {
      thumb.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
    thumb.classList.remove('document-scrollbar__thumb--dragging');
    rail.classList.remove('document-scrollbar--dragging');
  }

  onRailPointerDown(event: PointerEvent, rail: HTMLElement): void {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement | null)?.closest?.('.document-scrollbar__thumb')) return;
    event.preventDefault();
    const railRect = rail.getBoundingClientRect();
    const thumbHeight = this.thumbHeightPx();
    const maxOffset = Math.max(railRect.height - thumbHeight, 0);
    const nextOffset = Math.min(Math.max(event.clientY - railRect.top - thumbHeight / 2, 0), maxOffset);
    const metrics = this.metrics();
    if (metrics.scrollable <= 0 || maxOffset <= 0) return;
    const ratio = nextOffset / maxOffset;
    document.documentElement.scrollTop = ratio * metrics.scrollable;
    document.body.scrollTop = ratio * metrics.scrollable;
    this.zone.run(() => this.syncFromDom());
  }

  private readonly onScroll = (): void => {
    if (!this.revealedByScroll) {
      this.revealedByScroll = true;
    }
    this.scheduleSync();
  };

  private readonly onResize = (): void => {
    this.syncScrollbarWidthVar();
    this.scheduleSync();
  };

  /** Track any remaining native scrollbar lane for full-bleed heroes. */
  private syncScrollbarWidthVar(): void {
    const width = Math.max(window.innerWidth - document.documentElement.clientWidth, 0);
    document.documentElement.style.setProperty('--detected-scrollbar-width', `${width}px`);
  }

  private scheduleSync(): void {
    if (this.frameId !== null) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = null;
      this.zone.run(() => this.syncFromDom());
    });
  }

  private syncFromDom(): void {
    if (document.body.classList.contains('scroll-locked')) {
      this.visible.set(false);
      return;
    }

    const { clientHeight, scrollHeight, scrollTop, scrollable } = this.metrics();
    const canScroll = scrollable > 1;
    this.visible.set(canScroll && this.revealedByScroll);
    if (!canScroll) {
      this.thumbHeightPx.set(clientHeight);
      this.thumbOffsetPx.set(0);
      return;
    }

    const thumbHeight = Math.max(48, Math.round((clientHeight / scrollHeight) * clientHeight));
    const maxOffset = Math.max(clientHeight - thumbHeight, 0);
    const offset = Math.round((scrollTop / scrollable) * maxOffset);
    this.thumbHeightPx.set(thumbHeight);
    this.thumbOffsetPx.set(offset);
  }

  private metrics(): {
    clientHeight: number;
    scrollHeight: number;
    scrollTop: number;
    scrollable: number;
  } {
    const doc = document.documentElement;
    const clientHeight = doc.clientHeight;
    const scrollHeight = Math.max(doc.scrollHeight, document.body.scrollHeight);
    const scrollTop = doc.scrollTop || document.body.scrollTop;
    return {
      clientHeight,
      scrollHeight,
      scrollTop,
      scrollable: Math.max(scrollHeight - clientHeight, 0),
    };
  }
}
