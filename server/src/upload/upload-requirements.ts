import { normalizeLengthId } from '../pricing/pricing.config';
import type { VideoLengthId } from '../pricing/pricing.types';

import counts from '../journey/quantities.json';
export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024;
export function maxUploadBytesForKind(kind: 'image' | 'video' | 'audio') {
  return kind === 'image' ? MAX_IMAGE_UPLOAD_BYTES : 0;
}
export const MAX_SUPPORTED_VIDEO_LENGTH_ID: VideoLengthId = 'long';

export const getMinimumImageCountForVideoLength = (id: VideoLengthId) => counts[id].min;
export const getMaximumImageCountForVideoLength = (id: VideoLengthId) => counts[id].max;
export const MAX_UPLOADED_FILES_PER_INQUIRY = counts.long.max;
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
