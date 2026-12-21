import { paths, talents } from "../src/core/campaign";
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
  await expect(act("continue")).toBeVisible();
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
  const visibleNodes = page.locator(".star-node:visible");
  const checkNodes = async (keys: string[]) => {
    await expect(visibleNodes).toHaveCount(keys.length);
    const actions = await visibleNodes.evaluateAll(nodes => nodes.map(n => n.getAttribute("data-action")));
    expect(actions.sort()).toEqual(keys.map(key => "inspect-" + key).sort());
  };
  await checkNodes(Object.keys(talents));
  await act("inspect-trophy").click();
  await expect(page.locator(".tree-detail")).toContainText("初始资本 → 狩猎赏金 → 星银利息 → 悬赏");
  await expect(page.locator(".tree-heading")).toContainText("星尘 500");
  await act("jump-capital").click();
  await act("learn-capital").click();
  await expect(act("inspect-capital")).toContainText("1/5");
  await act("inspect-bounty").click();
  await act("learn-bounty").click();
  await expect(act("inspect-trophy")).toHaveClass(/locked/);
  await expect(act("inspect-interest")).toHaveClass(/ready/);
  await act("inspect-interest").click();
  await act("learn-interest").click();
  await act("inspect-trophy").click();
  await act("learn-trophy").click();
  await expect(page.locator(".tree-heading")).toContainText("星尘 80");
  await page.reload();
  await act("tree").click();
  await expect(act("inspect-capital")).toContainText("1/5");
  await expect(act("inspect-interest")).toHaveClass(/full/);
  await expect(act("inspect-trophy")).toHaveClass(/full/);
  await page.setViewportSize({width:390,height:844});
  await act("track-renew").click();
  await checkNodes(Object.values(paths.守护).flat());
  await act("inspect-aegis").click();
  await expect(page.locator(".tree-detail")).toContainText("开局获得 24 点护盾");
  await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBeLessThanOrEqual(390);
  await act("reset-tree").click();
  await act("tree").click();
  await expect(page.locator(".tree-heading")).toContainText("星尘 80");
  await page.setViewportSize({width:844,height:390});
  await act("track-capital").click();
  await expect(act("inspect-interest")).toBeInViewport();
  await expect(act("learn-capital")).toBeInViewport();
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
        const req = indexedDB.open("roguelab-starfall", 1);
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

test("forge, reroll and fuse in the market without advancing combat", async ({page}) => {
  const { createRun } = await import("../src/core/create");
  const { begin } = await import("../src/core/market");
  const { grant } = await import("../src/core/rewards");
  const { DEFAULT_PROFILE } = await import("../src/services/storage");
  const s = begin(createRun("standard", "ranger", 44), DEFAULT_PROFILE);
  s.journey!.ranks.rewrite = 1;
  grant(s, "oath_hunt");
  grant(s, "oath_blood");
  const act = (id: string) => page.locator('[data-action="' + id + '"]');
  await page.goto("/");
  await expect(act("tree")).toBeVisible();
  await page.evaluate(snapshot => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("roguelab-starfall", 1);
    req.onsuccess = () => {
      const tx = req.result.transaction("kv","readwrite");
      tx.objectStore("kv").put(snapshot, "run");
      tx.oncomplete = () => {req.result.close(); resolve()};
      tx.onabort = () => reject(tx.error);
    };
  }), s);
  await page.reload();
  await act("continue").click();
  await act("shop").click();
  const clock = await page.locator("#clock").textContent();
  await act("swap-0").click();
  await expect(act("swap-0")).toBeDisabled();
  await act("forge-0").click();
  await expect(act("swap-0")).toBeEnabled();
  await act("tab-pact").click();
  await act("fuse-0").click();
  await expect(act("fuse-0")).toContainText("已合成");
  await expect(act("fuse-0")).toBeDisabled();
  expect(await page.locator("#clock").textContent()).toBe(clock);
  await act("resume").click();
  await expect(act("shop")).toBeVisible();
});
