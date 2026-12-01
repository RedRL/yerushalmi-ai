import type { UploadedFileReference } from '../../../shared/models/upload.model';

export function isOrderedUpload(file: UploadedFileReference): boolean {
  return typeof file.sortOrder === 'number' && file.sortOrder > 0;
}

/** Reassign contiguous 1-based sortOrder for ordered files only. */
export function renumberOrderedUploads(files: UploadedFileReference[]): UploadedFileReference[] {
  const ordered = files
    .filter(isOrderedUpload)
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const orderById = new Map(ordered.map((file, index) => [file.id, index + 1]));

  return files.map((file) => {
    const next = orderById.get(file.id);
    if (next === undefined) {
      if (file.sortOrder == null) return file;
      return { ...file, sortOrder: null };
    }
    if (file.sortOrder === next) return file;
    return { ...file, sortOrder: next };
  });
}

export function addUploadToOrder(files: UploadedFileReference[], id: string): UploadedFileReference[] {
  const target = files.find((file) => file.id === id);
  if (!target || isOrderedUpload(target)) return files;
  const nextOrder = files.filter(isOrderedUpload).length + 1;
  return renumberOrderedUploads(
    files.map((file) => (file.id === id ? { ...file, sortOrder: nextOrder } : file)),
  );
}

export function removeUploadFromOrder(files: UploadedFileReference[], id: string): UploadedFileReference[] {
  return renumberOrderedUploads(
    files.map((file) => (file.id === id ? { ...file, sortOrder: null } : file)),
  );
}

export function moveOrderedUpload(
  files: UploadedFileReference[],
  id: string,
  direction: 'up' | 'down',
): UploadedFileReference[] {
  const ordered = files
    .filter(isOrderedUpload)
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const index = ordered.findIndex((file) => file.id === id);
  if (index < 0) return files;
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= ordered.length) return files;

  const current = ordered[index]!;
  const other = ordered[swapWith]!;
  const currentOrder = current.sortOrder;
  const otherOrder = other.sortOrder;

  return files.map((file) => {
    if (file.id === current.id) return { ...file, sortOrder: otherOrder };
    if (file.id === other.id) return { ...file, sortOrder: currentOrder };
    return file;
  });
}

export function setUploadNote(
  files: UploadedFileReference[],
  id: string,
  note: string,
): UploadedFileReference[] {
  return files.map((file) => (file.id === id ? { ...file, note } : file));
}
