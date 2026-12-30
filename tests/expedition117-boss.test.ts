import { afterEach, expect, test, vi } from "vitest";
import {
  createChapterRun,
  freshChapterProgress,
} from "../src/core/chapterProgress";
import { World } from "../src/core/world";
import { spawn } from "../src/core/director";
import {
  expeditionGuard,
  stepExpeditionPressure,
  profiles,
  applyExpeditionVitals,
  validExpeditionPressure,
} from "../src/core/expeditionBossPressure";
import { terrainSegmentClear04 } from "../src/core/chapterTerrain04";

afterEach(() => vi.unstubAllEnvs());
function fixture(kind: keyof typeof profiles = "flora") {
  vi.stubEnv("MODE", "chapter-complete");
  vi.stubEnv("VITE_CHAPTER_EDITION", "chapters-complete-v1");
  vi.stubEnv("VITE_PROGRESS_MODE", "preview");
  const s = createChapterRun(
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
  const w = new World(s);
  s.layout06 = true;
  s.phase = "playing";
  s.rocks = [];
  s.player.x = 1500;
  s.player.y = 1500;
  const e = spawn(w, kind, { x: 1230, y: 1500 })!;
  e.bossOrdinal = 4;
  return { w, s, e };
}
test("finite amplifiers only apply to admitted local chapter bosses; classic and props have exact parity", () => {
  const { s, e } = fixture();
  const base = e.hp;
  e.bossOrdinal = undefined;
  applyExpeditionVitals(s, e);
  expect(e.hp).toBe(base);
  expect(expeditionGuard(s, e, base * 2)).toBe(base * 2);
  e.bossOrdinal = 4;
  delete s.chapterEdition;
  applyExpeditionVitals(s, e);
  expect(e.hp).toBe(base);
});
test("guard never enforces a clock floor: first-frame lethal, split-hit invariance, weak point and recharge", () => {
  const { s, e } = fixture();
  e.hp = e.maxHp = 1000;
  expect(expeditionGuard(s, e, 1)).toBe(1);
  delete e.bossGuard117;
  const whole = expeditionGuard(s, e, 340);
  delete e.bossGuard117;
  const split = Array.from({ length: 34 }, () =>
    expeditionGuard(s, e, 10),
  ).reduce((a, b) => a + b);
  expect(split).toBeCloseTo(whole);
  const defended = expeditionGuard(s, e, 100);
  e.forestBoss = {
    initialized: true,
    rooted: 0,
    roar: 0,
    weak: 2,
    stage: 0,
    pulse: 0,
  };
  expect(expeditionGuard(s, e, 100)).toBeGreaterThan(defended);
  e.forestBoss.weak = 0;
  s.time += 12;
  expect(expeditionGuard(s, e, 65)).toBe(65);
  expect(expeditionGuard(s, e, 1000000)).toBeGreaterThan(e.hp);
  e.bossOrdinal = 1;
  expect(expeditionGuard(s, e, 100)).toBe(100);
});
for (const kind of Object.keys(profiles) as (keyof typeof profiles)[])
  test(
    kind +
      " repositions and emits visible, owned shots separated by a recovery period",
    () => {
      const { s, w, e } = fixture(kind);
      const events: number[] = [];
      let last = 0,
        travel = 0;
      for (let i = 0; i < 200; i++) {
        const xy = { x: e.x, y: e.y };
        s.time += 0.05;
        stepExpeditionPressure(w, e, 0.05);
        travel += Math.hypot(e.x - xy.x, e.y - xy.y);
        if (s.bullets.length > last) {
          events.push(s.time);
          last = s.bullets.length;
        }
      }
      expect(travel).toBeGreaterThan(150);
      expect(events.length).toBeGreaterThanOrEqual(2);
      expect(events[1] - events[0]).toBeGreaterThan(2.5);
      for (const b of s.bullets) {
        expect(b.source).toBe(kind);
        expect(b.motion?.owner).toBe(e.id);
        expect(b.motion!.wait).toBeGreaterThanOrEqual(0.6);
      }
    },
  );
test("root/cast/zero action dt suppress motion and pressure; obstacles prevent shooting through cover", () => {
  const { s, w, e } = fixture("warden");
  const before = { x: e.x, y: e.y };
  e.forestBoss = {
    initialized: true,
    rooted: 2,
    weak: 0,
    roar: 0,
    stage: 0,
    pulse: 0,
  };
  stepExpeditionPressure(w, e, 3);
  expect(e).toMatchObject(before);
  expect(s.bullets).toHaveLength(0);
  e.forestBoss.rooted = 0;
  stepExpeditionPressure(w, e, 0);
  expect(e).toMatchObject(before);
  s.rocks = [{ x: 1365, y: 1500, r: 88 }];
  expect(terrainSegmentClear04(e, s.player, 5, s.rocks)).toBe(false);
  stepExpeditionPressure(w, e, 0.05);
  expect(s.bullets).toHaveLength(0);
});

test("additive save state is optional, validates timing, survives cloning and resumes deterministically", () => {
  const { s, e, w } = fixture();
  expect(validExpeditionPressure(s, e)).toBe(true);
  s.time += 0.05;
  stepExpeditionPressure(w, e, 0.05);
  expeditionGuard(s, e, 350);
  const copy = structuredClone(e);
  expect(validExpeditionPressure(s, copy)).toBe(true);
  expect(expeditionGuard(s, copy, 100)).toBe(expeditionGuard(s, e, 100));
  copy.bossFootwork117!.last = s.time + 20;
  expect(validExpeditionPressure(s, copy)).toBe(false);
});

test("duet shares the simultaneous damage budget; solo protagonists and other bosses are untouched", () => {
  for (const kind of ["narlie", "noya", "alice"] as const) {
    const { s, e } = fixture(kind);
    e.bossOrdinal = 3;
    const initial = e.damage;
    if (kind !== "alice")
      e.cavernTwin = {
        partner: 123,
        leader: kind === "narlie",
        survived: false,
        index: 0,
        cool: 1,
        weakened: 0,
        phase: "paired",
      };
    applyExpeditionVitals(s, e);
    expect(e.damage).toBeCloseTo(initial * (kind === "alice" ? 1 : 0.54));
  }
});

import { newWave, tickWaves, waveRemaining } from "../src/core/waves";
test("only the complete standard final wave has a 90s opportunity; time victory is not a kill", () => {
  for (const [prev, edition, limit] of [
    [14, true, 55],
    [19, false, 55],
    [19, true, 90],
  ] as const) {
    const { s, w } = fixture();
    if (!edition) delete s.chapterEdition;
    s.enemies = [];
    s.bossIndex = Math.floor(prev / 5);
    s.time = 760;
    s.phase = "playing";
    s.wave = newWave(prev, s.time - 80);
    s.wave.duration = 36;
    tickWaves(w, 0, spawn);
    expect(s.wave.number).toBe(prev + 1);
    expect(waveRemaining(s)).toBe(limit);
    if (prev !== 19) continue;
    const kills = s.stats.bosses;
    const live = s.enemies.find((e) => e.bossOrdinal === 4)!;
    expect(live.hp).toBeGreaterThan(0);
    s.time += limit - 0.1;
    tickWaves(w, 0, spawn);
    expect(s.phase).not.toBe("victory");
    expect(waveRemaining(s)).toBeCloseTo(0.1);
    s.time += 0.11;
    tickWaves(w, 0, spawn);
    expect(s.phase).toBe("victory");
    expect(s.stats.bosses).toBe(kills);
    expect(live.hp).toBeGreaterThan(0);
  }
});
