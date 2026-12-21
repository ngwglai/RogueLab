import type { Run } from "../core/types";
import { validateRun, type QaRunLane } from "./storage";

const stores = Object.freeze({
  cavern: "roguelab-private-cavern-qa-v1",
  garden: "roguelab-private-garden-qa-v1",
  castle: "roguelab-private-castle-qa-v1",
  luna: "roguelab-private-luna-qa-v1",
  meilu: "roguelab-private-meilu-qa-v1",
  feiye: "roguelab-private-feiye-qa-v1",
});

export function decodeQaRun(lane: QaRunLane, data: unknown): Run {
  return validateRun(data, lane);
}

// Separate databases, not simply alternate keys in starfall-survivor. Neither
// QA loader opens the ordinary profile, preferences, main run or sample slots.
export function openQaRuns(lane: keyof typeof stores) {
  if (!Object.hasOwn(stores, lane)) throw new Error("未知验收存档分区。");
  let opening: Promise<IDBDatabase> | undefined;
  const db = () => (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(stores[lane], 1);
    request.onupgradeneeded = () => request.result.createObjectStore("runs");
    request.onerror = () => {
      opening = undefined;
      reject(new Error("验收存档不可用。"));
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => { database.close(); opening = undefined; };
      resolve(database);
    };
  }));
  return {
    async save(s: Run) {
      const frozen = decodeQaRun(lane, s);
      const database = await db();
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction("runs", "readwrite"), store = tx.objectStore("runs");
        const current = store.get("current");
        current.onsuccess = () => {
          if (current.result !== undefined) {
            try { store.put(decodeQaRun(lane, current.result), "backup"); }
            catch { /* A bad current slot must never overwrite the valid backup. */ }
          }
          store.put(frozen, "current");
        };
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(new Error("验收存档写入失败。"));
      });
    },
    async load(backup = false) {
      const database = await db();
      return new Promise<Run | undefined>((resolve, reject) => {
        const tx = database.transaction("runs", "readonly");
        const request = tx.objectStore("runs").get(backup ? "backup" : "current");
        request.onsuccess = () => {
          try {
            resolve(request.result === undefined ? undefined : decodeQaRun(lane, request.result));
          } catch (error) { reject(error); }
        };
        tx.onerror = tx.onabort = () => reject(new Error("验收存档读取失败。"));
      });
    },
  };
}
