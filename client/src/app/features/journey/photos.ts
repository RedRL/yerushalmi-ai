import { createImagePreviewSet } from '../../shared/utils/image-thumbnail.util';
import { FileUploadComponent } from '../../shared/components/file-upload/file-upload.component';
import type { UploadedFileReference } from '../../shared/models/upload.model';
import { compressImageForUpload } from '../../shared/utils/compress-image.util';
import { Component, Input, Output, EventEmitter, ElementRef, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, View } from './common';
import type { Project } from './area';
import { journeyBaseUrl } from '../../../environments/journey-api';

interface Photo {
  version: number;
  dirty?: boolean;
  id: string;
  filename: string;
  favorite: boolean;
  position: number;
  note: string;
  shared: boolean;
  contributor: string;
  url?: string;
}
export async function retryUpload(send: () => Promise<void>, stopped: () => boolean) {
  for (let attempt = 0; ; attempt++) {
    if (stopped()) throw 499;
    try {
      await send();
      return;
    } catch (status) {
      if (attempt >= 3 || ![0, 408, 429, 500, 502, 503, 504].includes(Number(status))) throw status;
      await new Promise((resolve) =>
        setTimeout(resolve, 1000 * 2 ** attempt + Math.random() * 500),
      );
    }
  }
}
interface Upload {
  file: File;
  progress: number;
  failed?: number;
  done?: boolean;
}
@Component({
  selector: 'app-photos',
  imports: [FormsModule, FileUploadComponent],
  templateUrl: './photos.html',
  styleUrls: ['./journey.scss', './photos.scss', './dialog.scss'],
})
export class Photos extends View {
  @Input() project?: Project;
  @Input() token = '';
  @Input() order: string[] = [];
  @Output() orderChange = new EventEmitter<string[]>();
  @Output() rightsChange = new EventEmitter<boolean>();
  get unsent() {
    return this.local.size;
  }
  pendingRemovals: Photo[] = [];
  get visiblePhotos() {
    const gone = new Set(this.pendingRemovals.map((photo) => photo.id));
    return this.photos.filter((photo) => !gone.has(photo.id));
  }
  get hasPhotoChanges() {
    return this.waiting.length > 0 || this.pendingRemovals.length > 0;
  }
  get receivedCount() {
    return this.project ? this.visiblePhotos.length : this.received;
  }
  dragged = '';
  get sequence() {
    const map = new Map(this.visiblePhotos.map((p) => [p.id, p]));
    return this.order.map((id) => map.get(id)).filter((p): p is Photo => !!p);
  }
  pick(id: string) {
    this.orderChange.emit(
      this.order.includes(id) ? this.order.filter((key) => key !== id) : [...this.order, id],
    );
  }
  move(id: string, index: number) {
    if (!id || index < 0 || index >= this.order.length || !this.order.includes(id)) return;
    const next = this.order.filter((key) => key !== id);
    next.splice(index, 0, id);
    this.orderChange.emit(next);
    this.dragged = '';
  }
  @Input() rights = false;
  @Input() saveBlocked = false;
  @Output() expired = new EventEmitter<void>();
  get retryable() {
    return this.queue.filter((u) => u.failed && ![413, 415, 422].includes(u.failed));
  }
  @Output() working = new EventEmitter<boolean>();
  photos: Photo[] = [];
  queue: Upload[] = [];
  received = 0;
  link = '';
  contributor = '';
  note = '';
  busy = false;
  valid = false;
  guestSlots = 0;
  message = '';
  get uploadMissing() {
    const fields: string[] = [];
    if (!this.project && !this.contributor.trim())
      fields.push(this.t('השם שיוצג לצד התמונות', 'Name displayed with your photos'));
    if (!this.rights) fields.push(this.t('אישור זכויות', 'Permission'));
    return fields.join(', ');
  }
  get uploadTip() {
    if (this.busy || this.pending)
      return this.t('ממתינים לסיום עדכון התמונות…', 'Waiting for photo updates…');
    if (this.saveBlocked) return this.t('שומרים את הפרטים…', 'Saving details…');
    if (this.project && !this.hasPhotoChanges)
      return this.t('אין שינויים לשמירה', 'No changes to save');
    if (this.uploadMissing)
      return this.i.tf('validation.completeFields', { fields: this.uploadMissing });
    if (!this.project && !this.waiting.length)
      return this.t('בחרו תמונות לשמירה', 'Choose photos to save');
    return '';
  }
  destroyed = false;
  whatsapp() {
    if (!this.link) return;
    const invitation = this.t(
      'היי! 👋 אנחנו אוספים תמונות לקליפ ונשמח לעזרה שלכם 📸\nיש לכם תמונות שתרצו לשתף? פתחו את הקישור, כתבו את השם שלכם והעלו אותן ישירות לפרויקט. תודה!',
      'Hi! 👋 We’re collecting photos for a video and would love your help 📸\nHave photos to share? Open the link, enter your name and upload them directly to the project. Thank you!',
    );
    const message = invitation + '\n\n' + this.link;
    window.open(
      'https://wa.me/?text=' + encodeURIComponent(message),
      '_blank',
      'noopener,noreferrer',
    );
  }
  private syncTimer?: ReturnType<typeof setInterval>;
  private readonly syncVisible = () => this.syncPhotos();
  get contributors() {
    const counts = new Map<string, number>();
    for (const photo of this.visiblePhotos) {
      const name = photo.shared
        ? this.t('מאת ', 'From ') + (photo.contributor || this.t('אורח', 'Guest'))
        : this.t('שלי', 'Mine');
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].map(([name, count]) => ({ name, count }));
  }
  ngOnInit() {
    if (this.project?.token) this.link = location.origin + '/collect#' + this.project.token;
    queueMicrotask(() => this.refreshList());
    if (this.project) {
      this.syncTimer = setInterval(() => this.syncPhotos(), 5000);
      document.addEventListener('visibilitychange', this.syncVisible);
      window.addEventListener('focus', this.syncVisible);
    }
  }
  private syncPhotos() {
    if (!document.hidden && this.project?.status === 'inquiry' && this.valid && !this.busy)
      void this.refresh(true).catch((e) => {
        if (e === 401) this.expired.emit();
        /* Retry on the next interval. */
      });
  }
  refreshList() {
    void this.run(async () => {
      if (this.project) await this.refresh();
      else
        this.guestSlots = (
          await api<{ remaining: number }>('collection', { token: this.token })
        ).remaining;
      this.valid = true;
    });
  }
  ngOnDestroy() {
    clearInterval(this.syncTimer);
    document.removeEventListener('visibilitychange', this.syncVisible);
    window.removeEventListener('focus', this.syncVisible);
    this.destroyed = true;
    for (const tile of this.sent)
      if (tile.lightboxPreviewUrl) URL.revokeObjectURL(tile.lightboxPreviewUrl);
    for (const id of this.local.keys()) this.releaseLocal(id);
    this.release();
  }
  release() {
    for (const ph of this.photos) if (ph.url) URL.revokeObjectURL(ph.url);
  }
  async run(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.message = '';
    this.working.emit(true);
    try {
      await fn();
    } catch (e) {
      if (e === 401 && this.project) this.expired.emit();
      this.message =
        e === 409
          ? this.t(
              'התמונה השתנתה. העתיקו את ההערה לפני רענון.',
              'Photo changed elsewhere. Copy your note before refreshing.',
            )
          : this.project
            ? this.t(
                'הפעולה לא הושלמה. נסו שוב בלי לסגור את הדף.',
                'Please retry without closing this page.',
              )
            : this.t('הקישור לא זמין או שהאוסף מלא.', 'Link unavailable or collection full.');
    } finally {
      this.busy = false;
      this.working.emit(this.pending || this.hasPhotoChanges || this.unsent > 0);
      this.cd.markForCheck();
    }
  }
  async refresh(background = false) {
    const p = this.project!;
    const list = await api<Photo[]>('photos', { id: p.id });
    if (this.destroyed || (background && this.busy)) return;
    const previous = new Map(this.photos.map((ph) => [ph.id, ph.url]));
    for (const ph of list) {
      ph.url = previous.get(ph.id);
      previous.delete(ph.id);
    }
    for (const url of previous.values()) if (url) URL.revokeObjectURL(url);
    this.photos = list;
    const present = new Set(list.map((photo) => photo.id));
    this.pendingRemovals = this.pendingRemovals.filter((photo) => present.has(photo.id));
    p.count = list.length;
    this.cd.markForCheck();
    void this.previews(list);
  }
  async previews(list: Photo[]) {
    for (const ph of list) {
      if (this.destroyed || list !== this.photos) return;
      if (ph.url) continue;
      try {
        const b = await api<Blob>('preview', { id: this.project!.id, photo: ph.id });
        if (this.destroyed || list !== this.photos) return;
        ph.url = URL.createObjectURL(b);
        this.cd.markForCheck();
      } catch {
        continue;
      }
    }
  }
  share(revoke = false) {
    void this.run(async () => {
      const p = this.project!,
        r = await api<{ token: string; expires: string }>('link', { id: p.id, revoke });
      this.link = revoke ? '' : location.origin + '/collect#' + r.token;
      p.token = revoke ? undefined : r.token;
      p.expires = r.expires || null;
      if (!revoke) this.analytics.track('link_generated', { experience: p.experience });
    });
  }
  copy() {
    void this.run(async () => {
      await navigator.clipboard.writeText(this.link);
      this.message = this.t('הועתק', 'Copied');
    });
  }
  get pending() {
    return this.photos.some((ph) => ph.dirty);
  }
  removing?: Photo;
  private readonly removeDialog = viewChild.required<ElementRef<HTMLDialogElement>>('removeDialog');
  confirmRemoval() {
    const dialog = this.removeDialog().nativeElement;
    if (!dialog.open || this.busy) return;
    const photo = this.photos.find((item) => item.id === this.removing?.id);
    dialog.close();
    if (photo) this.stageRemoval(photo);
  }
  private stageRemoval(photo: Photo) {
    if (this.pendingRemovals.some((item) => item.id === photo.id)) return;
    this.pendingRemovals = [...this.pendingRemovals, photo];
    if (this.order.includes(photo.id)) this.pick(photo.id);
    this.working.emit(true);
    this.cd.markForCheck();
  }
  changed(ph: Photo) {
    ph.dirty = true;
    this.working.emit(true);
  }
  edit(ph: Photo, remove = false) {
    void this.run(async () => {
      await api('edit', {
        id: this.project!.id,
        photo: ph.id,
        version: ph.version,
        remove,
        position: ph.position,
        note: ph.note,
        favorite: ph.favorite,
      });
      if (remove) {
        if (ph.url) URL.revokeObjectURL(ph.url);
        if (this.order.includes(ph.id)) this.pick(ph.id);
        this.photos.splice(this.photos.indexOf(ph), 1);
        this.project!.count = this.photos.length;
      } else {
        ph.version++;
        ph.dirty = false;
        this.photos.sort((a, b) => a.position - b.position);
        this.message = this.t('נשמר', 'Saved');
      }
    });
  }
  waiting: File[] = [];
  private sent: UploadedFileReference[] = [];
  private local = new Map<File, UploadedFileReference>();
  private releaseLocal(file: File) {
    const url = this.local.get(file)?.lightboxPreviewUrl;
    if (url) URL.revokeObjectURL(url);
    this.local.delete(file);
  }
  private async prepare(files: File[]) {
    for (const file of files) {
      const tile = this.local.get(file);
      if (!tile) continue;
      try {
        const preview = await createImagePreviewSet(file);
        if (this.destroyed || (!this.local.has(file) && !this.sent.includes(tile)))
          URL.revokeObjectURL(preview.lightboxPreviewUrl);
        else Object.assign(tile, preview);
      } catch {
        tile.status = 'error';
      }
      this.cd.markForCheck();
    }
  }
  get gallery(): UploadedFileReference[] {
    return [
      ...this.local.values(),
      ...this.sent,
      ...this.visiblePhotos.map((ph): UploadedFileReference => ({
        uploader: ph.shared
          ? this.t('מאת ', 'From ') + (ph.contributor || this.t('אורח', 'Guest'))
          : this.t('שלי', 'Mine'),
        id: ph.id,
        name: ph.filename,
        type: 'image',
        sizeBytes: 0,
        storageKey: '',
        status: 'complete',
        thumbnailDataUrl: ph.url,
        lightboxPreviewUrl: ph.url,
      })),
    ];
  }
  removeById(id: string) {
    if (this.busy) return;
    for (const [file, tile] of this.local) {
      if (tile.id !== id) continue;
      this.releaseLocal(file);
      this.waiting = this.waiting.filter((f) => f !== file);
      this.queue = this.queue.filter((u) => u.file !== file);
      this.working.emit(this.pending || this.busy || this.hasPhotoChanges || this.unsent > 0);
      return;
    }
    const ph = this.visiblePhotos.find((item) => item.id === id);
    if (!ph || this.busy) return;
    if (this.order.includes(ph.id)) {
      this.removing = ph;
      this.removeDialog().nativeElement.showModal();
      return;
    }
    this.stageRemoval(ph);
  }
  choose(files: File[]) {
    this.waiting.push(...files);
    this.working.emit(true);
    for (const file of files)
      this.local.set(file, {
        id: crypto.randomUUID(),
        name: file.name,
        type: 'image',
        sizeBytes: file.size,
        storageKey: '',
        status: 'pending',
        uploader: this.t('טרם נשמרה', 'Not saved'),
      });
    void this.prepare(files);
  }
  submitFiles() {
    if (
      this.saveBlocked ||
      (!this.project && !this.contributor.trim()) ||
      !this.rights ||
      this.busy ||
      this.pending ||
      (this.project ? !this.hasPhotoChanges : !this.waiting.length)
    )
      return;
    const items = this.waiting.splice(0).map((file) => ({ file, progress: 0 }));
    this.received = 0;
    this.queue.push(...items);
    this.send(items);
  }

