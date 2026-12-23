import type { VideoLengthId } from '../../shared/models/pricing.model';

/**
 * Photo counts scale with finished video length.
 * Anchor at 3 minutes: recommended 60–100 photos, hard max 120.
 */
export const MIN_IMAGES_PER_VIDEO_MINUTE = 20;

/** Upper end of the recommended range shown in customer-facing copy (100 at 3 min). */
export const RECOMMENDED_MAX_IMAGES_PER_VIDEO_MINUTE = 100 / 3;

/** Hard maximum photos allowed per minute of finished video (40 × 3 min = 120). */
export const MAX_IMAGES_PER_VIDEO_MINUTE = 40;

/** Maximum customer-supplied clips allowed per minute of finished video. */
export const MAX_VIDEOS_PER_VIDEO_MINUTE = 3;

/** Maximum duration of each uploaded clip, in seconds. */
export const MAX_VIDEO_DURATION_SECONDS = 30;

/** Keep in sync with server upload-requirements.ts. */
export const MAX_IMAGE_UPLOAD_MB = 50;
export const MAX_VIDEO_UPLOAD_MB = 300;

/** Longest selectable video length in the configurator. */
export const MAX_SUPPORTED_VIDEO_LENGTH_ID: VideoLengthId = 'long';

/** Representative minutes used for photo/clip caps at each length tier. */
const LENGTH_MINUTES: Record<VideoLengthId, number> = {
  short: 1.5,
  medium: 2.5,
  long: 4.5,
};

export function videoLengthIdToMinutes(lengthId: VideoLengthId): number {
  return LENGTH_MINUTES[lengthId] ?? 2.5;
}

export function getMinimumImageCountForVideoLength(lengthId: VideoLengthId): number {
  return Math.ceil(videoLengthIdToMinutes(lengthId) * MIN_IMAGES_PER_VIDEO_MINUTE);
}

export function getRecommendedMaxImageCountForVideoLength(lengthId: VideoLengthId): number {
  return Math.ceil(videoLengthIdToMinutes(lengthId) * RECOMMENDED_MAX_IMAGES_PER_VIDEO_MINUTE);
}

export function getMaximumImageCountForVideoLength(lengthId: VideoLengthId): number {
  return Math.ceil(videoLengthIdToMinutes(lengthId) * MAX_IMAGES_PER_VIDEO_MINUTE);
}

/** Hard cap on photos per inquiry — max allowed at longest video length (180 at long / 4.5 min). */
export const MAX_UPLOADED_IMAGES_PER_INQUIRY = getMaximumImageCountForVideoLength(
  MAX_SUPPORTED_VIDEO_LENGTH_ID,
);

export function getMaximumVideoCountForVideoLength(lengthId: VideoLengthId): number {
  return Math.ceil(videoLengthIdToMinutes(lengthId) * MAX_VIDEOS_PER_VIDEO_MINUTE);
}

/** Hard cap on short clips per inquiry — max allowed at longest video length. */
export const MAX_UPLOADED_VIDEOS_PER_INQUIRY = getMaximumVideoCountForVideoLength(
  MAX_SUPPORTED_VIDEO_LENGTH_ID,
);

export const MAX_UPLOADED_FILES_PER_INQUIRY =
  MAX_UPLOADED_IMAGES_PER_INQUIRY + MAX_UPLOADED_VIDEOS_PER_INQUIRY;
