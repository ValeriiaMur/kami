/** Everything is kept in the browser's own storage on this device. */

/** A sheet in progress: the one on the desk, or today's ritual sheet. */
export interface SavedSheet {
  ink: Blob;
  load: number;
  seed: number;
  /** Ritual only: the day it belongs to and how far it got. */
  date?: string;
  step?: string;
  wrote?: boolean;
}

/** A finished sheet in the box. */
export interface Kept {
  id?: number;
  date: string;
  paper: string;
  /** Today's character, when the sheet came from the ritual. */
  word?: string;
  reading?: string;
  image: Blob;
}

const DB = "kami";
const SHEETS = "sheets";
const BOX = "box";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHEETS)) db.createObjectStore(SHEETS);
      if (!db.objectStoreNames.contains(BOX)) {
        db.createObjectStore(BOX, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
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
  return run(SHEETS, "readwrite", (s) => s.put(sheet, key));
}

export function loadSheet(key: string): Promise<SavedSheet | undefined> {
  return run<SavedSheet | undefined>(SHEETS, "readonly", (s) => s.get(key));
}

export function addToBox(item: Kept): Promise<IDBValidKey> {
  return run(BOX, "readwrite", (s) => s.add(item));
}

/** Newest first. */
export async function listBox(): Promise<Kept[]> {
  const all = await run<Kept[]>(BOX, "readonly", (s) => s.getAll());
  return all.reverse();
}
