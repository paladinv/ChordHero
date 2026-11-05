export type BuilderTake = {
  id: string;
  songId: string;
  sectionId?: string;
  name: string;
  notes: string;
  createdAt: string;
  offset: number;
  startMeasure?: number;
  endMeasure?: number;
  /** The composition lane this recorded take belongs to. */
  trackId?: string;
  durationSeconds?: number;
  waveform?: number[];
  signature: string;
  blob: Blob;
};
export type BuilderCompSegment = { id: string; songId: string; sectionId: string; trackId: string; measure: number; takeId: string; pass: number; updatedAt: string };
const database = () => new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("chord-hero-builder-takes", 2); request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains("takes")) { const store = db.createObjectStore("takes", { keyPath: "id" }); store.createIndex("songId", "songId"); } if (!db.objectStoreNames.contains("comps")) { const comps = db.createObjectStore("comps", { keyPath: "id" }); comps.createIndex("songId", "songId"); } }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
export async function listBuilderTakes(songId: string): Promise<BuilderTake[]> {
  const db = await database(); try {
    return await new Promise((resolve, reject) => { const request = db.transaction("takes").objectStore("takes").index("songId").getAll(songId); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  }
    finally {
    db.close();
  }
}
export async function saveBuilderTake(take: BuilderTake) {
  const db = await database(); try {
    await new Promise<void>((resolve, reject) => { const tx = db.transaction("takes", "readwrite"); tx.objectStore("takes").put(take); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
  }
    finally {
    db.close();
  }
}
export async function deleteBuilderTake(id: string) {
  const db = await database(); try {
    await new Promise<void>((resolve, reject) => { const tx = db.transaction("takes", "readwrite"); tx.objectStore("takes").delete(id); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
  }
    finally {
    db.close();
  }
}

export async function listBuilderCompSegments(songId: string): Promise<BuilderCompSegment[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => { const request = db.transaction("comps").objectStore("comps").index("songId").getAll(songId); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  } finally { db.close(); }
}

export async function saveBuilderCompSegment(segment: BuilderCompSegment) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction("comps", "readwrite"); tx.objectStore("comps").put(segment); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
  finally { db.close(); }
}

export async function deleteBuilderCompSegment(id: string) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction("comps", "readwrite"); tx.objectStore("comps").delete(id); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
  finally { db.close(); }
}
