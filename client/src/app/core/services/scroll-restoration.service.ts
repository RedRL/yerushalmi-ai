import { afterNextRender, DestroyRef, inject, Injectable, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { debounceTime, filter, fromEvent } from 'rxjs';
import { jumpToSectionFromNav } from '../../shared/utils/scroll-to.util';
import {
  beginScrollRestoration,
  enableManualScrollRestoration,
  finishScrollRestoration,
  resetPageScrollPosition,
  restorePageScrollPosition,
  savePageScrollPosition,
} from '../../shared/utils/scroll-restoration.util';

const LANDING_PATHS = new Set(['/clips', '/weddings']);
const DOCUMENT_PATHS = new Set([
  '/clips/terms',
  '/weddings/terms',
  '/clips/privacy',
  '/weddings/privacy',
]);

@Injectable({ providedIn: 'root' })
export class ScrollRestorationService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private fragmentScrollToken = 0;
  private seenInitialNavigation = false;
  private keepInquiryPosition = false;

  init(): void {
    enableManualScrollRestoration();

    afterNextRender(
      () => {
        this.restoreDocumentLoad(window.location.pathname);
      },
      { injector: this.injector },
    );

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationStart) {
        const info = this.router.currentNavigation()?.extras.info as
          | { keepInquiryPosition?: boolean }
          | undefined;
        this.keepInquiryPosition = !!info?.keepInquiryPosition;
        return;
      }
      if (!(event instanceof NavigationEnd)) return;
      const pathname = event.urlAfterRedirects.split('?')[0] || '/';
      if (!this.seenInitialNavigation) {
        this.seenInitialNavigation = true;
        this.restoreDocumentLoad(pathname);
        return;
      }

      if (this.keepInquiryPosition) {
        this.keepInquiryPosition = false;
        this.fragmentScrollToken++;
        finishScrollRestoration();
        return;
      }
      this.restoreInAppNavigation(pathname);
    });

    fromEvent(window, 'scroll', { passive: true })
      .pipe(debounceTime(200), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => savePageScrollPosition(window.location.pathname));

    fromEvent(window, 'pagehide')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => savePageScrollPosition(window.location.pathname));
  }

  /** Refresh and first load: return to the saved position, including landing pages. */
  private restoreDocumentLoad(url: string): void {
    const pathname = url.split('?')[0].split('#')[0] || '/';

    if (DOCUMENT_PATHS.has(pathname)) {
      resetPageScrollPosition(pathname);
      return;
    }

    if (LANDING_PATHS.has(pathname) && /^#contact-\d+$/.test(window.location.hash)) {
      this.jumpToSectionWhenReady('contact');
      return;
    }
    if (LANDING_PATHS.has(pathname) && window.location.hash === '#configurator') {
      this.jumpToSectionWhenReady('configurator');
      return;
    }
    restorePageScrollPosition(pathname);
  }

  /** In-app navigations keep section jumps and open landing pages at the hero. */
  private restoreInAppNavigation(url: string): void {
    const pathname = url.split('?')[0].split('#')[0] || '/';
    const sectionId = (history.state as { sectionId?: string | null } | null)?.sectionId;

    if (DOCUMENT_PATHS.has(pathname)) {
      resetPageScrollPosition(pathname);
      return;
    }

    if (LANDING_PATHS.has(pathname) && sectionId) {
      this.jumpToSectionWhenReady(sectionId);
      return;
    }

    if (LANDING_PATHS.has(pathname)) {
      resetPageScrollPosition(pathname);
      return;
    }

    restorePageScrollPosition(pathname);
  }

  private jumpToSectionWhenReady(
    sectionId: string,
    attempt = 0,
    lastTop = -1,
    stableCount = 0,
    token = 0,
  ): void {
    const activeToken = attempt === 0 ? ++this.fragmentScrollToken : token;
    if (activeToken !== this.fragmentScrollToken) return;

    beginScrollRestoration();

    const section = document.getElementById(sectionId);
    const top = section?.offsetTop ?? -1;
    const nextStable = top > 0 && top === lastTop ? stableCount + 1 : 0;

    if (section && nextStable >= 3) {
      jumpToSectionFromNav(sectionId);
      finishScrollRestoration();
      return;
    }

    if (attempt >= 40) {
      if (section) jumpToSectionFromNav(sectionId);
      finishScrollRestoration();
      return;
    }

    setTimeout(
      () => this.jumpToSectionWhenReady(sectionId, attempt + 1, top, nextStable, activeToken),
      50,
    );
  }
}
