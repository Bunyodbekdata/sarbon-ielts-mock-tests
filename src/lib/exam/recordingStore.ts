"use client";

const DB_NAME = "sarbon_speaking_store";
const STORE_NAME = "recordings";

interface StoredRecording {
  key: string; // `${attemptId}:${sectionId}:${questionIndex}`
  attemptId: string;
  sectionId: string;
  questionIndex: number;
  mime: string;
  durationMs: number;
  chunks: Blob[];
  uploaded: boolean;
  updatedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecordingToIdb(rec: StoredRecording): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function markRecordingUploadedInIdb(key: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(key);
    getReq.onsuccess = () => {
      const item = getReq.result as StoredRecording | undefined;
      if (item) {
        item.uploaded = true;
        item.chunks = [];
        store.put(item);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPendingRecordingsFromIdb(
  attemptId: string
): Promise<StoredRecording[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const all = (req.result as StoredRecording[]) || [];
      resolve(all.filter((r) => r.attemptId === attemptId && !r.uploaded));
    };
    req.onerror = () => reject(req.error);
  });
}
