import { normalizeLengthId } from '../pricing/pricing.config';
import type { VideoLengthId } from '../pricing/pricing.types';

/** Keep in sync with client upload-requirements.config.ts — 120 max at 3 minutes. */
export const MIN_IMAGES_PER_VIDEO_MINUTE = 20;

/** Upper end of the recommended range (100 at 3 min). */
export const RECOMMENDED_MAX_IMAGES_PER_VIDEO_MINUTE = 100 / 3;

/** Hard maximum photos allowed per minute of finished video (40 × 3 min = 120). */
export const MAX_IMAGES_PER_VIDEO_MINUTE = 40;

/** Maximum customer-supplied clips allowed per minute of finished video. */
export const MAX_VIDEOS_PER_VIDEO_MINUTE = 3;

/** Maximum duration of each uploaded clip, in seconds. */
export const MAX_VIDEO_DURATION_SECONDS = 30;

/** Server-side upload size caps. Client selection uses the same values. */
export const MAX_IMAGE_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 300 * 1024 * 1024;

export function maxUploadBytesForKind(kind: 'image' | 'video' | 'audio'): number {
  return kind === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;
}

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

/** Hard cap on photos per inquiry — max allowed at longest video length (180 at 4.5 min). */
export const MAX_UPLOADED_IMAGES_PER_INQUIRY = getMaximumImageCountForVideoLength(
  MAX_SUPPORTED_VIDEO_LENGTH_ID,
);

export function getMaximumVideoCountForVideoLength(lengthId: VideoLengthId): number {
  return Math.ceil(videoLengthIdToMinutes(lengthId) * MAX_VIDEOS_PER_VIDEO_MINUTE);
}

export const MAX_UPLOADED_VIDEOS_PER_INQUIRY = getMaximumVideoCountForVideoLength(
  MAX_SUPPORTED_VIDEO_LENGTH_ID,
);

export const MAX_UPLOADED_FILES_PER_INQUIRY =
  MAX_UPLOADED_IMAGES_PER_INQUIRY + MAX_UPLOADED_VIDEOS_PER_INQUIRY;

export function isVideoLengthId(value: string | undefined): value is VideoLengthId {
  return value === 'short' || value === 'medium' || value === 'long';
}

export function resolveVideoLengthForUploadValidation(params: {
  mainProduct: 'song_only' | 'video_existing_song' | 'video_new_song';
  songLength?: string;
  videoLength?: VideoLengthId;
}): VideoLengthId {
  const songLength = normalizeLengthId(params.songLength);
  if (params.mainProduct === 'video_new_song' && songLength) {
    return songLength;
  }
  const videoLength = normalizeLengthId(params.videoLength);
  if (videoLength) {
    return videoLength;
  }
  return 'short';
}
