import { createImagePreviewSet } from '../../shared/utils/image-thumbnail.util';
import { FileUploadComponent } from '../../shared/components/file-upload/file-upload.component';
import { PhotoOrder } from './photo-order';
import type { UploadedFileReference } from '../../shared/models/upload.model';
import { compressImageForUpload } from '../../shared/utils/compress-image.util';
import { cloneUploadFile } from '../../shared/utils/upload-file-store.util';
import { clearQueuedPhotos, deleteQueuedPhoto, listQueuedPhotos, saveQueuedPhoto } from '../../shared/utils/photo-queue.util';
import { photoCorrelationId, reportPhotoStage } from '../../shared/utils/photo-diagnostics.util';
import { Component, Input, Output, EventEmitter, ElementRef, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, View, type Limits } from './common';
import premium from '../../../../../server/src/journey/premium.json';
import counts from '../../../../../server/src/journey/quantities.json';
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
  thumb?: string;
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
// Older servers report only the maximum on collection links.
const knownLimits: Limits[] = [premium.photos, ...Object.values(counts)];
interface Upload {
  file: File;
  progress: number;
  failed?: number;
  done?: boolean;
  active?: boolean;
  xhr?: XMLHttpRequest;
  localId?: string;
}
@Component({
  selector: 'app-photos',
  imports: [FormsModule, FileUploadComponent, PhotoOrder],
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
  get uploadingNow() {
    return this.queue.filter((item) => !item.done && !item.failed).length;
  }
  get failedUploads() {
    return this.queue.filter((item) => item.failed && !item.done).length;
  }
  permissionHint = '';
  pickerActive = false;
  undoPhoto?: Photo;
  private undoTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private removalInFlight = new Set<string>();
  placeholders: UploadedFileReference[] = [];
  pendingRemovals: Photo[] = [];
  get visiblePhotos() {
    const gone = new Set(this.pendingRemovals.map((photo) => photo.id));
    return this.photos.filter((photo) => !gone.has(photo.id));
  }
  get hasPhotoChanges() {
    return this.waiting.length > 0 || this.pendingRemovals.length > 0 || this.uploadingNow > 0 || this.failedUploads > 0;
  }
  get canAutoUpload() {
    if (!this.rights) return false;
    if (this.project) return this.project.status === 'inquiry';
    return !!this.contributor.trim() && !this.guestFull;
  }
  get queueScope() {
    return this.project?.id ?? '';
  }
  get receivedCount() {
    return this.project ? this.visiblePhotos.length : this.received;
  }
  orderOpen = false;
  setOrder(ids: string[]) {
    this.orderChange.emit(ids);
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
  }
  private permitted = false;
  @Input() set rights(value: boolean) {
    this.permitted = value;
    if (value) {
      this.permissionHint = '';
      this.pumpUploads();
    }
  }
  get rights() {
    return this.permitted;
  }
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
  guestLimits?: Limits;
  guestSaved?: number;
  @Output() recipientsChange = new EventEmitter<string[]>();
  get guestStatus() {
    const saved = this.guestSaved;
    const uploaded = saved === undefined ? ''
      : saved === 0 ? this.t('עדיין לא הועלו תמונות לפרויקט.', 'No photos have been uploaded to the project yet.')
      : saved === 1 ? this.t('הועלתה עד כה תמונה אחת לפרויקט.', 'One photo has been uploaded to the project so far.')
      : this.t('הועלו עד כה ', 'So far, ') + saved + this.t(' תמונות לפרויקט.', ' photos have been uploaded to the project.');
    const left = this.guestFull
      ? this.t('המכסה מלאה. אין מקום לתמונות נוספות.', 'The collection is full. No more photos can be added.')
      : saved === 0
        ? this.t('אפשר להעלות עד ', 'You can upload up to ') + this.guestSlots + this.t(' תמונות.', ' photos.')
      : this.guestSlots === 1
        ? this.t('אפשר להעלות עוד תמונה אחת.', 'You can upload one more photo.')
        : this.t('אפשר להעלות עד ', 'You can upload up to ') + this.guestSlots + this.t(' תמונות נוספות.', ' more photos.');
    const pending = this.local.size
      ? ' ' + this.t('ממתינות לשמירה: ', 'Still saving: ') + this.local.size + this.t(' מהתמונות שבחרתם.', ' of the photos you selected.')
      : '';
    return (uploaded ? uploaded + ' ' + left : left) + pending;
  }
  private guestCheck = 0;
  private checkingGuest = false;
  get guestPickerLimit() {
    // The picker subtracts every visible thumbnail, including previous uploads.
    return this.guestSlots + this.sent.length;
  }
  get guestFull() {
    return !this.project && this.valid && this.guestSlots === 0;
  }
  async refreshGuest(background = false) {
    if (background && this.checkingGuest) return;
    const check = ++this.guestCheck;
    this.checkingGuest = true;
    try {
      const quota = await api<{
        limits?: Limits;
        saved?: number;
        max?: number;
        recipients?: string[];
        remaining: number;
      }>('collection', { token: this.token });
      if (this.destroyed || check !== this.guestCheck) return;
      this.guestSlots = quota.remaining;
      this.guestLimits = quota.limits ?? knownLimits.find((q) => q.max === quota.max);
      const max = quota.max ?? this.guestLimits?.max;
      this.guestSaved = quota.saved ?? (max === undefined ? undefined : Math.max(0, max - quota.remaining));
      this.recipientsChange.emit(quota.recipients ?? []);
    } catch (e) {
      if (this.destroyed || check !== this.guestCheck) return;
      if (e === 403) {
        this.valid = false;
        this.recipientsChange.emit([]);
        this.message = this.t('הקישור אינו פעיל יותר.', 'This link is no longer active.');
      }
      if (!background) throw e;
    } finally {
      if (check === this.guestCheck) this.checkingGuest = false;
      if (!this.destroyed) this.cd.markForCheck();
    }
  }
  message = '';
  get uploadMissing() {
    const fields: string[] = [];
    if (!this.project && !this.contributor.trim())
      fields.push(this.t('השם שלכם', 'Your name'));
    if (!this.rights) fields.push(this.t('אישור זכויות', 'Permission'));
    return fields.join(', ');
  }
  get uploadTip() {
    if (!this.project && this.waiting.length > this.guestSlots)
      return this.t('אין מספיק מקום. הסירו תמונות מהבחירה.', 'Not enough space. Remove some selected photos.');
    if (this.busy || this.pending)
      return this.t('ממתינים לסיום עדכון התמונות…', 'Waiting for photo updates…');
    if (this.uploadMissing)
      return this.i.tf('validation.completeFields', { fields: this.uploadMissing });
    return '';
  }
  get uploadStatus() {
    const total = this.queue.length;
    const done = this.queue.filter((item) => item.done).length;
    const active = this.uploadingNow;
    if (active)
      return this.t(
        'מעלים ' + (done + 1) + ' מתוך ' + Math.max(total, done + active) + ' תמונות…',
        'Uploading ' + (done + 1) + ' of ' + Math.max(total, done + active) + ' photos…',
      );
    if (this.failedUploads)
      return this.t('חלק מהתמונות לא נשמרו. אפשר לנסות שוב.', 'Some photos were not saved. You can retry.');
    if (done && !this.local.size) return this.t('כל התמונות נשמרו', 'All photos saved');
    return '';
  }
  onPickerOpened() {
    this.pickerActive = true;
  }
  onPickerClosed() {
    this.pickerActive = false;
  }
  onSelectionBlocked() {
    this.permissionHint = !this.project && !this.contributor.trim()
      ? this.t('כתבו קודם את השם שלכם, ואז אפשר לבחור תמונות.', 'Enter your name first, then choose photos.')
      : this.t(
          'אשרו קודם את הרשות להשתמש בחומרים, ואז אפשר לבחור תמונות.',
          'Confirm permission to use the materials first, then choose photos.',
        );
    this.cd.markForCheck();
  }
  onFilesChosen(files: File[]) {
    this.placeholders = files.map((file, index) => ({
      id: 'placeholder-' + index + '-' + file.size,
      name: file.name || this.t('תמונה', 'Photo'),
      type: 'image',
      sizeBytes: file.size,
      storageKey: '',
      status: 'pending',
      uploader: this.t('מכינים', 'Preparing'),
    }));
    this.cd.markForCheck();
  }
  destroyed = false;
  @Input() recipients: string[] = [];
  whatsapp() {
    if (!this.link) return;
    const names = this.joinNames(this.recipients);
    const invitation = this.t(
      'היי! 👋 אנחנו אוספים תמונות לקליפ' +
        (names ? ' עבור ' + names : '') +
        ' ונשמח לעזרה שלכם 📸\nיש לכם תמונות שתרצו לשתף? פתחו את הקישור, כתבו את השם שלכם והעלו אותן ישירות לפרויקט. תודה!',
      'Hi! 👋 We’re collecting photos for a video' +
        (names ? ' for ' + names : '') +
        ' and would love your help 📸\nHave photos to share? Open the link, enter your name and upload them directly to the project. Thank you!',
    );
    const text = encodeURIComponent(invitation + '\n\n' + this.link);
    const web = 'https://wa.me/?text=' + text;
    const agent = navigator.userAgent;
    if (/Android/i.test(agent) && /Chrome\//.test(agent)) {
      // Target the regular WhatsApp app even when WhatsApp Business is the default.
      window.location.href =
        'intent://send?text=' +
        text +
        '#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=' +
        encodeURIComponent(web) +
        ';end';
      return;
    }
    window.open(web, '_blank', 'noopener,noreferrer');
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
    if (this.project || this.token) {
      this.syncTimer = setInterval(() => this.syncPhotos(), this.project ? 5000 : 15000);
      document.addEventListener('visibilitychange', this.syncVisible);
      window.addEventListener('focus', this.syncVisible);
    }
  }
  private syncPhotos() {
    if (this.pickerActive || document.hidden) return;
    if (!this.project && this.valid && !this.busy)
      void this.refreshGuest(true);
    if (this.project?.status === 'inquiry' && this.valid && !this.busy)
      void this.refresh(true).catch((e) => {
        if (e === 401) this.expired.emit();
        /* Retry on the next interval. */
      });
  }
  refreshList() {
    void this.run(async () => {
      if (this.project) await this.refresh();
      else await this.refreshGuest();
      this.valid = true;
      await this.restoreQueued();
    });
  }
  private async restoreQueued() {
    if (!this.queueScope || !this.rights) return;
    try {
      const files = await listQueuedPhotos(this.queueScope);
      const pending = files.filter(
        (file) =>
          ![...this.local.keys()].some((item) => item.name === file.name && item.size === file.size) &&
          !this.queue.some((item) => item.file.name === file.name && item.file.size === file.size),
      );
      if (pending.length) this.stage(pending);
    } catch {
      /* IndexedDB is optional. */
    }
  }
  ngOnDestroy() {
    clearInterval(this.syncTimer);
    clearTimeout(this.copyTimer);
    document.removeEventListener('visibilitychange', this.syncVisible);
    window.removeEventListener('focus', this.syncVisible);
    this.destroyed = true;
    for (const timer of this.undoTimers.values()) clearTimeout(timer);
    this.undoTimers.clear();
    void this.commitRemovals();
    for (const item of this.queue) item.xhr?.abort();
    for (const tile of this.sent)
      if (tile.lightboxPreviewUrl) URL.revokeObjectURL(tile.lightboxPreviewUrl);
    for (const id of this.local.keys()) this.releaseLocal(id);
    for (const left of this.uploaded.values()) for (const item of left) URL.revokeObjectURL(item.url);
    this.uploaded.clear();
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
    const payload = await api<
      Photo[] | {
        photos: Photo[];
        photo_started_at?: string | null;
        photo_completed_at?: string | null;
        photo_legacy?: boolean;
        materials_submitted_at?: string | null;
      }
    >('photos', { id: p.id });
    const list = Array.isArray(payload) ? payload : (payload.photos ?? []);
    if (!Array.isArray(payload)) {
      p.photo_started_at = payload.photo_started_at;
      p.photo_completed_at = payload.photo_completed_at;
      p.photo_legacy = payload.photo_legacy;
      p.materials_submitted_at = payload.materials_submitted_at;
    }
    if (this.destroyed || (background && this.busy)) return;
    const previous = new Map(this.photos.map((ph) => [ph.id, ph]));
    for (const ph of list) {
      const before = previous.get(ph.id);
      ph.url = before?.url;
      ph.thumb = before?.thumb;
      previous.delete(ph.id);
      if (!before && !ph.shared) {
        const uploaded = this.uploaded.get(ph.filename)?.shift();
        if (uploaded) Object.assign(ph, uploaded);
      }
    }
    for (const ph of previous.values()) if (ph.url) URL.revokeObjectURL(ph.url);
    for (const left of this.uploaded.values()) for (const item of left) URL.revokeObjectURL(item.url);
    this.uploaded.clear();
    this.photos = list;
    const present = new Set(list.map((photo) => photo.id));
    this.pendingRemovals = this.pendingRemovals.filter((photo) => present.has(photo.id));
    p.count = list.length;
    this.notePhotoProgress(p);
    this.cd.markForCheck();
    void this.previews(list);
  }
  private notePhotoProgress(p: Project) {
    if (p.photo_legacy) return;
    const key = 'yerushalmi.photo-report.v1';
    let reported: Record<string, { started?: string; completed?: string }> = {};
    try {
      reported = JSON.parse(localStorage.getItem(key) || '{}');
    } catch {}
    const current = reported[p.id] ?? {};
    if (p.photo_started_at && !current.started) {
      current.started = crypto.randomUUID();
      this.analytics.track(
        'photo_collection_started',
        {
          experience: p.experience,
          product_id: p.product,
        },
        { eventId: current.started },
      );
    }
    if (p.photo_completed_at && !current.completed) {
      current.completed = crypto.randomUUID();
      this.analytics.track(
        'photo_collection_completed',
        {
          experience: p.experience,
          product_id: p.product,
        },
        { eventId: current.completed },
      );
    }
    if (current.started || current.completed) {
      reported[p.id] = current;
      try {
        localStorage.setItem(key, JSON.stringify(reported));
      } catch {}
    }
  }
  private previewing = new Set<string>();
  private previewRetry = new Map<string, number>();
  private previewWorkers = 0;
  private singlePreviews = false;
  async previews(_list: Photo[]) {
    const count = Math.max(0, (this.singlePreviews ? 4 : 2) - this.previewWorkers);
    const workers = Array.from({ length: count }, async () => {
      this.previewWorkers++;
      try {
        await this.loadPreviews();
      } finally {
        this.previewWorkers--;
      }
    });
    await Promise.all(workers);
  }
  private async loadPreviews() {
    while (!this.destroyed) {
      const now = Date.now();
      const due = (item: Photo) =>
        !item.url && !this.previewing.has(item.id) && (this.previewRetry.get(item.id) ?? 0) <= now;
      if (!this.singlePreviews) {
        const batch = this.photos.filter(due).slice(0, 8).map((item) => item.id);
        if (!batch.length) return;
        for (const id of batch) this.previewing.add(id);
        try {
          const found = await api<Record<string, string>>('previews', { id: this.project!.id, photos: batch });
          if (this.destroyed) return;
          for (const id of batch) {
            const current = this.photos.find((item) => item.id === id);
            const data = found?.[id];
            if (!current || current.url) continue;
            if (typeof data !== 'string' || !data) {
              this.previewRetry.set(id, Date.now() + 4000);
              continue;
            }
            const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
            current.url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
          }
          this.cd.markForCheck();
        } catch (e) {
          if (e === 404) {
            // Older servers only serve one preview at a time.
            this.singlePreviews = true;
            queueMicrotask(() => void this.previews(this.photos));
          } else {
            for (const id of batch) this.previewRetry.set(id, Date.now() + 4000);
            if (e === 401) return;
          }
        } finally {
          for (const id of batch) this.previewing.delete(id);
        }
        continue;
      }
      const ph = this.photos.find(due);
      if (!ph) return;
      this.previewing.add(ph.id);
      try {
        const b = await api<Blob>('preview', { id: this.project!.id, photo: ph.id });
        if (this.destroyed) return;
        if (!b.size) throw 500;
        const current = this.photos.find((item) => item.id === ph.id);
        if (current && !current.url) {
          current.url = URL.createObjectURL(b);
          this.cd.markForCheck();
        }
      } catch (e) {
        this.previewRetry.set(ph.id, Date.now() + 4000);
        if (e === 401) return;
      } finally {
        this.previewing.delete(ph.id);
      }
    }
  }
  share(revoke = false) {
    void this.run(async () => {
      const p = this.project!,
        r = await api<{ token: string; expires: string }>('link', { id: p.id, revoke });
      this.link = revoke ? '' : location.origin + '/collect#' + r.token;
      this.resetCopy();
      p.token = revoke ? undefined : r.token;
      p.expires = r.expires || null;
      if (!revoke) this.analytics.track('link_generated', { experience: p.experience });
    });
  }
  copyState: '' | 'copied' | 'failed' = '';
  private copyTimer?: ReturnType<typeof setTimeout>;
  private resetCopy() {
    clearTimeout(this.copyTimer);
    this.copyState = '';
  }
  async copy() {
    const link = this.link;
    if (!link) return;
    let state: 'copied' | 'failed' = 'copied';
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      state = 'failed';
    }
    if (this.destroyed || link !== this.link) return;
    clearTimeout(this.copyTimer);
    this.copyState = state;
    this.cd.markForCheck();
    this.copyTimer = setTimeout(() => {
      this.copyState = '';
      this.cd.markForCheck();
    }, 2500);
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
    this.undoPhoto = photo;
    const previous = this.undoTimers.get(photo.id);
    if (previous) clearTimeout(previous);
    this.undoTimers.set(
      photo.id,
      setTimeout(() => void this.persistRemoval(photo), 6000),
    );
    this.working.emit(true);
    this.cd.markForCheck();
  }
  private async persistRemoval(photo: Photo) {
    if (this.removalInFlight.has(photo.id)) return;
    if (!this.pendingRemovals.some((item) => item.id === photo.id) || !this.project) return;
    const timer = this.undoTimers.get(photo.id);
    if (timer) clearTimeout(timer);
    this.undoTimers.delete(photo.id);
    this.removalInFlight.add(photo.id);
    try {
      await api('edit', {
        id: this.project.id,
        photo: photo.id,
        version: photo.version,
        remove: true,
        position: photo.position,
        note: photo.note,
        favorite: photo.favorite,
      });
      if (photo.url) URL.revokeObjectURL(photo.url);
      this.pendingRemovals = this.pendingRemovals.filter((item) => item.id !== photo.id);
      this.photos = this.photos.filter((item) => item.id !== photo.id);
      if (this.undoPhoto?.id === photo.id) this.undoPhoto = undefined;
      this.project.count = this.photos.length;
    } catch (e) {
      this.pendingRemovals = this.pendingRemovals.filter((item) => item.id !== photo.id);
      this.message = this.t('לא ניתן להסיר את התמונה. נסו שוב.', 'Could not remove the photo. Please retry.');
      if (e === 401) this.expired.emit();
    } finally {
      this.removalInFlight.delete(photo.id);
    }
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
  private uploaded = new Map<string, { url: string; thumb?: string }[]>();
  private local = new Map<File, UploadedFileReference>();
  private releaseLocal(file: File) {
    const url = this.local.get(file)?.lightboxPreviewUrl;
    if (url) URL.revokeObjectURL(url);
    this.local.delete(file);
  }
  private preparing: File[] = [];
  private localSequence = 0;
  private prepareWorkers = 0;
  private prepare(files: File[]) {
    this.preparing.push(...files);
    const device = navigator as Navigator & { deviceMemory?: number };
    const limit = navigator.maxTouchPoints > 0 ? 1 : (device.deviceMemory ?? 4) >= 8 ? 6 : 3;
    while (this.prepareWorkers < limit && this.prepareWorkers < this.preparing.length) {
      this.prepareWorkers++;
      void this.prepareNext().finally(() => this.prepareWorkers--);
    }
  }
  private async prepareNext() {
    while (!this.destroyed && this.preparing.length) {
      const file = this.preparing.shift()!;
      const tile = this.local.get(file);
      if (!tile) continue;
      try {
        const preview = await createImagePreviewSet(file);
        if (this.destroyed || (!this.local.has(file) && !this.sent.includes(tile)))
          URL.revokeObjectURL(preview.lightboxPreviewUrl);
        else Object.assign(tile, preview);
      } catch {
        reportPhotoStage('preview_failed', { name: file.name, type: file.type, category: 'preview' });
        /* A missing preview must not discard a valid photo. */
      }
      if (tile.thumbnailDataUrl || tile.lightboxPreviewUrl)
        reportPhotoStage('preview_succeeded', { name: file.name, type: file.type });
      this.cd.markForCheck();
    }
  }
  get gallery(): UploadedFileReference[] {
    return [
      ...this.placeholders,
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
        thumbnailDataUrl: ph.thumb || ph.url,
        lightboxPreviewUrl: ph.url,
      })),
    ];
  }
  removeById(id: string) {
    for (const [file, tile] of this.local) {
      if (tile.id !== id) continue;
      const queued = this.queue.find((item) => item.file === file);
      queued?.xhr?.abort();
      this.releaseLocal(file);
      this.waiting = this.waiting.filter((f) => f !== file);
      this.queue = this.queue.filter((u) => u.file !== file);
      if (tile.id) void deleteQueuedPhoto(this.queueScope, tile.id).catch(() => undefined);
      this.working.emit(this.hasPhotoChanges || this.unsent > 0);
      this.cd.markForCheck();
      return;
    }
    const ph = this.visiblePhotos.find((item) => item.id === id);
    if (!ph) return;
    if (this.order.includes(ph.id)) {
      this.removing = ph;
      this.removeDialog().nativeElement.showModal();
      return;
    }
    this.stageRemoval(ph);
  }
  retryById(id: string) {
    const item = this.queue.find((entry) => this.local.get(entry.file)?.id === id);
    if (!item) return;
    item.failed = undefined;
    item.done = false;
    item.active = false;
    const tile = this.local.get(item.file);
    if (tile) tile.status = 'pending';
    this.pumpUploads();
  }
  retryFailed() {
    for (const item of this.queue) {
      if (!item.failed || item.done) continue;
      item.failed = undefined;
      item.active = false;
      const tile = this.local.get(item.file);
      if (tile) tile.status = 'pending';
    }
    this.pumpUploads();
  }
  undoRemoval() {
    if (!this.undoPhoto) return;
    const timer = this.undoTimers.get(this.undoPhoto.id);
    if (timer) clearTimeout(timer);
    this.undoTimers.delete(this.undoPhoto.id);
    this.pendingRemovals = this.pendingRemovals.filter((photo) => photo.id !== this.undoPhoto?.id);
    this.undoPhoto = undefined;
    this.cd.markForCheck();
  }
  private readonly duplicateDialog = viewChild<ElementRef<HTMLDialogElement>>('duplicateDialog');
  private selection: File[] = [];
  private duplicates: File[] = [];
  private skipped = new Set<File>();
  private incoming: File[] = [];
  duplicateForAll = false;
  get duplicate() {
    return this.duplicates[0];
  }
  get moreDuplicates() {
    return Math.max(0, this.duplicates.length - 1);
  }
  choose(files: File[]) {
    this.placeholders = this.placeholders.filter(
      (tile) => !files.some((file) => (file.name || '') === tile.name && file.size === tile.sizeBytes),
    );
    if (this.duplicates.length) {
      this.incoming.push(...files);
      return;
    }
    const key = (name: string) => name.trim().toLowerCase();
    const known = new Set(this.gallery.map((tile) => key(tile.name)));
    const duplicates = files.filter((file) => {
      const name = key(file.name);
      if (known.has(name)) return true;
      known.add(name);
      return false;
    });
    if (!duplicates.length) {
      this.stage(files);
      return;
    }
    this.selection = files;
    this.duplicates = duplicates;
    this.skipped = new Set();
    this.duplicateForAll = false;
    this.cd.markForCheck();
    const dialog = this.duplicateDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }
  resolveDuplicate(keep: boolean) {
    if (!this.duplicates.length) return;
    const decided = this.duplicateForAll ? this.duplicates : this.duplicates.slice(0, 1);
    if (!keep) for (const file of decided) this.skipped.add(file);
    this.duplicates = this.duplicates.slice(decided.length);
    this.duplicateForAll = false;
    this.cd.markForCheck();
    if (this.duplicates.length) return;
    const files = this.selection.filter((file) => !this.skipped.has(file));
    this.selection = [];
    this.skipped = new Set();
    const dialog = this.duplicateDialog()?.nativeElement;
    if (dialog?.open) dialog.close();
    if (files.length) this.stage(files);
    if (this.incoming.length) {
      const next = this.incoming;
      this.incoming = [];
      this.choose(next);
    }
  }
  skipDuplicates() {
    if (!this.duplicates.length) return;
    this.duplicateForAll = true;
    this.resolveDuplicate(false);
  }
  private stage(files: File[]) {
    this.waiting.push(...files);
    this.working.emit(true);
    for (const file of files)
      this.local.set(file, {
        id: `local-${++this.localSequence}`,
        name: file.name,
        type: 'image',
        sizeBytes: file.size,
        storageKey: '',
        status: 'pending',
        uploader: this.t('טרם נשמרה', 'Not saved'),
      });
    this.cd.markForCheck();
    void this.prepare(files);
    for (const file of files) {
      const tile = this.local.get(file);
      if (tile && this.queueScope) void saveQueuedPhoto(this.queueScope, tile.id, file).catch(() => undefined);
    }
    this.pumpUploads();
  }
  submitFiles() {
    this.pumpUploads();
  }
  pumpUploads() {
    if (!this.canAutoUpload) {
      this.working.emit(this.hasPhotoChanges || this.unsent > 0);
      return;
    }
    const fresh = this.waiting.splice(0).map((file) => ({
      file,
      progress: 0,
      localId: this.local.get(file)?.id,
    }));
    this.queue.push(...fresh);
    const limit = navigator.maxTouchPoints > 0 ? 1 : 2;
    while (this.queue.filter((item) => item.active).length < limit) {
      const next = this.queue.find((item) => !item.done && !item.failed && !item.active);
      if (!next) break;
      next.active = true;
      void this.uploadOne(next).finally(() => {
        next.active = false;
        this.pumpUploads();
      });
    }
    this.working.emit(this.uploadingNow > 0 || this.failedUploads > 0);
    this.cd.markForCheck();
  }

  saving?: { items: Upload[]; removals: number; removed: number };
  get saveTotal() {
    return this.saving ? this.saving.items.length + this.saving.removals : 0;
  }
  get saveDone() {
    const s = this.saving;
    return s ? s.removed + s.items.filter((item) => item.done).length : 0;
  }
  get savePercent() {
    const s = this.saving;
    if (!s || !this.saveTotal) return 0;
    const units = s.items.reduce(
      (sum, item) => sum + (item.done || item.failed ? 1 : item.progress / 100),
      s.removed,
    );
    return Math.min(100, Math.floor((units / this.saveTotal) * 100));
  }
  send(items: Upload[]) {
    for (const item of items) {
      item.failed = undefined;
      item.done = false;
      item.active = false;
    }
    this.pumpUploads();
  }
  private async uploadOne(item: Upload) {
    if (this.destroyed || this.guestFull) return;
    const p = this.project;
    const tile = this.local.get(item.file);
    if (tile) {
      tile.status = 'uploading';
      tile.progress = undefined;
    }
    item.failed = undefined;
    this.cd.markForCheck();
    try {
      if (item.file.type.startsWith('video/')) throw 415;
      if (item.file.size > 50 * 1024 * 1024) throw 413;
      let source = item.file;
      try {
        source = await cloneUploadFile(item.file);
      } catch {
        source = item.file;
      }
      let compressed = source;
      try {
        compressed = await compressImageForUpload(source);
        reportPhotoStage('compress_succeeded', { name: source.name, type: source.type });
      } catch {
        reportPhotoStage('compress_failed', { name: source.name, type: source.type, category: 'compress' });
        compressed = source;
      }
      this.cd.markForCheck();
      reportPhotoStage('upload_started', { name: item.file.name, type: item.file.type });
      await retryUpload(
        () => this.upload(item, compressed),
        () => this.destroyed || !this.local.has(item.file),
      );
      item.done = true;
      reportPhotoStage('upload_succeeded', { name: item.file.name, type: item.file.type });
      if (tile) {
        tile.status = 'complete';
        tile.progress = undefined;
        tile.uploader = this.t('נשמרה', 'Saved');
        if (tile.id) void deleteQueuedPhoto(this.queueScope, tile.id).catch(() => undefined);
      }
      this.received++;
      if (!p && tile) {
        tile.readOnly = true;
        tile.uploader = this.t('מאת ', 'From ') + this.contributor.trim();
        this.sent.push(tile);
        this.local.delete(item.file);
        await this.refreshGuest(true);
      } else if (p) {
        if (tile?.lightboxPreviewUrl) {
          const list = this.uploaded.get(item.file.name) ?? [];
          list.push({ url: tile.lightboxPreviewUrl, thumb: tile.thumbnailDataUrl });
          this.uploaded.set(item.file.name, list);
        }
        await this.refresh(true).catch(() => undefined);
        if (this.photos.some((photo) => photo.filename === item.file.name) && tile) {
          this.local.delete(item.file);
        } else if (tile && !tile.lightboxPreviewUrl) {
          tile.status = 'complete';
          tile.uploader = this.t('נשמרה', 'Saved');
        }
        reportPhotoStage('persist_confirmed', { name: item.file.name, type: item.file.type });
      }
    } catch (e) {
      if (!this.local.has(item.file)) return;
      if (tile) tile.status = 'error';
      item.failed = Number(e) || 500;
      reportPhotoStage('upload_failed', {
        name: item.file.name,
        type: item.file.type,
        category: item.failed === 401 || item.failed === 403 ? 'auth' : item.failed === 422 ? 'limit' : 'network',
      });
      if (item.failed === 401) this.expired.emit();
      this.message =
        this.t('העלאה נכשלה. אפשר לנסות שוב. מזהה: ', 'Upload failed. You can retry. Reference: ') +
        photoCorrelationId();
    }
    this.queue = this.queue.filter((entry) => !entry.done);
    if (!this.uploadingNow && !this.failedUploads && this.project)
      this.message = this.t('כל התמונות נשמרו', 'All photos saved');
    this.working.emit(this.uploadingNow > 0 || this.failedUploads > 0);
    this.cd.markForCheck();
  }
  private async commitRemovals() {
    for (const ph of [...this.pendingRemovals]) await this.persistRemoval(ph);
  }
  upload(item: Upload, file: File) {
    return new Promise<void>((resolve, reject) => {
      if (!this.rights || file.size > 15 * 1024 * 1024) {
        reject(413);
        return;
      }
      const req = new XMLHttpRequest();
      item.xhr = req;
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
        if (!e.lengthComputable) return;
        item.progress = Math.max(item.progress, Math.min(95, 15 + Math.round((e.loaded / (file.size || 1)) * 80)));
        const tile = this.local.get(item.file);
        if (tile) tile.progress = item.progress;
        this.cd.markForCheck();
      };
      req.onload = () => (req.status === 200 ? resolve() : reject(req.status));
      req.onerror = req.ontimeout = () => reject(500);
      req.onabort = () => reject(499);
      req.send(file);
    });
  }
}
