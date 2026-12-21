import { readFileSync } from "node:fs";
import { VISUALS, MEILU_VISUALS } from "../src/data/visuals";
import { ASSET_IDS } from "../src/services/assets";
import { expect, test } from "vitest";
import { Combat } from "../src/core/combat";
import { World } from "../src/core/world";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { FOREST_MEILU_ID } from "../src/data/characters";
import {
  FOREST_RULESET,
  forestCombat,
  forestShape,
} from "../src/core/forestCombatState";
import {
  baselineForestNumbers,
  type ForestHit,
} from "../src/core/forestCombatGrowth";
import { meiluState } from "../src/core/forestMeiluState";
import { DEFAULT_PROFILE, validateRun } from "../src/services/storage";
import { begin } from "../src/core/market";
import { grantForestCard } from "../src/core/forestRewards";
import { growthStats } from "../src/core/forestGrowth";
import { random } from "../src/core/math";
import { MEILU_EXPERIMENTAL_COUNTER_CHANCE } from "../src/core/forestMeilu";
import type { Run } from "../src/core/types";

const point = (dx = 0, dy = 0) => ({ x: 1800 + dx, y: 1800 + dy });
function run() {
  const s = createRun(
    "standard",
    FOREST_MEILU_ID,
    337,
    undefined,
    "ward",
    "forest",
    FOREST_RULESET,
  );
  s.rocks = [];
  s.spawnTimer = 10;
  s.player.invincible = 0;
  s.player.crit = 0;
  return s;
}
const starter = (s: Run = run(), growth = 1) => {
  const hits: ForestHit[] = [],
    casts: number[] = [];
  return {
    s,
    hits,
    casts,
    c: new Combat(s, {
      read: () => ({
        ...baselineForestNumbers(s),
        critChance: 0,
        attackRangeMultiplier: growth,
      }),
      onHit: (_, h) => {
        hits.push(h);
        return { criticalWave: 0, starfall: 0, pull: false };
      },
      onCast: (_, { slot }) => casts.push(slot),
    }),
  };
};
function enemy(c: Combat, dx: number, dy: number, r = 0) {
  const e = spawn(c, "crawler", point(dx, dy))!;
  Object.assign(e, { speed: 0, hp: 3000, maxHp: 3000, r, timer: 1000 });
  c.grid.rebuild(c.s.enemies);
  return e;
}
test("Meilu uses exact stats and role-only storage without changing old knight", () => {
  const old = createRun("standard", "knight", 337);
  expect(old.player.hp).toBe(155);
  expect(old.player.skills[0]).toBe("ice");
  expect(meiluState(old)).toBeUndefined();
  expect(() => createRun("standard", FOREST_MEILU_ID, 337)).toThrow();
  const s = begin(run(), structuredClone(DEFAULT_PROFILE));
  expect(growthStats(s)).toMatchObject({
    power: 66,
    maxHp: 720,
    reduction: 0.16,
    attackFrequency: 0.72,
    speed: 195,
    regen: 1.8,
    attackRange: 130,
  });
  expect(
    validateRun(JSON.parse(JSON.stringify(s)), "meilu").forestedCombat?.meilu,
  ).toEqual({ qUntil: 0, qRank: 1, rUntil: 0 });
});
test("whole circle from point-blank to edge, once per target, with normal attack typing/tier", () => {
  const { s, c, hits } = starter(run(), 1.1);
  s.player.weapons.blade = 3;
  const near = enemy(c, 0, 0),
    front = enemy(c, 143, 0),
    back = enemy(c, -136, 0),
    outside = enemy(c, 0, 144);
  c.auto(1 / 60);
  expect([near, front, back, outside].map((e) => e.hp)).toEqual([
    2920.8, 2920.8, 2920.8, 3000,
  ]);
  expect(hits.map((h) => [h.kind, h.skillSlot, h.attackId])).toEqual(
    hits.map(() => ["attack", undefined, hits[0].attackId]),
  );
  expect(hits).toHaveLength(3);
  expect(
    forestShape(c.effects.find((e) => e.kind === "meiluRing")!)?.radius,
  ).toBeCloseTo(143);
  expect(c.meiluCue?.kind).toBe("ring");
});
test("E heals without a target and damages at full HP; uses the skill type and radius only", () => {
  const { s, c, hits, casts } = starter();
  s.player.hp = 620;
  c.cast(1, point());
  expect(s.player.hp).toBe(690);
  expect(s.stats.healed).toBe(70);
  expect(s.player.cooldowns[1]).toBe(12);
  s.player.cooldowns[1] = 0;
  s.player.hp = 720;
  const inside = enemy(c, 180, 0),
    out = enemy(c, 181, 0);
  c.cast(1, point());
  expect(inside.hp).toBeCloseTo(2900.4);
  expect(out.hp).toBe(3000);
  expect(hits.map((h) => [h.kind, h.skillSlot, h.raw])).toEqual([
    ["skill", 1, 99.6],
  ]);
  expect(casts).toEqual([1, 1]);
  expect(s.stats.healed).toBe(70);
});
test("Q changes the regular hurt path for four seconds and does not persist mitigation", () => {
  const { s, c } = starter();
  c.cast(0, point(50));
  c.hurt(100);
  expect(s.player.hp).toBeCloseTo(651);
  expect(s.player.cooldowns[0]).toBe(14);
  s.time = 4;
  s.player.invincible = 0;
  c.hurt(100);
  expect(s.player.hp).toBeCloseTo(567);
  expect(s.stats.taken).toBeCloseTo(153);
});
test("R converts the full pre-mitigation amount with and without Q; shields, health-loss hooks, and counters never fire", () => {
  for (const q of [false, true]) {
    const { s, c, hits } = starter();
    if (q) c.cast(0, point());
    s.player.hp = 600;
    s.player.shield = 40;
    forestCombat(s)!.advanced = true;
    const en = enemy(c, 40, 0);
    c.cast(2, point());
    c.hurt(100);
    expect(s.player.hp).toBe(700);
    expect(s.stats.healed).toBe(100);
    expect([s.player.shield, s.stats.taken, c.poseEvents.hurt]).toEqual([
      40, 0, 0,
    ]);
    expect(en.hp).toBe(3000);
    expect(hits).toEqual([]);
    expect(s.player.cooldowns[2]).toBe(75);
  }
});
test("conversion still heals actual HP and honours invulnerability without an unowned C22 shield", () => {
  const s = begin(run(), structuredClone(DEFAULT_PROFILE));
  expect(grantForestCard(s,"life_overflow","positive")).toBe(false);
  expect(validateRun(s,"meilu").player.upgrades.life_overflow).toBeUndefined();
  const invalid=structuredClone(s);
  invalid.player.upgrades.life_overflow=1;
  invalid.journey!.growth!.overflowShield=50;
  expect(()=>validateRun(invalid,"meilu")).toThrow();
  const w = new World(s);
  s.player.invincible = 0;
  s.player.hp = 670;
  w.cast(2, point());
  w.hurt(100);
  expect(s.player.hp).toBe(720);
  expect(s.stats.healed).toBe(50);
  expect(s.player.shield).toBe(0);
  s.player.invincible = 0.3;
  w.hurt(100);
  expect(s.player.shield).toBe(0);
  expect(s.stats.healed).toBe(50);
});
test("test-only counter inherits the automatic strike; ignores full shielding and does not reset auto", () => {
  const { s, c, hits } = starter();
  const target = enemy(c, 39, 0);
  let winning = 0;
  for (; winning < 100; winning++) {
    const probe = { ...s, rng: winning };
    if (random(probe) < MEILU_EXPERIMENTAL_COUNTER_CHANCE) break;
  }
  expect(winning).toBeLessThan(100);
  s.rng = winning;
  forestCombat(s)!.advanced = true;
  s.player.shield = 100;
  c.hurt(50);
  expect(hits).toHaveLength(0);
  s.rng = winning;
  s.player.invincible = 0;
  s.player.shield = 0;
  s.player.weaponTimers.blade = 0.43;
  c.hurt(50);
  expect(target.hp).toBe(2934);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({
    kind: "attack",
    targetId: target.id,
    raw: 66,
  });
  expect(s.player.weaponTimers.blade).toBe(0.43);
  expect(s.stats.bySource["meilu:counter"]).toBe(66);
});
test("actual World/codec restores Q and R mid-lease, then returns to ordinary damage", () => {
  const s = begin(run(), structuredClone(DEFAULT_PROFILE)),
    w = new World(s);
  w.step(1 / 60, { x: 0, y: 0, aim: point(), skills: [true, false, true] });
  const frozen = JSON.parse(JSON.stringify(s)) as Run,
    restored = validateRun(frozen, "meilu"),
    live = new World(restored);
  expect(meiluState(restored)).toEqual(meiluState(s));
  restored.player.hp = 600;
  restored.player.shield = 20;
  live.hurt(100);
  expect(restored.player.hp).toBe(700);
  restored.time = 2.1;
  restored.player.invincible = 0;
  live.hurt(100);
  expect(restored.player.hp).toBeCloseTo(651);
  for (const bad of [
    (t: Run) => {
      t.character = "knight";
    },
    (t: Run) => {
      delete t.forestedCombat!.meilu;
    },
    (t: Run) => {
      t.forestedCombat!.meilu!.rUntil = 20;
    },
    (t: Run) => {
      t.forestedCombat!.meilu!.qRank = 0;
    },
    (t: Run) => {
      t.forestedCombat!.luna = { ampUntil: 0, ampRank: 1 };
    },
  ]) {
    const clone = structuredClone(frozen);
    bad(clone);
    expect(() => validateRun(clone, "meilu")).toThrow();
  }
});

test("hidden meilu art is real and excluded from the ordinary startup catalog", () => {
  expect(
    Object.values(VISUALS).some((v) =>
      v.startsWith("experimental-roles/meilu/"),
    ),
  ).toBe(false);
  expect(ASSET_IDS.some((a) => a.id.includes("forest-meilu"))).toBe(false);
  for (const path of new Set(Object.values(MEILU_VISUALS))) {
    const data = readFileSync(
      new URL("../qa/assets/" + path, import.meta.url),
    );
    expect(
      path.endsWith(".svg")
        ? data.toString().startsWith("<svg")
        : data.subarray(0, 4).toString() === "RIFF",
    ).toBe(true);
  }
});
