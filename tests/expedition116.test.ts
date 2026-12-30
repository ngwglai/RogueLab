import { test, expect } from "vitest";
import {
  chapterEndlessGain,
  chapterGuardBonus,
} from "../src/core/chapterBalance1224";
import { expeditionForestHp } from "../src/core/waves";
test("guard bonuses share a single cap and endless compression is monotone", () => {
  expect(chapterGuardBonus(0, 0)).toBe(0);
  expect(chapterGuardBonus(4, 3)).toBeCloseTo(0.14);
  expect(chapterGuardBonus(100, 100)).toBe(0.18);
  expect(expeditionForestHp).toEqual([0.75, 0.9, 1.6, 1.5]);
  for (const n of [1, 25, 100, 101, 200, 1000, 10000, 1000000]) {
    expect(chapterEndlessGain(n)).toBeGreaterThan(chapterEndlessGain(n - 1));
    if (n <= 100) expect(chapterEndlessGain(n)).toEqual(1 + Math.log1p(n / 25));
    else expect(chapterEndlessGain(n)).toBeLessThan(1 + Math.log1p(n / 25));
  }
});

import { vi } from "vitest";
import {
  createChapterRun,
  freshChapterProgress,
} from "../src/core/chapterProgress";
import { World } from "../src/core/world";
import { spawn } from "../src/core/director";
import { receiveForgeLayers } from "../src/core/forestRewards";
import { conditionalDamageMultiplier } from "../src/core/forestGrowth";
test("defensive forge layers change only attack and skill boss bonuses in complete expeditions", () => {
  vi.stubEnv("MODE", "chapter-complete");
  vi.stubEnv("VITE_CHAPTER_EDITION", "chapters-complete-v1");
  vi.stubEnv("VITE_PROGRESS_MODE", "release");
  try {
    const run = createChapterRun(
      freshChapterProgress(),
      "forest",
      "ranger",
      "standard",
      11201,
      "1".repeat(32),
      undefined,
      "forest-cards-v2",
      {},
      true,
    );
    const world = new World(run);
    const boss = spawn(world, "warden")!,
      mob = spawn(world, "crawler")!;
    expect(receiveForgeLayers(run, "vitality", 5)).toBe(true);
    expect(receiveForgeLayers(run, "regen", 5)).toBe(true);
    for (const kind of ["attack", "skill", "card"] as const) {
      expect(conditionalDamageMultiplier(run, boss, kind)).toBeCloseTo(
        kind === "card" ? 1 : 1.18,
      );
      expect(conditionalDamageMultiplier(run, mob, kind)).toBe(1);
    }
    delete run.chapterEdition;
    expect(conditionalDamageMultiplier(run, boss, "attack")).toBe(1);
  } finally {
    vi.unstubAllEnvs();
  }
});
