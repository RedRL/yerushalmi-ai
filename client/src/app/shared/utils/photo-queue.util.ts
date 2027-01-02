const DB_NAME = 'yerushalmi-photo-queue';
const DB_VERSION = 1;
const STORE = 'pending';
const MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;

export interface QueuedPhotoRecord {
  id: string;
  scope: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error('Failed to open photo queue'));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('scope', 'scope', { unique: false });
      }
    };
  });
}

function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = run(tx.objectStore(STORE));
        request.onerror = () => reject(request.error ?? new Error('Photo queue operation failed'));
        request.onsuccess = () => resolve(request.result as T);
        tx.oncomplete = () => db.close();
        tx.onerror = () => reject(tx.error ?? new Error('Photo queue transaction failed'));
      }),
  );
}

/** Best-effort local queue. Normal uploads must not depend on IndexedDB. */
export async function saveQueuedPhoto(scope: string, id: string, file: File): Promise<void> {
  if (!scope) return;
  const record: QueuedPhotoRecord = {
    id: scope + ':' + id,
    scope,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    blob: file,
    createdAt: Date.now(),
  };
  await transact('readwrite', (store) => store.put(record));
}

export async function deleteQueuedPhoto(scope: string, id: string): Promise<void> {
  if (!scope) return;
  await transact('readwrite', (store) => store.delete(scope + ':' + id));
}

export async function listQueuedPhotos(scope: string): Promise<File[]> {
  if (!scope) return [];
  const records = await transact<QueuedPhotoRecord[]>('readonly', (store) => store.index('scope').getAll(scope));
  const now = Date.now();
  const files: File[] = [];
  for (const record of records ?? []) {
    if (now - record.createdAt > MAX_AGE_MS) {
      void deleteQueuedPhoto(scope, record.id.slice(scope.length + 1)).catch(() => undefined);
      continue;
    }
    files.push(new File([record.blob], record.name, { type: record.mimeType, lastModified: record.createdAt }));
  }
  return files;
}

export async function clearQueuedPhotos(scope?: string): Promise<void> {
  if (!scope) {
    await transact('readwrite', (store) => store.clear());
    return;
  }
  const records = await transact<QueuedPhotoRecord[]>('readonly', (store) => store.index('scope').getAll(scope));
  await Promise.all((records ?? []).map((record) => transact('readwrite', (store) => store.delete(record.id))));
}
