import { readFileSync } from "node:fs";
import { FEIYE_VISUALS, VISUALS } from "../src/data/visuals";
import { paintFeiyeField } from "../src/render/forestFeiyeVfx";
import { ASSET_IDS } from "../src/services/assets";
import { expect, test } from "vitest";
import { Combat } from "../src/core/combat";
import { World } from "../src/core/world";
import { createRun } from "../src/core/create";
import { ai, spawn } from "../src/core/director";
import { FOREST_FEIYE_ID } from "../src/data/characters";
import {
  FOREST_RULESET,
  forestCombat,
  forestProjectile,
} from "../src/core/forestCombatState";
import {
  baselineForestNumbers,
  type ForestHit,
  type ForestNumbers,
} from "../src/core/forestCombatGrowth";
import {
  feiyeState,
  feiyeExtraQ,
  feiyeFearUntil,
} from "../src/core/forestFeiyeState";
import { FEIYE_EXPERIMENTAL_EMBER_CHANCE } from "../src/core/forestFeiye";
import { DEFAULT_PROFILE, validateRun } from "../src/services/storage";
import { begin } from "../src/core/market";
import { growthStats } from "../src/core/forestGrowth";
import { forestGrowth } from "../src/core/forestGrowthState";
import { aimPreview, sampleTouchAim } from "../src/input/smartCast";
import { random } from "../src/core/math";
import type { EnemyId, Run } from "../src/core/types";
const point = (dx = 0, dy = 0) => ({ x: 1800 + dx, y: 1800 + dy });
function run() {
  const s = createRun(
    "standard",
    FOREST_FEIYE_ID,
    476,
    undefined,
    "ward",
    "forest",
    FOREST_RULESET,
  );
  s.rocks = [];
  s.spawnTimer = 10;
  s.player.crit = 0;
  return s;
}
function testCombat(n: Partial<ForestNumbers> = {}) {
  const s = run(),
    hits: ForestHit[] = [],
    casts: number[] = [];
  const c = new Combat(s, {
    read: () => ({ ...baselineForestNumbers(s), critChance: 0, ...n }),
    onHit: (_, h) => {
      hits.push(h);
      return { criticalWave: 0, starfall: 0, pull: false };
    },
    onCast: (_, e) => casts.push(e.slot),
  });
  s.player.weaponTimers.ember = 99;
  return { s, c, hits, casts };
}
function target(
  c: Combat,
  dx: number,
  dy = 0,
  r = 0,
  kind: EnemyId = "crawler",
) {
  const e = spawn(c, kind, point(dx, dy))!;
  Object.assign(e, { hp: 3000, maxHp: 3000, speed: 0, r, timer: 1000 });
  c.grid.rebuild(c.s.enemies);
  return e;
}
function at(c: Combat, clock: number) {
  c.s.time = clock;
  c.grid.rebuild(c.s.enemies);
  c.auto(1 / 60);
}
test("Feiye stats are honest and distinct from both Luna and ordinary mage", () => {
  expect(() => createRun("standard", FOREST_FEIYE_ID, 476)).toThrow();
  const s = begin(run(), structuredClone(DEFAULT_PROFILE));
  expect(growthStats(s)).toMatchObject({
    power: 56,
    maxHp: 560,
    reduction: 0.03,
    attackFrequency: 0.84,
    speed: 220,
    regen: 0.9,
    attackRange: 430,
  });
  expect(validateRun(JSON.parse(JSON.stringify(s)), "feiye").character).toBe(
    FOREST_FEIYE_ID,
  );
  expect(createRun("standard", "mage", 476).player.hp).toBe(95);
});
test("auto is one real swept fireball, not a legacy splash or lunar beam", () => {
  const { s, c, hits } = testCombat();
  s.player.weaponTimers.ember = 0;
  const targetA = target(c, 200, 0, 12),
    targetB = target(c, 225, 22, 5);
  c.auto(1 / 60);
  expect(s.bullets).toHaveLength(1);
  const a = s.bullets[0];
  expect(a.kind).toBe("ember");
  expect(forestProjectile(a)).toMatchObject({
    kind: "attack",
    left: 430,
    credit: "feiye:auto",
  });
  expect(targetA.hp).toBe(3000);
  c.projectiles(0.36);
  expect(targetA.hp).toBe(2944);
  expect(targetA.burn).toBe(0);
  expect(targetB.hp).toBe(3000);
  expect(hits.map((x) => [x.kind, x.raw, x.direct])).toEqual([
    ["attack", 56, true],
  ]);
  expect(s.bullets).toHaveLength(0);
});
test("ground targeting and previews keep a fixed cast reach and growing radius", () => {
  const { s, c } = testCombat({ attackRangeMultiplier: 1.2 });
  s.player.skillLevels.lance = 4;
  const n = c.forestNumbers(),
    preview = aimPreview(s, 0, point(800), n);
  expect(preview).toMatchObject({
    shape: "circle",
    radius: 174,
    target: point(460),
  });
  expect(sampleTouchAim(s, 0, { x: 1, y: 0 }, { x: 48, y: 0 }, n)).toEqual(
    point(230),
  );
  c.cast(0, point(800));
  expect(feiyeState(s)!.pits[0]).toMatchObject({
    center: point(460),
    radius: 174,
    rank: 4,
  });
});
test("eight half-second true skill hits; outside targets never enter the periodic damage", () => {
  const { s, c, hits } = testCombat();
  const e = target(c, 220),
    out = target(c, 220, 103);
  c.cast(0, point(220));
  at(c, 0.49);
  expect(e.hp).toBe(3000);
  for (let i = 1; i <= 8; i++) at(c, 0.5 * i);
  expect(e.hp).toBeCloseTo(3000 - 8 * 26.2);
  expect(out.hp).toBe(3000);
  expect(feiyeState(s)?.pits).toEqual([]);
  expect(hits).toHaveLength(8);
  expect(
    hits.every((h) => h.kind === "skill" && h.skillSlot === 0 && !h.direct),
  ).toBe(true);
  expect(new Set(hits.map((h) => h.attackId)).size).toBe(8);
});
test("staggered overlaps share a victim cooldown and departing targets cease taking hits", () => {
  const { s, c, hits } = testCombat();
  const e = target(c, 220),
    traveler = target(c, 222);
  c.cast(0, point(220));
  at(c, 0.25);
  s.player.cooldowns[0] = 0;
  c.cast(0, point(220)); // deliberately desynchronised independent duration.
  for (let i = 2; i <= 17; i++) {
    if (i === 3) traveler.y += 200;
    at(c, i / 4);
  }
  expect(hits.filter((x) => x.targetId === e.id)).toHaveLength(8);
  expect(hits.filter((x) => x.targetId === traveler.id)).toHaveLength(1);
  expect(feiyeState(s)?.pits).toEqual([]);
});
test("fear makes a real archer flee, stops new aim (not already-fired bullets), excludes bosses", () => {
  const { s, c } = testCombat();
  const bow = target(c, 125, 0, 12, "archer"),
    boss = target(c, 160, 0, 8, "warden");
  bow.speed = 60;
  bow.timer = 0;
  c.shoot(point(160, -200), { x: 0, y: -1 }, 42, "enemy", "enemy", true);
  const old = s.bullets[0],
    oldY = old.y;
  c.cast(1, point());
  expect(feiyeFearUntil(s, bow.id)).toBe(1);
  expect(feiyeFearUntil(s, boss.id)).toBe(0);
  boss.hp = 0;
  const before = bow.x;
  s.time = 0.25;
  ai(c, 0.04);
  c.projectiles(0.04);
  expect(bow.x).toBeGreaterThan(before);
  expect(old.y).toBeLessThan(oldY);
  expect(s.bullets).toHaveLength(1);
  s.time = 1.05;
  ai(c, 0.04);
  expect(s.bullets).toHaveLength(2);
});
test("R grants exactly 3 extra casts during ordinary cooldown and preserves its natural countdown", () => {
  const s = begin(run(), structuredClone(DEFAULT_PROFILE)),
    w = new World(s),
    step = (slot: number, x: number) =>
      w.step(1 / 60, {
        x: 0,
        y: 0,
        aim: point(x),
        skills: [slot === 0, false, slot === 2],
      });
  step(0, 110);
  expect(s.player.cooldowns[0]).toBeCloseTo(8);
  step(2, 0);
  expect(feiyeExtraQ(s)).toBe(3);
  for (const center of [145, 235, 380]) step(0, center);
  expect(feiyeExtraQ(s)).toBe(0);
  expect(feiyeState(s)!.pits.map((p) => p.center)).toEqual(
    [110, 145, 235, 380].map((x) => point(x)),
  );
  step(0, 450);
  expect(feiyeState(s)!.pits).toHaveLength(4);
  expect(s.player.cooldowns[0]).toBeCloseTo(8 - 5 / 60);
  expect(forestGrowth(s)?.qCasts).toBe(4);
  expect(s.player.cooldowns[2]).toBeCloseTo(65 - 4 / 60);
});
test("ordinary ready Q is the fourth cast after extra charges; unused extras clear at the real end", () => {
  for (const used of [1, 3]) {
    const { s, c, casts } = testCombat();
    c.cast(2, point(0));
    for (let i = 0; i < used; i++) expect(c.cast(0, point(i * 40))).toBe(true);
    if (used === 3) {
      expect(s.player.cooldowns[0]).toBe(0);
      expect(c.cast(0, point(350))).toBe(true);
      expect(c.cast(0, point(390))).toBe(false);
      expect(s.player.cooldowns[0]).toBe(8);
      expect(casts).toEqual([2, 0, 0, 0, 0]);
    }
    at(c, 8);
    expect(feiyeExtraQ(s)).toBe(0);
    expect(feiyeState(s)?.extra).toBe(0);
  }
});
test("R damage boost is applied on actual pit damage under the live timer, not copied damage", () => {
  const { s, c } = testCombat();
  const en = target(c, 480);
  c.cast(0, point(460));
  at(c, 0.4);
  c.cast(2, point());
  at(c, 0.5);
  expect(en.hp).toBeCloseTo(3000 - 26.2 * 1.2);
  c.damage(en, 100, "ember", false, undefined, {
    kind: "proc",
    damageType: "card",
  });
  expect(en.hp).toBeCloseTo(3000 - 26.2 * 1.2 - 100);
  expect(s.stats.bySource["feiye:q"]).toBeCloseTo(31.44);
});
test("test-only advanced kill leaves one Q-grade pit at the corpse without consuming Q or counting casts", () => {
  const { s, c, casts } = testCombat();
  const prime = target(c, 80);
  let winning = 0;
  for (; winning < 100; winning++)
    if (random({ ...s, rng: winning }) < FEIYE_EXPERIMENTAL_EMBER_CHANCE) break;
  expect(winning).toBeLessThan(100);
  forestCombat(s)!.advanced = true;
  s.player.skillLevels.lance = 5;
  s.player.cooldowns[0] = 4;
  s.rng = winning;
  c.damage(prime, 4000, "ember", false, undefined, { damageType: "attack" });
  expect(feiyeState(s)!.pits).toHaveLength(1);
  expect(feiyeState(s)!.pits[0]).toMatchObject({
    advance: true,
    center: point(80),
    radius: 160,
    rank: 5,
  });
  expect(s.player.cooldowns[0]).toBe(4);
  expect(casts).toEqual([]);
  const card = target(c, 125);
  s.rng = winning;
  c.damage(card, 4000, "ember", false, undefined, {
    damageType: "card",
    kind: "proc",
  });
  expect(feiyeState(s)!.pits).toHaveLength(1);
});
test("real World saves the frenzy and staggered schedule; corrupt duplicate fire victims and extra counts reject", () => {
  const s = begin(run(), structuredClone(DEFAULT_PROFILE)),
    w = new World(s);
  w.step(1 / 60, { x: 0, y: 0, aim: point(100), skills: [true, false, true] });
  const before = s.player.cooldowns[0];
  w.step(1 / 60, { x: 0, y: 0, aim: point(300), skills: [true] });
  for (let i = 0; i < 33; i++) w.step(1 / 60, { x: 0, y: 0, aim: point(100) });
  expect(s.player.cooldowns[0]).toBeLessThan(before);
  const raw = JSON.parse(JSON.stringify(s)) as Run,
    restored = validateRun(raw, "feiye"),
    state = feiyeState(restored)!;
  expect(feiyeExtraQ(restored)).toBe(2);
  expect(state.pits.map((p) => p.ticks)).toEqual([1, 1]);
  expect(state).toEqual(feiyeState(s));
  const resumed = new World(restored);
  resumed.step(1 / 60, { x: 0, y: 0, aim: point(380), skills: [true] });
  expect(feiyeExtraQ(restored)).toBe(1);
  expect(state.pits.at(-1)?.center).toEqual(point(380));
  for (const mutate of [
    (x: Run) => {
      x.forestedCombat!.feiye!.extra = 4;
    },
    (x: Run) => {
      x.forestedCombat!.feiye!.pits[0].ticks = 8;
    },
    (x: Run) => {
      x.forestedCombat!.feiye!.pits[1].id = x.forestedCombat!.feiye!.pits[0].id;
    },
    (x: Run) => {
      delete x.forestedCombat!.feiye;
    },
    (x: Run) => {
      x.character = "mage";
    },
  ]) {
    const damaged = structuredClone(raw);
    mutate(damaged);
    expect(() => validateRun(damaged, "feiye")).toThrow();
  }
});
test("a saved staggered overlapping pit cannot hit the same live victim twice in half a second", () => {
  const s = begin(run(), structuredClone(DEFAULT_PROFILE)),
    w = new World(s);
  s.player.weaponTimers.ember = 99;
  const body = target(w, 220, 0, 10);
  w.cast(0, point(220));
  for (let i = 0; i < 15; i++) w.step(1 / 60, { x: 0, y: 0, aim: point(220) });
  s.player.cooldowns[0] = 0;
  w.cast(0, point(220));
  for (let i = 0; i < 15; i++) w.step(1 / 60, { x: 0, y: 0, aim: point(220) });
  expect(body.hp).toBeCloseTo(2973.8);
  expect(feiyeState(s)!.lastPit).toEqual([[body.id, 1]]);
  const restored = validateRun(JSON.parse(JSON.stringify(s)), "feiye");
  const live = new World(restored);
  for (let i = 0; i < 17; i++)
    live.step(1 / 60, { x: 0, y: 0, aim: point(220) });
  expect(live.s.enemies.find((e) => e.id === body.id)?.hp).toBeCloseTo(2973.8);
  for (let i = 0; i < 14; i++)
    live.step(1 / 60, { x: 0, y: 0, aim: point(220) });
  expect(live.s.enemies.find((e) => e.id === body.id)?.hp).toBeCloseTo(2947.6);
});
test("a full synthetic 221-enemy overlap is deterministic and does not duplicate spell damage", () => {
  const { s, c, hits } = testCombat();
  const template = target(c, 220);
  for (let i = 0; i < 220; i++) {
    s.enemies.push({
      ...structuredClone(template),
      id: s.nextId++,
      x: template.x + (i % 13) - 6,
      y: template.y + Math.floor(i / 13),
    });
  }
  c.grid.rebuild(s.enemies);
  c.cast(2, point());
  for (let i = 0; i < 4; i++) c.cast(0, point(220));
  at(c, 0.5);
  expect(hits).toHaveLength(221);
  expect(new Set(hits.map((h) => h.targetId)).size).toBe(221);
  expect(s.stats.bySource["feiye:q"]).toBeCloseTo(221 * 26.2 * 1.2);
  const peak = feiyeState(s)!.lastPit.length;
  expect(peak).toBe(221);
});

