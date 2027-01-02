import type { UploadedFileReference } from '../models/upload.model';
import { isHeicLikeFile } from './file-type.util';
import { drawImageCanvas, releaseCanvas } from './canvas-image.util';

const TILE_MAX_EDGE_PX = 240;
const TILE_QUALITY = 0.72;
const DECODE_TIMEOUT_MS = 15000;
const HEIC_CONVERT_TIMEOUT_MS = 30000;
const HEIC_JPEG_QUALITY = 0.82;

export interface ImagePreviewSet {
  thumbnailDataUrl: string;
  lightboxPreviewUrl: string;
}

function canvasFromSize(width: number, height: number, maxEdgePx: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdgePx / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

function drawToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxEdgePx: number,
): HTMLCanvasElement {
  const canvas = canvasFromSize(width, height, maxEdgePx);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image for preview'));
    image.src = url;
  });
}

function renderFromSource(source: CanvasImageSource, width: number, height: number): string {
  if (!width || !height) throw new Error('Empty image');
  const scale = Math.min(1, TILE_MAX_EDGE_PX / Math.max(width, height));
  const tile = drawImageCanvas(source, width * scale, height * scale, true);
  try {
    const url = tile.toDataURL('image/jpeg', TILE_QUALITY);
    if (!url.startsWith('data:image/jpeg')) throw new Error('Failed to encode image preview');
    return url;
  } finally {
    releaseCanvas(tile);
  }
}

/** Most browsers cannot decode HEIC; convert to JPEG in-browser for previews only. */
async function convertHeicToJpegFile(file: File): Promise<File> {
  const { default: heic2any } = await import('heic2any');
  const result = await withTimeout(
    heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: HEIC_JPEG_QUALITY,
    }),
    HEIC_CONVERT_TIMEOUT_MS,
    'heic-convert-timeout',
  );
  const blob = Array.isArray(result) ? result[0] : result;
  if (!(blob instanceof Blob)) {
    throw new Error('HEIC conversion failed');
  }
  const name = file.name.replace(/\.[^.]+$/i, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}

async function renderFile(file: File, url: string): Promise<string> {
  if (typeof createImageBitmap !== 'undefined') {
    const pending = Promise.resolve().then(() => createImageBitmap(file, { imageOrientation: 'from-image' }));
    try {
      const bitmap = await withTimeout(pending, DECODE_TIMEOUT_MS, 'preview-timeout');
      try {
        return renderFromSource(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close();
      }
    } catch {
      void pending.then((bitmap) => bitmap.close(), () => undefined);
      // Some mobile bitmaps fail here; try a regular image decode next.
    }
  }
  const image = await withTimeout(loadHtmlImage(url), DECODE_TIMEOUT_MS, 'preview-timeout');
  await image.decode?.().catch(() => undefined);
  return renderFromSource(image, image.naturalWidth, image.naturalHeight);
}

/**
 * Small JPEG tile plus the original image for the lightbox.
 * When rendering fails, the original image is used for both.
 */
export async function createImagePreviewSet(file: File): Promise<ImagePreviewSet> {
  try {
    return await previewFromFile(file);
  } catch (error) {
    if (!isHeicLikeFile(file)) throw error;
    return previewFromFile(await convertHeicToJpegFile(file));
  }
}

async function previewFromFile(decodable: File): Promise<ImagePreviewSet> {
  const lightboxPreviewUrl = URL.createObjectURL(decodable);
  try {
    return { thumbnailDataUrl: await renderFile(decodable, lightboxPreviewUrl), lightboxPreviewUrl };
  } catch {
    try {
      await withTimeout(loadHtmlImage(lightboxPreviewUrl), DECODE_TIMEOUT_MS, 'preview-timeout');
      return { thumbnailDataUrl: lightboxPreviewUrl, lightboxPreviewUrl };
    } catch (error) {
      URL.revokeObjectURL(lightboxPreviewUrl);
      throw error;
    }
  }
}

/** Compact JPEG for small tiles, cheap enough to stay decoded while scrolling. */
export async function createSmallThumbnail(url: string, maxEdgePx = 160): Promise<string> {
  const image = await withTimeout(loadHtmlImage(url), DECODE_TIMEOUT_MS, 'preview-timeout');
  await image.decode?.().catch(() => undefined);
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) throw new Error('Empty image');
  const scale = Math.min(1, maxEdgePx / Math.max(width, height));
  const tile = drawImageCanvas(image, width * scale, height * scale, true);
  try {
    const small = tile.toDataURL('image/jpeg', TILE_QUALITY);
    if (!small.startsWith('data:image/jpeg')) throw new Error('Failed to encode image preview');
    return small;
  } finally {
    releaseCanvas(tile);
  }
}

/** Small JPEG data URL for gallery tiles. Not persisted — localStorage quota is too small on mobile. */
export async function createImageThumbnailDataUrl(file: File): Promise<string> {
  const previews = await createImagePreviewSet(file);
  if (previews.thumbnailDataUrl !== previews.lightboxPreviewUrl) URL.revokeObjectURL(previews.lightboxPreviewUrl);
  return previews.thumbnailDataUrl;
}

/** First-frame JPEG data URL for gallery tiles. */
export async function createVideoThumbnailDataUrl(
  file: File,
  maxEdgePx = 160,
  quality = 0.72,
): Promise<string> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Failed to load video for thumbnail'));
      video.src = url;
      video.load();
    });

    const seekTo = Number.isFinite(video.duration) && video.duration > 0
      ? Math.min(0.15, video.duration * 0.05)
      : 0;
    if (video.currentTime !== seekTo) {
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        video.currentTime = seekTo;
      });
    }

    const width = video.videoWidth || maxEdgePx;
    const height = video.videoHeight || maxEdgePx;
    const canvas = drawToCanvas(video, width, height, maxEdgePx);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export function resolveUploadedFileTileUrl(
  file: Pick<UploadedFileReference, 'previewUrl' | 'thumbnailDataUrl' | 'lightboxPreviewUrl' | 'url' | 'type' | 'name'>,
): string | undefined {
  if (file.thumbnailDataUrl) return file.thumbnailDataUrl;
  if (file.type === 'image' && file.url?.startsWith('http')) return file.url;
  return undefined;
}

export function resolveUploadedFileLightboxUrl(
  file: Pick<UploadedFileReference, 'previewUrl' | 'thumbnailDataUrl' | 'lightboxPreviewUrl' | 'url' | 'type' | 'name'>,
): string | undefined {
  if (file.lightboxPreviewUrl) return file.lightboxPreviewUrl;
  if (file.previewUrl && !isHeicLikeFile(file)) return file.previewUrl;
  if (file.thumbnailDataUrl) return file.thumbnailDataUrl;
  if (file.type === 'image' && file.url?.startsWith('http')) return file.url;
  return undefined;
}

export function resolveUploadedFilePreviewUrl(
  file: Pick<UploadedFileReference, 'previewUrl' | 'thumbnailDataUrl' | 'lightboxPreviewUrl' | 'url' | 'type' | 'name'>,
): string | undefined {
  return resolveUploadedFileLightboxUrl(file);
}
