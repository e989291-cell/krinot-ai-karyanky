import { AudioAsset, ClonedVoiceProfile, TimelineProject } from "../types/studio";

const DB_NAME = "kol_studio_ai_db";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("assets")) {
        db.createObjectStore("assets", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("clones")) {
        db.createObjectStore("clones", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllAssets(): Promise<AudioAsset[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readonly");
    const store = tx.objectStore("assets");
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as AudioAsset[]).sort((a, b) => b.createdAt - a.createdAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveAsset(asset: AudioAsset): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readwrite");
    tx.objectStore("assets").put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAssetById(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readwrite");
    tx.objectStore("assets").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function bulkSaveAssets(assets: AudioAsset[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readwrite");
    const store = tx.objectStore("assets");
    for (const asset of assets) {
      store.put(asset);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllAssets(assets: AudioAsset[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readwrite");
    const store = tx.objectStore("assets");
    store.clear();
    for (const asset of assets) {
      store.put(asset);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllClones(): Promise<ClonedVoiceProfile[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clones", "readonly");
    const req = tx.objectStore("clones").getAll();
    req.onsuccess = () => {
      const list = (req.result as ClonedVoiceProfile[]).sort((a, b) => b.createdAt - a.createdAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveClone(profile: ClonedVoiceProfile): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clones", "readwrite");
    tx.objectStore("clones").put(profile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCloneById(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clones", "readwrite");
    tx.objectStore("clones").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function bulkSaveClones(clones: ClonedVoiceProfile[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clones", "readwrite");
    const store = tx.objectStore("clones");
    for (const clone of clones) {
      store.put(clone);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllClones(clones: ClonedVoiceProfile[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clones", "readwrite");
    const store = tx.objectStore("clones");
    store.clear();
    for (const clone of clones) {
      store.put(clone);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMetaValue<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction("meta", "readonly");
    const req = tx.objectStore("meta").get(key);
    req.onsuccess = () => {
      if (req.result && "value" in req.result) {
        resolve(req.result.value as T);
      } else {
        resolve(fallback);
      }
    };
    req.onerror = () => resolve(fallback);
  });
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const DEFAULT_PROJECT: TimelineProject = {
  id: "main-project",
  clips: [],
  masterVolume: 1,
  autoDucking: {
    enabled: true,
    depthDb: -12,
    attackMs: 120,
    releaseMs: 420,
  },
  tracks: {
    voice: {
      volume: 1.0,
      muted: false,
      solo: false,
      eqLowDb: 1,
      eqMidDb: 2,
      eqHighDb: 2,
      eq10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      reverbMix: 0.08,
      delayMix: 0,
      compressorEnabled: true,
    },
    music: {
      volume: 0.55,
      muted: false,
      solo: false,
      eqLowDb: 0,
      eqMidDb: -1,
      eqHighDb: 0,
      eq10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      reverbMix: 0.12,
      delayMix: 0,
      compressorEnabled: false,
    },
    sfx: {
      volume: 0.45,
      muted: false,
      solo: false,
      eqLowDb: 0,
      eqMidDb: 0,
      eqHighDb: 0,
      eq10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      reverbMix: 0.15,
      delayMix: 0,
      compressorEnabled: false,
    },
  },
};
