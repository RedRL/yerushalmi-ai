const SAMPLE = 24;

function isBlank(data: Uint8ClampedArray, step = 4): boolean {
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] > 0 && (data[i] > 2 || data[i + 1] > 2 || data[i + 2] > 2)) return false;
  }
  return true;
}

/** Returns true when a canvas holds no visible image, as happens after a failed GPU draw. */
export function isBlankCanvas(canvas: HTMLCanvasElement, readable = false): boolean {
  const ctx = canvas.getContext('2d') as (CanvasRenderingContext2D & { isContextLost?: () => boolean }) | null;
  if (!ctx || ctx.isContextLost?.()) return true;
  if (readable) {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return isBlank(data, 4 * Math.max(1, Math.floor(data.length / 4 / (SAMPLE * SAMPLE))));
  }
  const sample = document.createElement('canvas');
  sample.width = SAMPLE;
  sample.height = SAMPLE;
  const sctx = sample.getContext('2d', { willReadFrequently: true });
  if (!sctx) return true;
  sctx.drawImage(canvas, 0, 0, SAMPLE, SAMPLE);
  return isBlank(sctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
}

/** Draws an image onto an opaque white canvas, or throws when the draw produced nothing. */
export function drawImageCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  readable = false,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = readable ? canvas.getContext('2d', { willReadFrequently: true }) : canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (isBlankCanvas(canvas, readable)) throw new Error('Blank canvas');
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}
