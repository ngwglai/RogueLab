import { expect, test, type Page } from "@playwright/test";
import { paths, prerequisite, talents, type Talent } from "../src/core/campaign";

const talentKeys = Object.values(paths).flatMap(x => [...x.trunk, ...x.left, ...x.right]);
async function openTree(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/chapters\/expedition\.html/);
  await page.getByRole("button", { name: "星轨天赋", exact: true }).click();
  await expect(page.locator(".ct-node")).toHaveCount(talentKeys.length);
}

// A DOM count alone passed on the old layout: entries existed but extended below
// the clamped camera. Exercise the visible cards in the actual built release entry.
test("全部天赋可见、可点，连线与真实前置一致", async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await openTree(page);
  const edges = talentKeys.flatMap(k => prerequisite(k) ? [prerequisite(k) + "-" + k] : []).sort();
  await expect.poll(() => page.locator(".ct-edges path").evaluateAll(nodes =>
    nodes.map(p => (p as SVGPathElement).dataset.edge).sort())).toEqual(edges);
  const touch = !!info.project.use.hasTouch;
  for (const key of talentKeys) {
    const node = page.locator("#cp-node-" + key);
    await node.scrollIntoViewIfNeeded();
    const complete = await node.evaluate(b => {
      const r = b.getBoundingClientRect();
      return r.left >= -.5 && r.right <= innerWidth + .5 && r.top >= -.5 && r.bottom <= innerHeight + .5 &&
        r.height >= 44 && b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1 &&
        [[r.left + 9, r.top + 9], [r.right - 9, r.bottom - 9], [r.x + r.width/2, r.y + r.height/2]]
          .every(([x,y]) => b.contains(document.elementFromPoint(x,y)));
    });
    expect(complete, "fully exposed & hittable: " + key).toBe(true);
    if (touch) await node.tap(); else await node.click();
    const modal = page.getByRole("dialog", { name: talents[key][0], exact: true });
    await expect(modal).toBeVisible();
    const parent = prerequisite(key);
    await expect(modal).toContainText(parent ? talents[parent][0] : "可从此起步");
    await expect(modal.locator(".ct-effect")).not.toBeEmpty();
    if (touch) await modal.getByRole("button", {name:"关闭"}).tap();
    else await page.keyboard.press("Escape");
    await expect(node).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test("窄屏尊重原生滚动，三系跳转不隐藏任何节点", async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await openTree(page);
  await page.getByRole("button",{name:"跳至守护天赋"}).click();
  await expect(page.locator("#ct-title-guardian")).toBeInViewport();
  await page.locator("#cp-node-rescue").scrollIntoViewIfNeeded();
  await page.locator("#cp-node-rescue").click();
  await expect(page.getByRole("dialog",{name:"余烬"})).toBeVisible();
  const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("正式版确认升级、退款与存档；预览版不修改余额", async ({ page }) => {
  await openTree(page);
  const balance = page.locator("#chapter-talent-balance");
  if ((await balance.innerText()).includes("开发版")) {
    await page.locator("#cp-node-capital").click();
    await expect(page.getByRole("dialog").locator(".ct-train")).toBeDisabled();
    await expect(page.getByRole("dialog")).toContainText("开发预览中已满级");
    await expect(page.locator("#chapter-talent-reset")).toBeHidden();
    return;
  }
  // Equivalent persisted shape to a validated forest settlement (600 kills, no Boss,
  // no stars). Written only inside this isolated test browser, no test API in the game.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("roguelab-four-chapters-04-rooms-v1");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("chapters","readwrite"), store = tx.objectStore("chapters");
      const id = "000000000000000000000000000000a7";
      const result = {id, chapter:"forest",hero:"ranger",mode:"standard",victory:false,stars:0,bosses:0,deaths:1,seconds:180};
      store.put({version:1,revision:1,progress:{version:1,results:[result]}},"campaign");
      store.put({version:1,standard:[{id,kills:600,bosses:0,dust:37,starGain:0}],endless:[]},"forest-continuation-v1");
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => reject(tx.error);
    };
  }));
  await openTree(page);
  await expect(balance).toContainText("可用星尘 37");
  const node = (k: Talent) => page.locator("#cp-node-"+k);
  const modal = page.getByRole("dialog");
  await node("bounty").click(); await expect(modal.locator(".ct-train")).toBeDisabled();
  await modal.getByRole("button",{name:"关闭"}).click();
  await node("capital").click(); await modal.locator(".ct-train").click();
  await expect(modal).toContainText("花 30 星尘");
  await page.keyboard.press("Escape"); await expect(modal).toHaveCount(0);
  await expect(balance).toContainText("可用星尘 37");
  await node("capital").click(); await modal.locator(".ct-train").click();
  await modal.getByRole("button",{name:"确认点亮"}).click();
  await expect(balance).toContainText("可用星尘 7");
  await expect(modal).toContainText("1 / 5");
  await openTree(page);
  await expect(node("capital")).toContainText("1/5");
  await expect(node("bounty")).toContainText("星尘不足");
  await page.locator("#chapter-talent-reset").click(); await page.getByRole("button",{name:"确认洗点"}).click();
  await expect(balance).toContainText("可用星尘 37");
  await expect(node("capital")).toContainText("0/5");
  await expect(node("bounty")).toContainText("未解锁");
});
