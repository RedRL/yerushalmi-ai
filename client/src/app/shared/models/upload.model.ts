export type UploadedFileKind = 'image' | 'video' | 'audio';

export type UploadStatus = 'pending' | 'uploading' | 'complete' | 'error';

export interface UploadedFileReference {
  id: string;
  type: UploadedFileKind;
  name: string;
  uploader?: string;
  readOnly?: boolean;
  sizeBytes: number;
  storageKey: string;
  url?: string;
  status: UploadStatus;
  /** Actual upload ratio 0-100 when the browser reports it. */
  progress?: number;
  /** Duration in seconds for video files (client-measured). */
  durationSeconds?: number;
  /** Local preview URL (object URL) - must be revoked with URL.revokeObjectURL on cleanup. */
  previewUrl?: string;
  /** In-session JPEG thumbnail for gallery tiles. Not written to localStorage. */
  thumbnailDataUrl?: string;
  /** In-session medium JPEG blob URL for the lightbox. Not written to localStorage. */
  lightboxPreviewUrl?: string;
  /** In-memory file handle for the current session (not persisted). */
  file?: File;
  errorMessageHe?: string;
  /** Optional short note for who/context in the media. */
  note?: string;
  /**
   * 1-based position when the customer opted this file into a preferred sequence.
   * Undefined / null means no preferred order.
   */
  sortOrder?: number | null;
}
