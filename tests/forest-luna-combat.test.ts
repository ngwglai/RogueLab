import { describe, expect, it } from "vitest";
import { Combat } from "../src/core/combat";
import { World } from "../src/core/world";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { begin } from "../src/core/market";
import { forestGrowth } from "../src/core/forestGrowthState";
import { growthStats } from "../src/core/forestGrowth";
import { buyForestWeapon, equippedWeaponRank } from "../src/core/forestRewards";
import { FOREST_LUNA_ID, forestCharacter } from "../src/data/characters";
import { forestSkill } from "../src/data/forestSkills";
import {
  FOREST_RULESET,
  forestCombat,
  forestShape,
} from "../src/core/forestCombatState";
import {
  baselineForestNumbers,
  type ForestHit,
  type ForestNumbers,
} from "../src/core/forestCombatGrowth";
import {
  beamContains,
  beamLimit,
  fixedRangePoint,
} from "../src/core/attackGeometry";
import {
  lunaBeamSize,
  lunaDamageAmp,
  steerLunaCharge,
} from "../src/core/forestLuna";
import { lunaState } from "../src/core/forestLunaState";
import { validateRun, DEFAULT_PROFILE } from "../src/services/storage";
import {
  FOREST_SAMPLE_CHARACTERS,
  legacySelectableCharacter,
} from "../src/core/rulesets";
import type { Run, Vec } from "../src/core/types";
const aim = (x: number, y = 0) => ({ x: 1800 + x, y: 1800 + y });
const read = (s: Run) => ({ ...baselineForestNumbers(s), critChance: 0 });
const core = (opts: Partial<ForestNumbers> = {}) => {
  const s = createRun(
    "standard",
    FOREST_LUNA_ID,
    907,
    undefined,
    "ward",
    "forest",
    FOREST_RULESET,
  );
  const reports: ForestHit[] = [],
    casts: number[] = [];
  const c = new Combat(s, {
    read: (s) => ({ ...read(s), ...opts }),
    onCast: (_, { slot }) => casts.push(slot),
    onHit: (_, h) => {
      reports.push(h);
      return { starfall: 0, criticalWave: 0, pull: false };
    },
  });
  s.rocks = [];
  s.spawnTimer = 10;
  return { s, c, reports, casts };
};
const enemy = (c: Combat, x: number, y: number, r = 4) => {
  const e = spawn(c, "crawler", aim(x, y))!;
  Object.assign(e, { hp: 3000, maxHp: 3000, speed: 0, r, timer: 1000 });
  c.grid.rebuild(c.s.enemies);
  return e;
};
const fireAt = (c: Combat, seconds: number, preview?: Vec) => {
  c.s.time = seconds;
  c.grid.rebuild(c.s.enemies);
  c.auto(1 / 60, preview);
};
const durable = <T>(x: T): T => JSON.parse(JSON.stringify(x));
describe("marked-only Luna combat", () => {
  it("keeps the legacy mage and both existing menus exact; restores the true new baseline in marked mode", () => {
    const vanilla = createRun("standard", "mage", 907);
    expect(vanilla.player.hp).toBe(95);
    expect(vanilla.player.weapons).toEqual({ ember: 1 });
    expect(forestCombat(vanilla)).toBeUndefined();
    expect(validateRun(durable(vanilla)).character).toBe("mage");
    expect(() => createRun("standard", FOREST_LUNA_ID, 907)).toThrow();
    expect(() =>
      createRun(
        "standard",
        "mage",
        907,
        undefined,
        "ward",
        "forest",
        FOREST_RULESET,
      ),
    ).toThrow();
    expect(legacySelectableCharacter(FOREST_LUNA_ID)).toBe(false);
    expect(FOREST_SAMPLE_CHARACTERS).toEqual(["ranger", "warrior"]);
    const { s } = core();
    begin(s, structuredClone(DEFAULT_PROFILE));
    expect(s.player).toMatchObject({
      hp: 540,
      regen: 0.7,
      speed: 215,
      weapons: { ember: 1 },
    });
    expect(growthStats(s)).toMatchObject({
      power: 54,
      attackRange: 490,
      attackFrequency: 0.76,
      reduction: 0.02,
    });
    expect(forestCharacter(s.character)?.hp).toBe(540);
    expect(validateRun(durable(s), "luna").forestedCombat?.luna).toEqual({
      ampUntil: 0,
      ampRank: 1,
    });
    s.journey!.gold = 1000;
    expect(buyForestWeapon(s, "bow")).toBe(false);
    expect(buyForestWeapon(s, "ember")).toBe(true);
    expect(equippedWeaponRank(s, "ember")).toBe(2);
    expect(s.player.weapons).toEqual({ ember: 2 });
  });
  it("uses a forward flat strip, not a fan or wall-through attack", () => {
    const strip = { origin: aim(0), angle: 0, length: 490, width: 36 };
    expect(beamContains(strip, aim(100, 18))).toBe(true);
    expect(beamContains(strip, aim(491, 19), 1)).toBe(false);
    expect(beamContains(strip, aim(491, 19), Math.SQRT2)).toBe(true);
    expect(beamContains(strip, aim(-12, 0), 1)).toBe(false);
    expect(beamLimit(strip, [{ ...aim(300, 24), r: 10 }])).toBeCloseTo(292);
    expect(
      fixedRangePoint({ x: 3550, y: 2100 }, { x: 3800, y: 2350 }, 600, 3600),
    ).toEqual({ x: 3600, y: 2150 });
  });
  it("once per target through the line, misses side/back, obeys a wall, no Ember bullets", () => {
    const { s, c, reports } = core();
    s.rocks = [{ ...aim(370), r: 12 }];
    const a = enemy(c, 110, 0),
      b = enemy(c, 230, 17),
      behind = enemy(c, -160, 60),
      side = enemy(c, 270, 28),
      wall = enemy(c, 430, 0);
    fireAt(c, 0);
    expect([a, b, behind, side, wall].map((e) => e.hp)).toEqual([
      2946, 2946, 3000, 3000, 3000,
    ]);
    expect(s.bullets).toEqual([]);
    expect(reports.map((x) => [x.kind, x.skillSlot, x.attackId])).toEqual([
      ["attack", undefined, reports[0].attackId],
      ["attack", undefined, reports[0].attackId],
    ]);
    expect(
      forestShape(c.effects.find((e) => e.kind === "lunaBeam")!),
    ).toMatchObject({ shape: "beam", radius: 358, width: 36 });
  });
  it("Q holds its own timer, turns after confirmation, inherits type/geometry/weapon once", () => {
    const { s, c, reports, casts } = core({
      power: 100,
      attackRangeMultiplier: 1.1,
      attackDamageMultiplier: 1.2,
    });
    s.player.weapons.ember = 3;
    s.player.weaponTimers.ember = 99;
    const right = enemy(c, 220, 0),
      forward = enemy(c, 0, 650),
      within = enemy(c, -37, 550),
      outside = enemy(c, -49, 550);
    expect(c.cast(0, aim(600))).toBe(true);
    expect(c.cast(0, aim(0, -600))).toBe(false);
    expect(lunaState(s)?.q?.at).toBeCloseTo(0.8);
    expect(s.player.cooldowns[0]).toBe(7);
    expect(lunaBeamSize(s, true, c.forestNumbers())).toEqual({
      length: 682,
      width: 79.2,
    });
    steerLunaCharge(s, aim(0, 600));
    fireAt(c, 0.79);
    expect(reports).toHaveLength(0);
    fireAt(c, 0.8);
    fireAt(c, 0.81);
    expect([right, forward, within, outside].map((e) => e.hp)).toEqual([
      3000, 2808, 2808, 3000,
    ]);
    expect(reports.map((h) => [h.kind, h.raw, h.skillSlot])).toEqual([
      ["attack", 160, 0],
      ["attack", 160, 0],
    ]);
    expect(casts).toEqual([0]);
  });
  it("Q charge divides by attack-frequency multiplier, not cooldown haste", () => {
    const { s, c } = core({
      attackFrequencyMultiplier: 2,
      cooldownMultiplier: 0.47,
    });
    s.player.skillLevels.lance = 4;
    c.cast(0, aim(520));
    expect(lunaState(s)?.q?.at).toBeCloseTo(0.25);
    expect(s.player.cooldowns[0]).toBeCloseTo(3.29);
  });
  it("advance makes an immediate enhanced auto without Q cooldown/cast count", () => {
    const { s, c, reports, casts } = core({ power: 100 });
    forestCombat(s)!.advanced = true; // fixture only, no unlock/upgrade path is supplied.
    s.player.weapons.ember = 3;
    s.player.cooldowns[0] = 4;
    const e = enemy(c, 545, 0);
    c.auto(1 / 60);
    expect(e.hp).toBe(2840);
    expect(casts).toEqual([]);
    expect(s.player.cooldowns[0]).toBe(4);
    expect(lunaState(s)?.q).toBeUndefined();
    expect(reports.map((h) => [h.raw, h.kind, h.skillSlot])).toEqual([
      [160, "attack", 0],
    ]);
  });
  it("Q hits and E multiply independent typed damage at resolution, never card damage", () => {
    const { s, c, reports, casts } = core();
    s.player.weaponTimers.ember = 99;
    const e = enemy(c, 250, 0);
    c.cast(0, aim(460));
    fireAt(c, 0.4);
    c.cast(1, aim(0));
    fireAt(c, 0.8);
    expect(e.hp).toBeCloseTo(3000 - 94 * 1.15);
    expect(lunaDamageAmp(s, "attack")).toBeCloseTo(1.15);
    expect(lunaDamageAmp(s, "skill")).toBeCloseTo(1.15);
    expect(lunaDamageAmp(s, "card")).toBe(1);
    c.damage(e, 100, "ember", false, undefined, {
      kind: "proc",
      damageType: "card",
    });
    expect(e.hp).toBeCloseTo(3000 - 94 * 1.15 - 100);
    expect(reports.map((x) => x.kind)).toEqual(["attack"]);
    expect(casts).toEqual([0, 1]);
    s.time = 5.4;
    expect(lunaDamageAmp(s, "skill")).toBe(1);
  });
  it("locks R in range, moves during windup, and only enemies in the final circle take skill damage", () => {
    const { s, c, reports } = core({
      power: 100,
      attackRangeMultiplier: 1.1,
      skillDamageMultiplier: 1.2,
      attackDamageMultiplier: 9,
    });
    s.player.weaponTimers.ember = 99;
    const initially = enemy(c, 610, 0),
      late = enemy(c, 1000, 0),
      nearPlayer = enemy(c, -100, 0),
      edge = enemy(c, 875, 0, 0);
    expect(c.cast(2, aim(1100))).toBe(true);
    expect(lunaState(s)?.r).toMatchObject({
      at: 1.5,
      center: aim(600),
      radius: 275,
    });
    s.player.x = 1780;
    s.player.y = 1410;
    late.x = 2400;
    late.y = 1810;
    initially.x = 1900;
    fireAt(c, 0.9);
    expect([late, initially, edge].map((e) => e.hp)).toEqual([
      3000, 3000, 3000,
    ]);
    c.cast(1, aim(0)); // E after confirmation still applies.
    fireAt(c, 1.5);
    fireAt(c, 1.6);
    expect([late, edge].map((e) => e.hp)).toEqual([2448, 2448]);
    expect([initially, nearPlayer].map((e) => e.hp)).toEqual([3000, 3000]);
    expect(reports.map((h) => [h.kind, h.raw, h.skillSlot])).toEqual([
      ["skill", 400, 2],
      ["skill", 400, 2],
    ]);
    expect(s.bullets).toHaveLength(0);
  });
  it("R E bonus expires before impact and does not snapshot at confirmation", () => {
    const { s, c } = core();
    s.player.weaponTimers.ember = 99;
    const en = enemy(c, 400, 0);
    c.cast(1, aim(0));
    fireAt(c, 4.6);
    c.cast(2, aim(400));
    fireAt(c, 6.1);
    expect(en.hp).toBe(2646);
  });
  it("crosses true codec and World input after save; rejects wrong role, missing or dirty spell states", () => {
    const { s } = core();
    begin(s, structuredClone(DEFAULT_PROFILE));
    const c = new World(s);
    s.player.weaponTimers.ember = 99;
    c.step(1 / 60, { x: 0, y: 0, aim: aim(520), skills: [true, false, true] });
    const initial = s.time,
      r0 = lunaState(s)!.r!;
    c.step(1 / 60, { x: 0, y: 1, aim: aim(520), forestQAim: aim(0, 620) });
    const q0 = lunaState(s)!.q!;
    expect(s.player.y).toBeGreaterThan(1800);
    expect(forestGrowth(s)?.qCasts).toBe(1);
    const stored = durable(s);
    const loaded = validateRun(stored, "luna"),
      after = new World(loaded);
    expect(lunaState(loaded)?.r).toEqual(r0);
    expect(lunaState(loaded)?.q).toEqual(q0);
    expect(lunaState(loaded)!.q!.from).toBe(initial);
    expect(after.s.time).toBe(s.time);
    const other = enemy(after, 0, 350);
    for (let i = 0; i < 115; i++)
      after.step(1 / 60, { x: 0, y: 0, aim: aim(600) });
    expect(lunaState(loaded)!.q).toBeUndefined();
    expect(lunaState(loaded)!.r).toBeUndefined();
    expect(loaded.stats.bySource["luna:q"]).toBeGreaterThan(0);
    expect(other.hp).toBeLessThan(3000);
    expect(forestGrowth(loaded)?.qCasts).toBe(1);
    for (const mutate of [
      (x: Run) => {
        x.character = "mage";
      },
      (x: Run) => {
        delete x.forestedCombat!.luna;
      },
      (x: Run) => {
        delete x.ruleset;
      },
      (x: Run) => {
        lunaState(x)!.q!.angle = 4;
      },
      (x: Run) => {
        lunaState(x)!.r!.at += 0.01;
      },
      (x: Run) => {
        lunaState(x)!.r!.center.x = 2800;
      },
      (x: Run) => {
        x.forestedCombat!.heavyRank = 1;
      },
    ]) {
      const broken = durable(stored);
      mutate(broken);
      expect(() => validateRun(broken, "luna")).toThrow();
    }
  });
});
