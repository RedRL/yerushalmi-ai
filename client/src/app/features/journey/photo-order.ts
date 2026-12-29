import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';
import { createSmallThumbnail } from '../../shared/utils/image-thumbnail.util';
import { View } from './common';

export interface OrderPhoto {
  id: string;
  filename: string;
  url?: string;
  thumb?: string;
}

@Directive({ selector: 'canvas[appOrderTile]' })
export class OrderTile {
  private source = '';
  private token = 0;
  constructor(private host: ElementRef<HTMLCanvasElement>) {}
  @Input() set appOrderTile(src: string | null) {
    if (!src || src === this.source) return;
    this.source = src;
    const token = ++this.token;
    const image = new Image();
    image.decoding = 'sync';
    image.onload = () => {
      if (token !== this.token) return;
      const canvas = this.host.nativeElement;
      const edge = 160;
      const scale = Math.min(edge / image.naturalWidth, edge / image.naturalHeight);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    image.src = src;
  }
}

@Component({
  selector: 'app-photo-order',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [OrderTile],
  templateUrl: './photo-order.html',
  styleUrls: ['./journey.scss', './photo-order.scss'],
})
export class PhotoOrder extends View {
  photos: OrderPhoto[] = [];
  ids: string[] = [];
  sequence: OrderPhoto[] = [];
  positions = new Map<string, number>();
  dragged = '';
  @Input() disabled = false;
  @Output() orderChange = new EventEmitter<string[]>();

  private sources = new Map<string, string>();
  private shown = new Map<string, string>();
  private frame = 0;
  private preparing = false;
  private destroyed = false;

  @Input() set items(list: OrderPhoto[]) {
    const same =
      list.length === this.photos.length &&
      list.every((ph, i) => {
        const before = this.photos[i];
        return before.id === ph.id && before.thumb === ph.thumb && before.url === ph.url;
      });
    if (same) return;
    this.photos = list;
    this.index();
    void this.prepare();
  }
  @Input() set order(ids: string[]) {
    this.ids = ids;
    this.index();
  }

  private index() {
    this.positions = new Map(this.ids.map((id, i) => [id, i + 1]));
    const byId = new Map(this.photos.map((ph) => [ph.id, ph]));
    this.sequence = this.ids.map((id) => byId.get(id)).filter((ph): ph is OrderPhoto => !!ph);
  }

  image(ph: OrderPhoto) {
    return this.shown.get(ph.id) ?? null;
  }

  pick(id: string) {
    this.commit(this.positions.has(id) ? this.ids.filter((key) => key !== id) : [...this.ids, id]);
  }
  move(id: string, index: number) {
    if (!id || index < 0 || index >= this.ids.length || !this.positions.has(id)) return;
    const next = this.ids.filter((key) => key !== id);
    next.splice(index, 0, id);
    this.dragged = '';
    this.commit(next);
  }
  private commit(next: string[]) {
    this.ids = next;
    this.index();
    this.cd.detectChanges();
    this.orderChange.emit(next);
  }

  private async prepare() {
    if (this.preparing) return;
    this.preparing = true;
    try {
      // Paint the empty tiles first.
      await new Promise<void>((resolve) => (this.frame = requestAnimationFrame(() => resolve())));
      let batch = 0;
      const work = async () => {
        while (!this.destroyed) {
          const ph = this.photos.find((item) => {
            const source = item.thumb || item.url;
            return source && this.sources.get(item.id) !== source;
          });
          if (!ph) return;
          const source = (ph.thumb || ph.url)!;
          this.sources.set(ph.id, source);
          const small = source.startsWith('data:image/')
            ? source
            : await createSmallThumbnail(source).catch(() => source);
          if (this.destroyed) return;
          this.shown.set(ph.id, small);
          if (++batch >= 8) {
            batch = 0;
            this.cd.markForCheck();
            await new Promise((resolve) => setTimeout(resolve));
          }
        }
      };
      await Promise.all([work(), work(), work()]);
      if (!this.destroyed) this.cd.markForCheck();
    } finally {
      this.preparing = false;
      if (
        !this.destroyed &&
        this.photos.some((item) => {
          const source = item.thumb || item.url;
          return source && this.sources.get(item.id) !== source;
        })
      )
        void this.prepare();
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
  }
}
