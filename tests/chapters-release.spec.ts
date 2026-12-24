import { test, expect } from "@playwright/test";

test("首页进入四关远征并选择出战角色", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/chapters\/chapters-qa\.html/);
  await expect(page).toHaveTitle("星夜少女弹幕录 · 四关远征");
  await expect(page.locator(".campaign-home")).toBeVisible();
  await page.getByRole("button", { name: "开始冒险" }).click();
  await page.getByRole("button", { name: "选择角色", exact: true }).click();
  await expect(page.locator("#chapter-start")).toBeVisible();
  await expect(page.locator("#chapter-start")).toBeEnabled();
});
