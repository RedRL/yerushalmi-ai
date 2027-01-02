import type { UploadedFileKind } from '../models/upload.model';
import { resolveFileMimeType } from './file-type.util';

const DB_NAME = 'yerushalmi-upload-files';
const DB_VERSION = 1;
const STORE_NAME = 'files';
const READ_TIMEOUT_MS = 45000;

interface StoredUploadFileRecord {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  fileType: UploadedFileKind;
}

function openUploadFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error('Failed to open upload file store'));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openUploadFileDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, mode);
        const store = transaction.objectStore(STORE_NAME);
        const request = run(store);

        request.onerror = () => reject(request.error ?? new Error('Upload file store operation failed'));
        request.onsuccess = () => resolve(request.result as T);

        transaction.oncomplete = () => db.close();
        transaction.onerror = () => reject(transaction.error ?? new Error('Upload file store transaction failed'));
      }),
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('File read timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function sniffMime(bytes: ArrayBuffer): string | undefined {
  const u = new Uint8Array(bytes);
  if (u.length >= 3 && u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return 'image/jpeg';
  if (u.length >= 8 && u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return 'image/png';
  if (u.length >= 12 && u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x45)
    return 'image/webp';
  if (u.length >= 12) {
    const brand = String.fromCharCode(u[4], u[5], u[6], u[7], u[8], u[9], u[10], u[11]);
    if (/^ftyp(heic|heix|heif|mif1|msf1|heim|heis)/.test(brand)) return 'image/heic';
  }
  return undefined;
}

function readWithFileReader(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const timer = setTimeout(() => {
      reader.abort();
      reject(new Error('File read timed out'));
    }, READ_TIMEOUT_MS);
    reader.onloadend = () => {
      clearTimeout(timer);
      const result = reader.result;
      if (result instanceof ArrayBuffer && result.byteLength) resolve(result);
      else reject(reader.error ?? new Error('Incomplete file read'));
    };
    try {
      reader.readAsArrayBuffer(file);
    } catch (error) {
      clearTimeout(timer);
      reject(error);
    }
  });
}

async function readFileBytes(file: File): Promise<ArrayBuffer> {
  try {
    const buffer = await withTimeout(file.arrayBuffer(), READ_TIMEOUT_MS);
    if (buffer.byteLength) return buffer;
  } catch {
    /* iCloud-backed Safari files can stall or report a stale size. */
  }
  return readWithFileReader(file);
}

/** Copies a picker File into a durable File. iOS can invalidate the original after the input event. */
export async function cloneUploadFile(file: File): Promise<File> {
  const buffer = await readFileBytes(file);
  const sniffed = sniffMime(buffer);
  const type = sniffed || resolveFileMimeType(file);
  const name = file.name?.trim() || (type === 'image/jpeg' ? 'photo.jpg' : type === 'image/png' ? 'photo.png' : 'photo');
  return new File([buffer], name, {
    type,
    lastModified: file.lastModified || Date.now(),
  });
}

/** Persists a selected file locally until the inquiry is submitted. */
export async function saveUploadFile(id: string, file: File, fileType: UploadedFileKind): Promise<void> {
  const record: StoredUploadFileRecord = {
    id,
    blob: file,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    fileType,
  };
  await runTransaction('readwrite', (store) => store.put(record));
}

/** Loads a previously selected file after refresh. */
export async function getUploadFile(id: string): Promise<File | null> {
  const record = await runTransaction<StoredUploadFileRecord | undefined>('readonly', (store) => store.get(id));
  if (!record) return null;
  return new File([record.blob], record.name, { type: record.mimeType });
}

export async function deleteUploadFile(id: string): Promise<void> {
  await runTransaction('readwrite', (store) => store.delete(id));
}

export async function clearUploadFileStore(): Promise<void> {
  await runTransaction('readwrite', (store) => store.clear());
}

export async function hasUploadFile(id: string): Promise<boolean> {
  const record = await runTransaction<StoredUploadFileRecord | undefined>('readonly', (store) => store.get(id));
  return Boolean(record);
}
