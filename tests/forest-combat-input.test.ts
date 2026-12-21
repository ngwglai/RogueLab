import { describe, expect, it } from "vitest";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { World } from "../src/core/world";
import { Combat } from "../src/core/combat";
import { forestCharacter } from "../src/data/characters";
import { forestSkill } from "../src/data/forestSkills";
import {
  forestCombat,
  forestKillType,
  forestProjectile,
  forestShape,
  ignoresForestDebuffs,
  initializeForestCombat,
  validForestCombatState,
  FOREST_RULESET,
} from "../src/core/forestCombatState";
import { baselineForestNumbers } from "../src/core/forestCombatGrowth";
import { fanContains, segmentCircleTime } from "../src/core/attackGeometry";
import { addBuff, environment } from "../src/core/environment";
import {
  DesktopSmartCast,
  TouchCastGesture,
  desktopDashAim,
  sampleTouchAim,
  aimPreview,
} from "../src/input/smartCast";
import { TouchState } from "../src/input/touchState";
import type { Run } from "../src/core/types";
const aim = (x: number, y = 0) => ({ x: 1800 + x, y: 1800 + y });
function sample(role: "ranger" | "warrior" = "ranger") {
  const s = createRun("standard", role, 912, undefined, "ward", "forest", FOREST_RULESET);
  expect(forestCombat(s)).toBeDefined();
  s.rocks = [];
  s.spawnTimer = 1000;
  s.player.crit = 0;
  return s;
}
function enemy(c: Combat, x: number, y = 0, r = 17) {
  const e = spawn(c, "crawler", aim(x, y))!;
  Object.assign(e, { hp: 2000, maxHp: 2000, speed: 0, r, timer: 1000 });
  c.grid.rebuild(c.s.enemies);
  return e;
}
function step(c: Combat, secs: number, fps = 60) {
  for (let i = 0; i < Math.round(secs * fps); i++) {
    const dt = 1 / fps;
    c.s.time += dt;
    c.s.player.invincible = Math.max(0, c.s.player.invincible - dt);
    c.auto(dt);
    c.projectiles(dt);
  }
}
describe("marked forest combat", () => {
  it("does not promote legacy ranger and rejects forged sample or legacy warrior", () => {
    const old = createRun("standard", "ranger", 912);
    expect(initializeForestCombat(old)).toBe(false);
    expect(forestCombat(old)).toBeUndefined();
    expect(old.player.hp).toBe(110);
    expect(old.player.skills).toEqual(["fire", "ward", "storm"]);
    expect(new Combat(old).cast(0, aim(250))).toBe(true);
    expect(old.zones[0].kind).toBe("fire");
    expect(validForestCombatState(old)).toBe(true);
    expect(
      validForestCombatState(
        Object.assign(structuredClone(old), { ruleset: FOREST_RULESET }),
      ),
    ).toBe(false);
    expect(() => createRun("standard", "warrior")).toThrow();
    expect(validForestCombatState({ ...old, character: "warrior" })).toBe(false);
    for (const id of ["ranger", "warrior"] as const) {
      const x = sample(id),
        d = forestCharacter(id)!;
      expect([x.player.hp, x.player.speed, x.player.regen]).toEqual([
        d.hp,
        d.speed,
        d.regen,
      ]);
      expect(validForestCombatState(x)).toBe(true);
      expect(initializeForestCombat(x)).toBe(false);
      expect(forestSkill(x, 0)?.name).toBe(
        id === "ranger" ? "箭岚" : "蓄势重斩",
      );
    }
  });
  it("seven real Q arrows share an enemy hit budget across a JSON save", () => {
    const s = sample(),
      c = new Combat(s);
    s.player.weaponTimers.bow = 99;
    const e = enemy(c, 150, 0, 70);
    expect(c.cast(0, aim(500))).toBe(true);
    expect(s.player.cooldowns[0]).toBe(9);
    expect(
      s.bullets.map((b) =>
        Math.round((Math.atan2(b.vy, b.vx) * 180) / Math.PI),
      ),
    ).toEqual([-30, -20, -10, 0, 10, 20, 30]);
    expect(s.bullets.every((b) => forestProjectile(b)?.left === 550)).toBe(
      true,
    );
    step(c, 0.1);
    const restored = JSON.parse(JSON.stringify(s)) as Run,
      w = new Combat(restored);
    expect(validForestCombatState(restored)).toBe(true);
    w.grid.rebuild(restored.enemies);
    step(w, 0.8);
    expect(restored.enemies.find((x) => x.id === e.id)?.hp).toBeCloseTo(1939.4);
    expect(restored.stats.bySource["lief:q"]).toBeCloseTo(60.6);
    expect(forestCombat(restored)?.arrowGroups).toEqual([]);
  });
  it("double ordinary arrows are independent; R damages once and creates no arrows", () => {
    const s = sample(),
      c = new Combat(s);
    forestCombat(s)!.advanced = true;
    const e = enemy(c, 190, 0, 70);
    c.auto(1 / 60);
    expect(s.bullets).toHaveLength(2);
    step(c, 0.4);
    expect(e.hp).toBeCloseTo(1884);
    s.player.weaponTimers.bow = 99;
    c.cast(2, aim(-200));
    c.hurt(100);
    expect(s.player.hp).toBe(580);
    expect(s.player.invincible).toBeCloseTo(1.2);
    step(c, 0.1);
    expect(e.hp).toBeCloseTo(1884);
    step(c, 0.1);
    expect(e.hp).toBeCloseTo(1617);
    expect(s.bullets).toHaveLength(0);
  });
  it("third tier only multiplies the power term; radial R and preview follow growth once", () => {
    const s = sample(),
      n = {
        ...baselineForestNumbers(s),
        power: 100,
        attackDamageMultiplier: 1.2,
        attackRangeMultiplier: 1.1,
      };
    const c = new Combat(s, { read: () => n });
    s.player.weapons.bow = 3;
    s.player.weaponTimers.bow = 99;
    const a = enemy(c, 445),
      b = enemy(c, 490),
      d = enemy(c, -100);
    c.cast(2, aim(50));
    step(c, 0.25);
    expect([a.hp, b.hp, d.hp].map(Math.round)).toEqual([1568, 2000, 1568]);
    expect(
      forestShape(c.effects.find((e) => e.kind === "liefVolley")!)?.radius,
    ).toBeCloseTo(462);
    expect(aimPreview(s, 0, aim(0, -100), n)?.radius).toBeCloseTo(605);
  });
  it("warrior Q waits until the next valid fan collision", () => {
    const s = sample("warrior"),
      c = new Combat(s);
    c.cast(0, aim(-150));
    c.auto(1 / 60);
    expect(forestCombat(s)?.heavyRank).toBe(1);
    const a = enemy(c, 201),
      b = enemy(c, -108),
      d = enemy(c, 236, 0, 0),
      e = enemy(c, 100);
    step(c, 0.15);
    expect([a.hp, b.hp, d.hp, e.hp]).toEqual([1886, 2000, 2000, 1886]);
    expect(forestCombat(s)?.heavyRank).toBe(0);
  });
  it("storm initial round consumes Q, cadence follows speed, no parallel ordinary attack", () => {
    for (const [x, rounds] of [
      [1, 4],
      [2, 8],
    ] as const) {
      const s = sample("warrior"),
        c = new Combat(s, {
          read: () => ({
            ...baselineForestNumbers(s),
            attackFrequencyMultiplier: x,
          }),
        });
      const e = enemy(c, -130),
        edge = enemy(c, 240, 0, 0);
      c.cast(0, aim(30));
      c.cast(2, aim(30));
      expect(e.hp).toBeCloseTo(1872);
      expect(edge.hp).toBeCloseTo(1872);
      expect(forestCombat(s)?.heavyRank).toBe(0);
      step(c, 3.98);
      expect(e.hp).toBeCloseTo(2000 - 128 - (rounds - 1) * 84);
      expect(s.stats.bySource["eirin:auto"]).toBeUndefined();
      step(c, 0.12);
      expect(s.stats.bySource["eirin:auto"]).toBeCloseTo(70);
    }
  });
  it("storm mitigation works with no hits and ends without erasing base armor", () => {
    const s = sample("warrior"),
      c = new Combat(s);
    s.player.invincible = 0;
    c.hurt(100);
    expect(s.player.hp).toBe(590);
    c.cast(2, aim(30));
    s.player.invincible = 0;
    c.hurt(100);
    expect(s.player.hp).toBe(520);
    s.time = 4;
    s.player.invincible = 0;
    c.hurt(100);
    expect(s.player.hp).toBe(430);
  });
  it("Eiring guard removes only temporary debuffs and expires only its own reservoir", () => {
    const s = sample("warrior"),
      c = new Combat(s);
    s.player.shield = 25;
    s.player.upgrades.hex_damage = 5;
    addBuff(s, "weak", 10);
    addBuff(s, "speed", 10);
    c.cast(1, aim(0));
    expect(environment(s).buffs.map((x) => x.kind)).toEqual(["speed"]);
    expect(s.player.upgrades.hex_damage).toBe(5);
    s.player.invincible = 0;
    c.hurt(40);
    expect(s.player.shield).toBeCloseTo(89);
    s.time = 4;
    c.forestMovementMultiplier();
    expect(s.player.shield).toBe(25);
    expect(ignoresForestDebuffs(s)).toBe(false);
  });
  it("Lief gust suppresses without destroying the existing temporary token", () => {
    const s = sample(),
      c = new Combat(s);
    addBuff(s, "slow", 5);
    c.cast(1, aim(0));
    expect(ignoresForestDebuffs(s)).toBe(true);
    expect(c.forestMovementMultiplier()).toBe(1.25);
    expect(environment(s).buffs[0]).toEqual({ kind: "slow", life: 5 });
    s.time = 3;
    expect(ignoresForestDebuffs(s)).toBe(false);
  });
  it("swept hits are ordered against solids and pooled bullets lose all Forest metadata", () => {
    const s = sample(),
      c = new Combat(s);
    s.player.weaponTimers.bow = 99;
    const near = enemy(c, 35, 0, 0),
      occluded = enemy(c, 60, 0, 0),
      far = enemy(c, 575, 0, 1);
    s.rocks = [{ x: 1848, y: 1800, r: 3 }];
    c.cast(0, aim(500));
    step(c, 1, 20);
    expect(near.hp).toBeCloseTo(1939.4);
    expect(occluded.hp).toBe(2000);
    expect(far.hp).toBe(2000);
    expect(c.bulletPool.length).toBeGreaterThan(0);
    c.shoot(aim(0), { x: 1, y: 0 }, 1, "enemy", "enemy", true);
    expect(forestProjectile(s.bullets.at(-1)!)).toBeUndefined();
    expect(
      segmentCircleTime({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 20, y: 5 }, 5),
    ).toBeCloseTo(0.2);
    expect(
      fanContains({ x: 0, y: 0 }, 50, 0, Math.PI / 4, { x: 31, y: 33 }, 2),
    ).toBe(true);
  });
  it("signed cooldown and excess forced crit scale typed hits, not card damage", () => {
    const s = sample(),
      m = {
        ...baselineForestNumbers(s),
        critChance: 1.5,
        cooldownMultiplier: 1.4,
        endlessMultiplier: 1.6,
        attackDamageMultiplier: 1.25,
      };
    let holds = 0;
    const c = new Combat(s, { read: () => m, forcedCrit: () => !holds++ }),
      e = enemy(c, 100);
    c.cast(0, aim(100));
    expect(s.player.cooldowns[0]).toBeCloseTo(12.6);
    c.damage(e, 10, "bow", true, aim(0), {
      damageType: "attack",
      attackId: 100,
    });
    expect(e.hp).toBeCloseTo(1942.5);
    c.damage(e, 10, "bow", false, aim(0), { damageType: "card", kind: "proc" });
    expect(e.hp).toBeCloseTo(1932.5);
    expect(holds).toBe(1);
  });
  it("facilitates typed card-kill settlement without card retriggers or rewardless farm", () => {
    const s = sample(),
      ids: string[] = [];
    let hits = 0;
    const c = new Combat(s, {
      read: baselineForestNumbers,
      onHit: () => {
        hits++;
        return { criticalWave: 0, starfall: 0, pull: false };
      },
      onKill: (_s, e) => ids.push(e.kind),
    });
    const a = enemy(c, 70),
      b = enemy(c, 140),
      p = enemy(c, 210);
    a.hp = b.hp = p.hp = 5;
    p.behavior = { ...p.behavior, rewardless: true } as NonNullable<
      typeof p.behavior
    >;
    c.damage(a, 10, "bow", false, undefined, { damageType: "card" });
    c.damage(b, 10, "bow", false, undefined, { damageType: "attack" });
    c.damage(p, 10, "bow", false, undefined, { damageType: "attack" });
    expect([forestKillType(a), forestKillType(b), forestKillType(p)]).toEqual([
      "card",
      "attack",
      "attack",
    ]);
    expect(ids).toEqual(["attack"]);
    expect(hits).toBe(2);
  });
  it("R finish callback is keyed to the whole ability, not headwind or volley first hit", () => {
    for (const id of ["ranger", "warrior"] as const) {
      const s = sample(id),
        done: number[] = [];
      const c = new Combat(s, {
        read: baselineForestNumbers,
        rCooldownScale: () => 0.8,
        finishR: (_s, n) => {
          done.push(n);
          return 0;
        },
      });
      c.cast(2, aim(0));
      expect(s.player.cooldowns[2]).toBeCloseTo(id === "ranger" ? 56 : 44);
      step(c, (id === "ranger" ? 1.2 : 4) - 0.09);
      expect(done).toHaveLength(0);
      s.player.cooldowns[2] = 0;
      expect(c.cast(2, aim(500))).toBe(false);
      step(c, 0.15);
      expect(done).toHaveLength(1);
      expect(c.cast(2, aim(500))).toBe(true);
    }
  });
});
describe("keyboard and touch contracts", () => {
  it("instant Q fires on keydown once and captures that aim even when mouse subsequently moves", () => {
    const a = new DesktopSmartCast(),
      v = aim(200);
    a.down("KeyQ", false, v, () => true);
    v.y += 50;
    a.down("KeyQ", true, v, () => true);
    expect(a.consume()).toMatchObject({
      skills: [true, false, false],
      skillAims: [aim(200)],
    });
    a.up("KeyQ", v, () => true);
    expect(a.consume().skills).toEqual([false, false, false]);
  });
  it("indicator does not cast on hold; right cancellation and release are mutually exclusive", () => {
    const a = new DesktopSmartCast("indicator"),
      r = sample();
    a.down("KeyQ", false, aim(100), () => true);
    expect(a.preview(r, aim(0, 100))?.shape).toBe("fan");
    expect(a.consume().skills[0]).toBe(false);
    expect(a.cancel()).toBe(true);
    a.up("KeyQ", aim(200), () => true);
    expect(a.consume().skills[0]).toBe(false);
    a.down("KeyQ", false, aim(100), () => true);
    a.up("KeyQ", aim(0, -100), () => true);
    expect(a.consume().skillAims[0]).toEqual(aim(0, -100));
  });
  it("touch IDs cannot overwrite movement ownership or charge cooldown if canceled", () => {
    const left = new TouchState(),
      right = new TouchCastGesture();
    left.begin(3);
    left.move(3, 0, 30, 36);
    expect(right.begin(7, 0, { x: 330, y: 620 })).toBe(true);
    expect(right.begin(8, 1, { x: 340, y: 620 })).toBe(false);
    expect(right.move(3, { x: 300, y: 620 }, false)).toBe(false);
    right.move(7, { x: 300, y: 620 }, false);
    expect(right.release(7, true)).toEqual({
      slot: 0,
      direction: { x: -1, y: 0 },
    });
    expect(left.vector).toEqual({ x: 0, y: 1 });
    right.begin(7, 0, { x: 330, y: 620 });
    right.move(7, { x: 350, y: 515 }, true);
    expect(right.release(7, true)).toBeUndefined();
    expect(left.pointer).toBe(3);
  });
  it("tap finds a target; manual aim and stationary desktop dash use their independent axes", () => {
    const s = sample(),
      c = new Combat(s);
    enemy(c, 80, 25);
    expect(sampleTouchAim(s, 0, { x: 0, y: 1 })).toEqual(aim(80, 25));
    expect(sampleTouchAim(s, 0, { x: 0, y: 1 }, { x: -1, y: 0 })).toEqual(
      aim(-550),
    );
    expect(desktopDashAim(s, { x: 0, y: 0 }, aim(0, -150))).toEqual({
      x: 0,
      y: -1,
    });
    expect(desktopDashAim(s, { x: 1, y: 0 }, aim(0, -150))).toEqual({
      x: 1,
      y: 0,
    });
  });
  it("same World step accepts the real controller queue while moving", () => {
    const s = sample(),
      w = new World(s),
      a = new DesktopSmartCast();
    s.player.weaponTimers.bow = 99;
    a.down("KeyQ", false, aim(500), () => true);
    w.step(1 / 60, { x: 0, y: -1, aim: aim(500), ...a.consume() });
    expect(s.player.y).toBeLessThan(1800);
    expect(s.bullets).toHaveLength(7);
    expect(s.player.cooldowns[0]).toBe(9);
  });
});
