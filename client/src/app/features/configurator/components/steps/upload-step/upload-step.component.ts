import { ChangeDetectionStrategy, Component, computed, effect, HostListener, inject, OnDestroy, signal, viewChild, viewChildren } from '@angular/core';
import { AnalyticsService } from '../../../../../core/analytics/analytics.service';
import { FIELD_LIMITS } from '../../../../../core/config/field-limits.config';
import {
  MAX_IMAGE_UPLOAD_MB,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_UPLOAD_MB,
} from '../../../../../core/config/upload-requirements.config';
import { LocaleService } from '../../../../../core/i18n/locale.service';
import { FileUploadComponent } from '../../../../../shared/components/file-upload/file-upload.component';
import type { UploadedFileKind, UploadedFileReference } from '../../../../../shared/models/upload.model';
import { createImagePreviewSet, createVideoThumbnailDataUrl } from '../../../../../shared/utils/image-thumbnail.util';
import { saveUploadFile } from '../../../../../shared/utils/upload-file-store.util';
import { readVideoDurationSeconds } from '../../../../../shared/utils/video-duration.util';
import { yieldToMain } from '../../../../../shared/utils/yield-to-main.util';
import { ConfiguratorStoreService } from '../../../state/configurator-store.service';
import { isOrderedUpload } from '../../../state/upload-organize.util';

