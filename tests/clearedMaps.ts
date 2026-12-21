import type { Page } from "@playwright/test";
// These tests exercise chapter audio and artwork after the campaign has been won.
export async function clearedMaps(page: Page) {
  await page.route(
    "**/progress-fixture",
    (r) =>
      r.fulfill({ contentType: "text/html", body: "<title>fixture</title>" }),
    { times: 1 },
  );
  await page.goto("/progress-fixture");
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const q = indexedDB.open("roguelab-starfall", 1);
        q.onupgradeneeded = () => q.result.createObjectStore("kv");
        q.onerror = () => reject(q.error);
        q.onsuccess = () => {
          const t = q.result.transaction("kv", "readwrite");
          t.objectStore("kv").put(
            {
              version: 1,
              best: 0,
              unlocks: [],
              records: [],
              progress: {
                dust: 500,
                spent: 0,
                ranks: {},
                stars: { forest: 3, cavern: 3, garden: 3, eclipse: 3 },
                claimed: [],
              },
            },
            "profile",
          );
          t.oncomplete = () => {
            q.result.close();
            resolve();
          };
          t.onabort = () => reject(t.error);
        };
      }),
  );
}