  send(items: Upload[]) {
    void this.run(async () => {
      const p = this.project,
        old = p?.count ?? 0;
      if (p) {
        try {
          await this.commitRemovals();
        } catch (e) {
          for (const item of items) item.failed = Number(e) || 500;
          throw e;
        }
      }
      let paused = 0;
      if (p && !old && items.length)
        this.analytics.track('photo_collection_started', { experience: p.experience });
      for (const item of items) {
        if (this.destroyed) return;
        if (paused) {
          item.failed = paused;
          continue;
        }
        item.failed = undefined;
        const tile = this.local.get(item.file);
        if (tile) tile.status = 'uploading';
        try {
          if (
            item.file.type.startsWith('video/') ||
            !/[.](jpe?g|png|webp|heic|heif)$/i.test(item.file.name)
          )
            throw 415;
          if (item.file.size > 50 * 1024 * 1024) throw 413;
          const compressed = await compressImageForUpload(item.file);
          await retryUpload(
            () => this.upload(item, compressed),
            () => this.destroyed,
          );
          item.done = true;
          if (tile) tile.uploader = this.t('נשמרה', 'Saved');
          this.received++;
        } catch (e) {
          if (tile) tile.status = 'error';
          item.failed = Number(e) || 500;
          if ([401, 403, 422, 429, 500, 502, 503, 504].includes(item.failed)) paused = item.failed;
        }
        this.cd.markForCheck();
      }
      for (const item of items) {
        if (!item.done) continue;
        const tile = this.local.get(item.file);
        if (!p && tile) {
          tile.status = 'complete';
          tile.readOnly = true;
          tile.uploader = this.t('מאת ', 'From ') + this.contributor.trim();
          this.sent.push(tile);
          this.local.delete(item.file);
        } else this.releaseLocal(item.file);
      }
      this.queue = this.queue.filter((item) => !item.done);
      if (p) {
        if (paused === 401) {
          this.expired.emit();
          return;
        }
        await this.refresh();
        if (p.limits?.min && old < p.limits.min && p.count >= p.limits.min)
          this.analytics.track('photo_collection_completed', { experience: p.experience });
        if (!this.queue.length) this.message = this.t('התמונות נשמרו', 'Photos saved');
      }
    });
  }
  private async commitRemovals() {
    for (const ph of [...this.pendingRemovals]) {
      await api('edit', {
        id: this.project!.id,
        photo: ph.id,
        version: ph.version,
        remove: true,
        position: ph.position,
        note: ph.note,
        favorite: ph.favorite,
      });
      if (ph.url) URL.revokeObjectURL(ph.url);
      this.pendingRemovals = this.pendingRemovals.filter((item) => item.id !== ph.id);
      this.photos = this.photos.filter((item) => item.id !== ph.id);
    }
    if (this.project) this.project.count = this.photos.length;
  }
  upload(item: Upload, file: File) {
    return new Promise<void>((resolve, reject) => {
      if (!this.rights || file.size > 15 * 1024 * 1024) {
        reject(413);
        return;
      }
      const req = new XMLHttpRequest();
      req.open('POST', journeyBaseUrl + '/photo');
      req.withCredentials = !!this.project;
      req.timeout = 120000;
      req.setRequestHeader('X-Journey', '1');
      req.setRequestHeader('Content-Type', 'application/octet-stream');
      const meta = {
        id: this.project?.id,
        token: this.token || undefined,
        contributor: this.contributor,
        note: this.note,
        rights: this.rights,
        filename: item.file.name,
      };
      req.setRequestHeader(
        'X-Photo',
        btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(meta)))),
      );
      req.upload.onprogress = (e) => {
        item.progress = Math.min(99, Math.round((e.loaded / file.size) * 100));
        this.cd.markForCheck();
      };
      req.onload = () => (req.status === 200 ? resolve() : reject(req.status));
      req.onerror = req.ontimeout = req.onabort = () => reject(500);
      req.send(file);
    });
  }
}
