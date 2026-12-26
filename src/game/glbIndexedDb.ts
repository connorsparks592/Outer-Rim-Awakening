export const GLB_IDB_NAME = 'outer_rim_glb_models_db';
export const GLB_IDB_VERSION = 1;
export const GLB_IDB_STORE = 'glb_models';
export const ACTIVE_CHARACTER_IDB_SLOT = 'stormtrooper';

export interface StoredGlbModelMeta {
  filename?: string;
  name?: string;
  format?: 'glb' | 'fbx';
  triangles?: number;
  dimensions?: [number, number, number];
  boneNames?: string[];
  clipNames?: string[];
  updatedAt: number;
}

export interface StoredGlbModelRecord {
  slot: string;
  arrayBuffer: ArrayBuffer;
  meta: StoredGlbModelMeta;
}

function getIdbFactory(): IDBFactory | null {
  if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  return null;
}

function openGlbDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const factory = getIdbFactory();
    if (!factory) {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const req = factory.open(GLB_IDB_NAME, GLB_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(GLB_IDB_STORE)) {
        db.createObjectStore(GLB_IDB_STORE, { keyPath: 'slot' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
    req.onblocked = () => reject(new Error('IndexedDB open request was blocked.'));
  });
}

function toExactArrayBuffer(input: ArrayBuffer | ArrayBufferView): ArrayBuffer {
  if (input instanceof ArrayBuffer) {
    return input.slice(0);
  }
  const copy = new Uint8Array(input.byteLength);
  copy.set(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
  return copy.buffer;
}

/**
 * Persists a binary .glb (or .fbx) ArrayBuffer in IndexedDB under the given slot key.
 * Never stores binary data or blob: URLs in localStorage.
 */
export async function storeGlbModel(
  slot: string,
  arrayBuffer: ArrayBuffer,
  meta?: Partial<StoredGlbModelMeta>
): Promise<void> {
  if (!slot) throw new Error('Model slot key is required.');
  if (!arrayBuffer || arrayBuffer.byteLength < 12) {
    throw new Error('Cannot store empty or truncated .glb ArrayBuffer.');
  }

  const normalizedBuffer = toExactArrayBuffer(arrayBuffer);
  const record: StoredGlbModelRecord = {
    slot,
    arrayBuffer: normalizedBuffer,
    meta: {
      ...meta,
      updatedAt: Date.now(),
    },
  };

  const db = await openGlbDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GLB_IDB_STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write transaction aborted.'));
      const store = tx.objectStore(GLB_IDB_STORE);
      store.put(record);
    });
  } finally {
    db.close();
  }
}

/**
 * Reads a saved binary .glb ArrayBuffer + metadata from IndexedDB for the given slot.
 */
export async function loadGlbModelRecord(slot: string): Promise<StoredGlbModelRecord | null> {
  if (!slot) return null;
  if (!getIdbFactory()) return null;

  let db: IDBDatabase | null = null;
  try {
    db = await openGlbDatabase();
    return await new Promise<StoredGlbModelRecord | null>((resolve, reject) => {
      const tx = db!.transaction(GLB_IDB_STORE, 'readonly');
      const store = tx.objectStore(GLB_IDB_STORE);
      const req = store.get(slot);
      req.onsuccess = () => {
        const raw = req.result as Partial<StoredGlbModelRecord> | undefined;
        if (!raw || !raw.arrayBuffer) {
          resolve(null);
          return;
        }
        const buf =
          raw.arrayBuffer instanceof ArrayBuffer
            ? raw.arrayBuffer
            : ArrayBuffer.isView(raw.arrayBuffer)
            ? toExactArrayBuffer(raw.arrayBuffer)
            : null;
        if (!buf || buf.byteLength < 12) {
          resolve(null);
          return;
        }
        resolve({
          slot: typeof raw.slot === 'string' ? raw.slot : slot,
          arrayBuffer: buf,
          meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : { updatedAt: 0 },
        });
      };
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed.'));
    });
  } catch (err) {
    console.warn('[GLBIndexedDB] Failed to load model for slot:', slot, err);
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Reads the saved binary .glb ArrayBuffer for the given slot, or null if none is stored.
 */
export async function loadGlbModel(slot: string): Promise<ArrayBuffer | null> {
  const rec = await loadGlbModelRecord(slot);
  return rec ? rec.arrayBuffer : null;
}

/**
 * Deletes any saved .glb override for the given slot from IndexedDB.
 */
export async function clearGlbModel(slot: string): Promise<void> {
  if (!slot) return;
  if (!getIdbFactory()) return;

  let db: IDBDatabase | null = null;
  try {
    db = await openGlbDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(GLB_IDB_STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted.'));
      const store = tx.objectStore(GLB_IDB_STORE);
      store.delete(slot);
    });
  } finally {
    db?.close();
  }
}

/**
 * Helper for the active main character slot ('stormtrooper', with 'player' alias support).
 */
export async function loadSavedCharacterGlbRecord(): Promise<StoredGlbModelRecord | null> {
  return (await loadGlbModelRecord(ACTIVE_CHARACTER_IDB_SLOT)) ?? (await loadGlbModelRecord('player'));
}

export async function clearSavedCharacterGlb(): Promise<void> {
  await Promise.all([
    clearGlbModel(ACTIVE_CHARACTER_IDB_SLOT),
    clearGlbModel('player'),
  ]);
}
