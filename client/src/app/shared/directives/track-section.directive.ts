import { isPlatformBrowser } from '@angular/common';
import { Directive, ElementRef, Input, PLATFORM_ID, inject, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import { navigationPath } from '../../core/analytics/analytics-sanitize';

/** Fires once per page when at least half of a section is visible. */
@Directive({
  selector: '[appTrackSection]',
})
export class TrackSectionDirective implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly analytics = inject(AnalyticsService);
  private readonly router = inject(Router);
  private observer: IntersectionObserver | null = null;
  private readonly sent = new Set<string>();

  @Input({ required: true, alias: 'appTrackSection' }) section = '';

  constructor() {
    if (!isPlatformBrowser(this.platformId) || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
        const path = navigationPath(this.router.url);
        const key = `${path}:${this.section}`;
        if (this.sent.has(key)) return;
        this.sent.add(key);
        this.analytics.track('section_view', { section_name: this.section, page_section: this.section });
      },
      { threshold: [0.5] },
    );
    queueMicrotask(() => this.observer?.observe(this.host.nativeElement));
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe(() => {
      this.sent.clear();
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