test("unmarked fire pits retain damage radius and flames in each quality, with original opt-in assets", () => {
  const { c, s } = testCombat();
  c.cast(0, point(220));
  let flames=0;
  let draws: number[][] = [];
  const sc = new Proxy(
    {},
    {
      get:
        (_o, k) =>
        (...args: number[]) => {
          if (k === "strokeCircle") draws.push(args);
          if(k==="fillTriangle")flames++;
          return sc;
        },
    },
  ) as unknown as Parameters<typeof paintFeiyeField>[0];
  const before = JSON.stringify(s);
  for (const high of [true, false]) {
    draws = [];flames=0;
    paintFeiyeField(
      sc,
      s,
      (x) => x,
      (y) => y,
      high,
    );
    expect(draws).toEqual([]);
    expect(flames).toBeGreaterThan(0);
    expect(feiyeState(s)!.pits[0]).toMatchObject({center:{x:2020,y:1800},radius:100});
    expect(JSON.stringify(s)).toBe(before);
  }
  expect(ASSET_IDS.some((a) => a.id.includes("forest-feiye"))).toBe(false);
  expect(
    Object.values(VISUALS).some((p) =>
      p.startsWith("experimental-roles/feiye/"),
    ),
  ).toBe(false);
  for (const path of new Set(Object.values(FEIYE_VISUALS))) {
    const result = readFileSync(
      new URL("../qa/assets/" + path, import.meta.url),
    );
    expect(result.length).toBeGreaterThan(150);
  }
});