@Component({
  selector: 'app-upload-step',
  imports: [FileUploadComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload-step.component.html',
  styleUrl: './upload-step.component.scss',
})
export class UploadStepComponent implements OnDestroy {
  readonly store = inject(ConfiguratorStoreService);
  private readonly analytics = inject(AnalyticsService);
  readonly i18n = inject(LocaleService);
  readonly limits = FIELD_LIMITS;
  readonly maxImageUploadMb = MAX_IMAGE_UPLOAD_MB;
  readonly maxVideoUploadMb = MAX_VIDEO_UPLOAD_MB;
  readonly videoErrors = signal<string[]>([]);
  readonly helpTab = signal<'image' | 'video' | null>(null);
  readonly activeTab = signal<'image' | 'video'>('image');
  private readonly uploads = viewChildren(FileUploadComponent);
  private readonly organizePreviewHost = viewChild<FileUploadComponent>('organizePreviewHost');
  private readonly previewJobs = new Set<string>();
  private helpHideTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      for (const file of this.store.uploadedFiles()) {
        if (file.file && !file.thumbnailDataUrl) {
          void this.ensureFilePreview(file.id);
        }
      }
    });
  }

  readonly imageFiles = computed(() => this.store.uploadedFiles().filter((file) => file.type === 'image'));
  readonly videoFiles = computed(() => this.store.uploadedFiles().filter((file) => file.type === 'video'));
  readonly organizeFiles = computed(() => {
    const files = this.store.uploadedFiles();
    const ordered = files
      .filter(isOrderedUpload)
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const unordered = files.filter((file) => !isOrderedUpload(file));
    return [...ordered, ...unordered];
  });
  readonly orderedCount = computed(() => this.store.uploadedFiles().filter(isOrderedUpload).length);
  readonly imageCountGuidance = computed(() =>
    this.i18n.tf('upload.imageGuidance', {
      min: this.store.minimumRequiredImages(),
      recommended: this.store.recommendedMaxImages(),
      max: this.store.maximumAllowedImages(),
    }),
  );
  readonly videoCountGuidance = computed(() =>
    this.i18n.tf('upload.videoGuidance', { max: this.store.maximumAllowedVideos() }),
  );

  isOrdered(file: UploadedFileReference): boolean {
    return isOrderedUpload(file);
  }

  thumbSrc(file: UploadedFileReference): string | null {
    return file.thumbnailDataUrl || file.previewUrl || file.lightboxPreviewUrl || null;
  }

  onNoteInput(id: string, event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.store.setUploadedFileNote(id, value);
  }

  addToOrder(id: string): void {
    this.store.addUploadedFileToOrder(id);
  }

  removeFromOrder(id: string): void {
    this.store.removeUploadedFileFromOrder(id);
  }

  moveUp(id: string): void {
    this.store.moveOrderedUploadedFile(id, 'up');
  }

  moveDown(id: string): void {
    this.store.moveOrderedUploadedFile(id, 'down');
  }

  canMoveUp(file: UploadedFileReference): boolean {
    return isOrderedUpload(file) && (file.sortOrder ?? 0) > 1;
  }

  canMoveDown(file: UploadedFileReference): boolean {
    if (!isOrderedUpload(file)) return false;
    return (file.sortOrder ?? 0) < this.orderedCount();
  }

  canPreview(file: UploadedFileReference): boolean {
    return this.organizePreviewHost()?.canPreview(file) ?? Boolean(this.thumbSrc(file));
  }

  openOrganizePreview(file: UploadedFileReference, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.organizePreviewHost()?.openPreview(file, event);
  }

  async onImagesSelected(files: File[]): Promise<void> {
    this.trackFilesAdded(files.length, files.length, 0);
    const added = files.map((file) => this.queueMediaFile(file, 'image'));
    for (const item of added) {
      await this.persistSelectedFile(item.id, item.file, 'image');
      await yieldToMain();
    }
  }

  async onVideosSelected(files: File[]): Promise<void> {
    const added = files.map((file) => this.queueMediaFile(file, 'video'));
    let accepted = 0;
    for (const item of added) {
      let durationSeconds: number;
      try {
        durationSeconds = await readVideoDurationSeconds(item.file);
      } catch {
        this.addVideoError(this.i18n.tf('upload.error.videoUnreadable', { name: item.file.name }));
        this.store.removeUploadedFile(item.id);
        continue;
      }

      if (durationSeconds > MAX_VIDEO_DURATION_SECONDS) {
        this.addVideoError(this.i18n.tf('upload.error.videoTooLong', { name: item.file.name }));
        this.store.removeUploadedFile(item.id);
        continue;
      }

      this.store.updateUploadedFile(item.id, { durationSeconds });
      accepted += 1;
      await this.persistSelectedFile(item.id, item.file, 'video');
      await yieldToMain();
    }
    this.trackFilesAdded(accepted, 0, accepted);
  }

  private trackFilesAdded(addedCount: number, imageCount: number, videoCount: number): void {
    if (addedCount < 1) return;
    const productId = this.store.mainProduct();
    this.analytics.track('files_added', {
      added_count: addedCount,
      image_count: imageCount,
      video_count: videoCount,
      product_id: productId ?? 'unset',
      experience: this.store.experienceMode(),
      page_section: 'configurator',
    });
  }

  onRemoveFile(id: string): void {
    void this.store.removeUploadedFile(id);
  }

  setActiveTab(kind: 'image' | 'video'): void {
    this.activeTab.set(kind);
    this.closeHelp();
    this.clearErrors();
  }

  usesHoverHelp(): boolean {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  toggleHelp(kind: 'image' | 'video', event: Event): void {
    event.stopPropagation();
    if (this.usesHoverHelp()) return;
    if (this.helpTab() === kind) {
      this.closeHelp();
      return;
    }
    this.openHelp(kind);
  }

  showHelp(kind: 'image' | 'video'): void {
    if (!this.usesHoverHelp()) return;
    this.openHelp(kind);
  }

  scheduleHideHelp(): void {
    if (!this.usesHoverHelp()) return;
    this.clearHelpHideTimeout();
    this.helpHideTimeout = setTimeout(() => this.closeHelp(), 120);
  }

  keepHelp(): void {
    if (!this.usesHoverHelp()) return;
    this.clearHelpHideTimeout();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.usesHoverHelp()) return;
    this.closeHelp();
  }

  ngOnDestroy(): void {
    this.clearHelpHideTimeout();
  }

  clearErrors(): void {
    this.videoErrors.set([]);
    for (const upload of this.uploads()) {
      upload.clearError();
    }
  }

  private addVideoError(message: string): void {
    this.videoErrors.update((current) => (current.includes(message) ? current : [...current, message]));
  }

  private openHelp(kind: 'image' | 'video'): void {
    this.clearHelpHideTimeout();
    this.helpTab.set(kind);
  }

  private closeHelp(): void {
    this.clearHelpHideTimeout();
    this.helpTab.set(null);
  }

  private clearHelpHideTimeout(): void {
    if (this.helpHideTimeout) {
      clearTimeout(this.helpHideTimeout);
      this.helpHideTimeout = null;
    }
  }

  private queueMediaFile(
    file: File,
    type: UploadedFileKind,
    durationSeconds?: number,
  ): { id: string; file: File } {
    const id = this.store.generateFileId();
    const previewUrl = URL.createObjectURL(file);
    const reference: UploadedFileReference = {
      id,
      type,
      name: file.name,
      sizeBytes: file.size,
      storageKey: '',
      status: 'pending',
      file,
      previewUrl,
      durationSeconds,
    };

    this.store.addUploadedFile(reference);
    return { id, file };
  }

  private async persistSelectedFile(id: string, file: File, type: UploadedFileKind): Promise<void> {
    await this.ensureFilePreview(id);
    try {
      await saveUploadFile(id, file, type);
    } catch {
      // Keep the in-memory File so same-session submit can still upload.
    }
  }

  private async ensureFilePreview(id: string): Promise<void> {
    if (this.previewJobs.has(id)) return;

    const reference = this.store.uploadedFiles().find((file) => file.id === id);
    if (!reference?.file || reference.thumbnailDataUrl) return;

    this.previewJobs.add(id);
    try {
      if (reference.type === 'image') {
        const previews = await createImagePreviewSet(reference.file);
        this.store.updateUploadedFile(id, {
          thumbnailDataUrl: previews.thumbnailDataUrl,
          lightboxPreviewUrl: previews.lightboxPreviewUrl,
          previewUrl: undefined,
        });
        return;
      }

      if (reference.type === 'video') {
        const thumbnailDataUrl = await createVideoThumbnailDataUrl(reference.file);
        this.store.updateUploadedFile(id, { thumbnailDataUrl });
      }
    } catch {
      // Tile spinner stays until a later retry or the user removes the file.
    } finally {
      this.previewJobs.delete(id);
    }
  }
}
