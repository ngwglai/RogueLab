import { test, expect } from "@playwright/test";
import { clearedMaps } from "./clearedMaps";
test("fresh profile gates maps, buys a weapon and resumes with spent gold", async ({
  page,
}) => {
  await page.goto("/");
  const act = (s: string) => page.locator('[data-action="' + s + '"]');
  await act("mode-endless").click();
  await act("select").click();
  await expect(act("launch")).toBeDisabled();
  await act("home").first().click();
  await act("mode-standard").click();
  await act("select").click();
  await expect(act("map-cavern")).toBeDisabled();
  await act("launch").click();
  await act("shop").click();
  await act("tab-weapon").click();
  await act("buy-drone").click();
  await expect(act("buy-drone")).toContainText("1 阶");
  await act("resume").click();
  await act("pause").click();
  await act("save-home").click();
  await page.reload();
  await act("continue").click();
  await act("shop").click();
  await act("tab-weapon").click();
  await expect(act("buy-drone")).toContainText("1 阶");
});
test("permanent training and full refund survive reload", async ({ page }) => {
  await clearedMaps(page);
  await page.goto("/");
  const act = (s: string) => page.locator('[data-action="' + s + '"]');
  await act("tree").click();
  await act("learn-capital").click();
  await expect(act("learn-capital")).toContainText("1/5");
  await page.reload();
  await act("tree").click();
  await expect(act("learn-capital")).toContainText("1/5");
  await act("reset-tree").click();
  await act("refund").click();
  await expect(page.locator(".talent")).toContainText("星尘 500");
});
test("terminal checkpoint unlocks a chapter and pays exactly once across reloads", async ({
  page,
}) => {
  const { createRun } = await import("../src/core/create");
  const { begin } = await import("../src/core/market");
  const { DEFAULT_PROFILE } = await import("../src/services/storage");
  const s = begin(createRun("standard"), DEFAULT_PROFILE);
  s.phase = "victory";
  s.recordId = "chapter-fixture";
  s.revival!.deaths = 1;
  s.victoryClaimed = true;
  await page.goto("/");
  await expect(page.locator('[data-action="tree"]')).toBeVisible();
  await page.evaluate(
    (snapshot) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("starfall-survivor", 1);
        req.onsuccess = () => {
          const tx = req.result.transaction("kv", "readwrite");
          tx.objectStore("kv").put(snapshot, "run");
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    s,
  );
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(page.locator('[data-action="tree"]')).toContainText("135");
  }
  await page.locator('[data-action="select"]').click();
  await expect(page.locator('[data-action="map-cavern"]')).toBeEnabled();
  await expect(page.locator('[data-action="map-garden"]')).toBeDisabled();
});
