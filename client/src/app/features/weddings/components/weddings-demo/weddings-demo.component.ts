import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { SectionHeadingComponent } from '../../../../shared/components/section-heading/section-heading.component';
import { RevealOnScrollDirective } from '../../../../shared/directives/reveal-on-scroll.directive';
import { TrackSectionDirective } from '../../../../shared/directives/track-section.directive';
import { youtubeIdFor, type PortfolioVideo } from '../../../../shared/models/portfolio-video.model';
import { BabyliciousSummaryDialogComponent } from '../../../portfolio/components/babylicious-summary-dialog/babylicious-summary-dialog.component';
import { VideoCardComponent } from '../../../portfolio/components/video-card/video-card.component';
import { VideoModalComponent } from '../../../portfolio/components/video-modal/video-modal.component';
import { PORTFOLIO_VIDEOS } from '../../../portfolio/data/portfolio-data';
import { WEDDINGS_MESSAGES } from '../../weddings.messages';

const DEMO_VIDEO = PORTFOLIO_VIDEOS.find((video) => video.id === 'babylicious')!;

@Component({
  selector: 'app-weddings-demo',
  imports: [
    SectionHeadingComponent,
    VideoCardComponent,
    VideoModalComponent,
    BabyliciousSummaryDialogComponent,
    RevealOnScrollDirective,
    TrackSectionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './weddings-demo.component.html',
  styleUrl: './weddings-demo.component.scss',
})
export class WeddingsDemoComponent {
  readonly i18n = inject(LocaleService);
  private readonly analytics = inject(AnalyticsService);
  readonly msg = WEDDINGS_MESSAGES.demo;
  readonly video = DEMO_VIDEO;

  readonly selectedVideo = signal<PortfolioVideo | null>(null);
  readonly summaryOpen = signal(false);

  openVideo(video: PortfolioVideo): void {
    this.analytics.track('video_open', {
      content_id: video.id,
      youtube_id: youtubeIdFor(video, this.i18n.isEnglish()),
      section: 'weddings_demo',
      kind: video.kind ?? 'video',
      page_section: 'portfolio',
    });
    this.selectedVideo.set(video);
  }

  closeVideo(): void {
    this.selectedVideo.set(null);
  }

  openSummary(): void {
    this.analytics.track('example_summary_open', {
      content_id: 'babylicious',
      section: 'weddings_demo',
      page_section: 'portfolio',
    });
    this.summaryOpen.set(true);
  }

  closeSummary(): void {
    this.summaryOpen.set(false);
  }
}
