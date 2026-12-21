import { expect, type Page } from "@playwright/test";
import { ENEMIES } from "../src/data/content";
import { cavernQaOnlyEnemy } from "../src/data/cavernSample";
import { gardenQaOnlyEnemy } from "../src/data/gardenSample";
import { castleQaOnlyEnemy } from "../src/data/castleBossSample";

export async function expectLegacyEnemies(page: Page) {
  const tiles = page.locator(".codex-card");
  // The legacy codex must not leak bosses exclusive to the chapter scenes.
  const publishedEnemies = Object.entries(ENEMIES)
    .filter(([id]) => !cavernQaOnlyEnemy(id) && !gardenQaOnlyEnemy(id) && !castleQaOnlyEnemy(id))
    .map(([, enemy]) => enemy.name);
  await expect(tiles).toHaveCount(publishedEnemies.length);
  await expect(tiles.locator("h3")).toHaveText(publishedEnemies);
}
