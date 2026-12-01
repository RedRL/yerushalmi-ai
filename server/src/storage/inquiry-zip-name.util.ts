import { sanitizeUploadFileName } from './storage-key.util';

export function buildInquiryZipFileName(file: {
  name: string;
  note?: string | null;
  sortOrder?: number | null;
}): string {
  const original = sanitizeUploadFileName(file.name);
  const dot = original.lastIndexOf('.');
  const ext = dot > 0 ? original.slice(dot) : '';
  const originalBase = (dot > 0 ? original.slice(0, dot) : original).trim() || 'file';
  const note = file.note?.trim();
  const fromNote = note ? sanitizeUploadFileName(note).replace(/\.[^.]+$/u, '').trim() : '';
  const label = (fromNote || originalBase).slice(0, 120) || 'file';

  if (typeof file.sortOrder === 'number' && file.sortOrder > 0) {
    return `${String(Math.trunc(file.sortOrder)).padStart(2, '0')}_${label}${ext}`;
  }

  return `${label}${ext}`;
}

/** Ensure ZIP entry basenames are unique within a folder. */
export function uniquifyZipFileNames(names: string[]): string[] {
  const used = new Map<string, number>();

  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    const count = used.get(name) ?? 0;
    used.set(name, count + 1);
    if (count === 0) return name;
    return `${base}_${count + 1}${ext}`;
  });
}
