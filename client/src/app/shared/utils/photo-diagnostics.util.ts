import { journeyBaseUrl } from '../../../environments/journey-api';

const STAGES = [
  'picker_opened',
  'selection_received',
  'selection_empty',
  'read_started',
  'read_succeeded',
  'read_failed',
  'preview_succeeded',
  'preview_failed',
  'compress_succeeded',
  'compress_failed',
  'upload_started',
  'upload_succeeded',
  'upload_failed',
  'persist_confirmed',
  'picker_returned_without_selection',
] as const;

export type PhotoDiagnosticStage = (typeof STAGES)[number];

const SAFE_CATEGORIES = new Set([
  'timeout',
  'unreadable',
  'empty',
  'network',
  'auth',
  'limit',
  'invalid',
  'quota',
  'preview',
  'compress',
  'cancelled',
  'unknown',
]);

let correlation = '';

export function photoCorrelationId() {
  if (!correlation) correlation = Math.random().toString(36).slice(2, 10);
  return correlation;
}

export function resetPhotoCorrelation() {
  correlation = '';
}

function kindOf(type: string, name: string) {
  const mime = type.toLowerCase();
  const lower = name.toLowerCase();
  if (mime.includes('heic') || lower.endsWith('.heic')) return 'heic';
  if (mime.includes('heif') || lower.endsWith('.heif')) return 'heif';
  if (mime.includes('png') || lower.endsWith('.png')) return 'png';
  if (mime.includes('webp') || lower.endsWith('.webp')) return 'webp';
  if (mime.includes('jpeg') || mime.includes('jpg') || /\.jpe?g$/.test(lower)) return 'jpeg';
  if (!mime) return 'missing-mime';
  return 'other';
}

/** Privacy-safe operational diagnostics. Never includes filenames, tokens, or image bytes. */
export function reportPhotoStage(
  stage: PhotoDiagnosticStage,
  detail: { count?: number; category?: string; kind?: string; name?: string; type?: string } = {},
) {
  const category = detail.category && SAFE_CATEGORIES.has(detail.category) ? detail.category : undefined;
  const payload = {
    correlation: photoCorrelationId(),
    stage,
    count: typeof detail.count === 'number' ? Math.max(0, Math.min(200, Math.round(detail.count))) : undefined,
    category,
    kind: detail.kind || (detail.name || detail.type ? kindOf(detail.type || '', detail.name || '') : undefined),
  };
  try {
    void fetch(journeyBaseUrl + '/photo-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Journey': '1' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* Diagnostics must never interrupt photo handling. */
  }
}
