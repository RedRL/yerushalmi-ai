import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AnalyticsService } from './analytics.service';
import { navigationPath } from './analytics-sanitize';

const MILESTONES = [25, 50, 75, 90] as const;

@Injectable({ providedIn: 'root' })
export class ScrollTrackingService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);
  private readonly sent = new Set<string>();

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe(() => {
      this.sent.clear();
      this.measure();
    });
    document.addEventListener('scroll', () => this.measure(), { passive: true, capture: true });
    window.addEventListener('resize', () => this.measure(), { passive: true });
  }

  private measure(): void {
    const root = document.documentElement;
    const path = navigationPath(this.router.url);
    const scrollable = root.scrollHeight - root.clientHeight;
    const ratio = scrollable <= 0 ? 1 : Math.min(1, root.scrollTop / scrollable);
    for (const milestone of MILESTONES) {
      if (ratio + 0.001 < milestone / 100) continue;
      const key = `${path}:${milestone}`;
      if (this.sent.has(key)) continue;
      this.sent.add(key);
      this.analytics.track('scroll_depth', { progress_percent: milestone, page_section: 'page' });
    }
  }
}
