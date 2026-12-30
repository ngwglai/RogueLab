import { test, expect } from "@playwright/test";

test("首页进入四关远征、选择角色与开局卡并显示真实第一波", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveURL(/\/chapters\/expedition\.html/);
  await expect(page).toHaveTitle("星夜少女弹幕录 · 四关远征");
  await expect(page.locator(".campaign-home")).toBeVisible();
  await page.getByRole("button", { name: "开始冒险" }).click();
  await page.getByRole("button", { name: "选择角色", exact: true }).click();
  await expect(page.locator("#chapter-start")).toBeVisible();
  await expect(page.locator("#chapter-start")).toBeEnabled();
  await page.locator("#chapter-start").click();
  const opening = page.locator(".cp-choice-button:visible");
  await expect(opening.first()).toBeVisible({ timeout: 75_000 });
  await opening.first().click();
  await expect(page.locator("html")).toHaveClass(/\bchapter-battle-running\b/);
  await expect(page.getByText(/第\s*1\s*波\s*·/).first()).toBeVisible();
  await expect(page.locator("[data-battle-viewport] canvas").first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});
