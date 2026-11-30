import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { LocaleService } from '../../../../core/i18n/locale.service';
import { AudioPlayerComponent } from '../../../../shared/components/audio-player/audio-player.component';
import { youtubeIdFor, type PortfolioVideo } from '../../../../shared/models/portfolio-video.model';

export type VideoCardSize = 'default' | 'featured' | 'gallery';

@Component({
  selector: 'app-video-card',
  imports: [AudioPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './video-card.component.html',
  styleUrl: './video-card.component.scss',
})
export class VideoCardComponent {
  readonly i18n = inject(LocaleService);
  readonly video = input.required<PortfolioVideo>();
  readonly descriptionHe = input<string | null>(null);
  readonly descriptionEn = input<string | null>(null);
  readonly size = input<VideoCardSize>('default');
  /** Optional link under the media (e.g. Babylicious submission summary). */
  readonly summaryLink = input<string | null>(null);

  readonly play = output<PortfolioVideo>();
  readonly summaryOpen = output<void>();
  readonly audioPlaying = signal(false);

  readonly title = computed(() =>
    this.i18n.isEnglish() ? this.video().titleEn : this.video().titleHe,
  );

  readonly description = computed(() => {
    if (this.i18n.isEnglish()) {
      return this.descriptionEn() || this.video().descriptionEn || '';
    }
    return this.descriptionHe() || this.video().descriptionHe || '';
  });

  readonly tags = computed(() =>
    this.i18n.isEnglish() ? this.video().tagsEn : this.video().tagsHe,
  );

  readonly requiredWords = computed(() => {
    const video = this.video();
    if (this.i18n.isEnglish()) {
      return video.requiredWordsEn?.length ? video.requiredWordsEn : (video.requiredWordsHe ?? []);
    }
    return video.requiredWordsHe ?? [];
  });

  readonly packageLabel = computed(() => {
    const video = this.video();
    return this.i18n.isEnglish()
      ? (video.packageLabelEn ?? video.packageLabelHe ?? '')
      : (video.packageLabelHe ?? '');
  });

  readonly watchAria = computed(() =>
    this.i18n.tf('portfolio.watchAria', { title: this.title() }),
  );

  readonly isAudioSong = computed(() => !!this.video().audioUrl);
  readonly audioSrc = computed(() => encodeURI(this.video().audioUrl ?? ''));
  readonly thumbnailUrl = computed(() => {
    const youtubeId = youtubeIdFor(this.video(), this.i18n.isEnglish());
    return youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '';
  });

  onActivate(): void {
    if (this.isAudioSong()) return;
    this.play.emit(this.video());
  }

  onSummaryClick(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.summaryOpen.emit();
  }
}
