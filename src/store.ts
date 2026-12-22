/** The sheet on the desk, kept in the browser's own storage on this device. */
export interface SavedSheet {
  ink: Blob;
  load: number;
  seed: number;
}

const DB = "kami";
const STORE = "sheets";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function saveSheet(key: string, sheet: SavedSheet): Promise<IDBValidKey> {
  return run("readwrite", (s) => s.put(sheet, key));
}

export function loadSheet(key: string): Promise<SavedSheet | undefined> {
  return run<SavedSheet | undefined>("readonly", (s) => s.get(key));
}
