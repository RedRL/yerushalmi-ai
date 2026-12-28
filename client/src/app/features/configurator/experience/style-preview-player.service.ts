import { Injectable, inject, signal } from '@angular/core';
import { AnalyticsService } from '../../../core/analytics/analytics.service';
import type { VocalistId } from '../../../shared/models/pricing.model';

const STYLE_FILES: Record<string, string> = {
  'פופ': 'pop.mp3',
  'רוק': 'rock.mp3',
  'ים תיכוני': 'mediterranean.mp3',
  'בלדה': 'ballad.mp3',
  'היפ הופ': 'hip hop.mp3',
  'גוספל': 'gospel.mp3',
  'קאנטרי': 'country.mp3',
  'בלוז': 'blues.mp3',
  'אינדי': 'indie.mp3',
};

const VOICE_FILES: Partial<Record<VocalistId, string>> = {
  male: 'male.mp3',
  female: 'female.mp3',
  both: 'male & female.mp3',
};

@Injectable({ providedIn: 'root' })
export class StylePreviewPlayer {
  readonly playingId = signal<string | null>(null);

  private readonly analytics = inject(AnalyticsService);
  private audio: HTMLAudioElement | null = null;
  private preview: { type: 'style' | 'voice'; id: string } | null = null;

  private pausedId: string | null = null;

  toggleStyle(style: string): void {
    const id = 'style:' + style;
    if (this.audio && this.playingId() === id) {
      this.audio.pause();
      this.playingId.set(null);
      this.pausedId = id;
    } else if (this.audio && this.pausedId === id) {
      const audio = this.audio;
      this.pausedId = null;
      this.playingId.set(id);
      void audio.play().catch(() => { if (this.audio === audio) this.stop(); });
    } else {
      this.playStyle(style);
    }
  }

  playStyle(style: string): void {
    const file = STYLE_FILES[style];
    if (!file) {
      this.stop();
      return;
    }
    this.preview = { type: 'style', id: style };
    this.play(`style:${style}`, audioUrl('genres', file));
  }

  playVoice(id: VocalistId): void {
    const file = VOICE_FILES[id];
    if (!file) {
      this.stop();
      return;
    }
    this.preview = { type: 'voice', id };
    this.play(`voice:${id}`, audioUrl('voices', file));
  }

  stop(): void {
    this.pausedId = null;
    if (!this.audio) {
      this.playingId.set(null);
      return;
    }
    this.audio.pause();
    this.audio.src = '';
    this.audio = null;
    this.playingId.set(null);
  }

  private play(id: string, src: string): void {
    const preview = this.preview;
    this.stop();
    this.preview = preview;
    const audio = new Audio(src);
    audio.preload = 'auto';
    this.audio = audio;
    this.playingId.set(id);
    audio.addEventListener('ended', () => {
      if (this.audio !== audio || !preview) return;
      this.analytics.track('style_preview_complete', {
        preview_type: preview.type,
        preview_id: preview.id,
        page_section: 'configurator',
      });
      this.stop();
    });
    void audio.play().then(() => {
      if (this.audio !== audio || !preview) return;
      this.analytics.track('style_preview_start', {
        preview_type: preview.type,
        preview_id: preview.id,
        page_section: 'configurator',
      });
    }).catch(() => {
      if (this.audio === audio) this.stop();
    });
  }
}

function audioUrl(folder: 'genres' | 'voices', file: string): string {
  return `/audio/${folder}/${encodeURIComponent(file)}`;
}
