import { it, expect } from "vitest";
import { createRun } from "../src/core/create";
import { World } from "../src/core/world";
import {
  available,
  blank,
  branches,
  paths,
  migrateTree,
  prerequisite,
  train,
  refund,
  settle,
  rating,
  talents,
  route,
} from "../src/core/campaign";
import {
  bulkForge,
  batchSize,
  begin,
  buy,
  forge,
  earn,
  fuse,
  price,
  rerollBody,
} from "../src/core/market";
import { eligible, offer, redraw } from "../src/core/cardPool";
import { grant } from "../src/core/rewards";
import { newWave } from "../src/core/waves";
import { validateRun, DEFAULT_PROFILE } from "../src/services/storage";
import { recipes } from "../src/data/contracts";
import { spawn } from "../src/core/director";
import { refresh } from "../src/core/cardPool";
import { criticalMultiplier } from "../src/core/damage";
import { modifier, recalculate } from "../src/core/fate";
const fresh = () =>
  begin(createRun("standard", "ranger", 345), DEFAULT_PROFILE);

it("all permanent branches coexist and refund exactly without revoking stars", () => {
  const p = blank();
  p.dust = 100000;
  p.stars.forest = 3;
  expect(train(p, "rewrite")).toBe(false);
  for (const ids of Object.values(branches))
    for (const k of ids) {
      for (let i = 0; i < talents[k][1]; i++) expect(train(p, k)).toBe(true);
      expect(train(p, k)).toBe(false);
    }
  const s = begin(createRun("standard"), { ...DEFAULT_PROFILE, progress: p });
  expect(s.journey!.gold).toBe(325);
  expect(s.revival!.remaining).toBe(1);
  expect(Object.values(s.player.weapons)).toEqual([2]);
  expect(s.journey!.offers.some((x) => x.layers >= 2)).toBe(true);
  refund(p);
  refund(p);
  expect(p.dust).toBe(100000);
  expect(p.stars.forest).toBe(3);
  expect(validateRun(s).journey!.ranks.rewrite).toBe(1);
});
it("the two pools do not sell weapons or duplicate a slot redraw on reload", () => {
  const s = fresh();
  s.journey!.ranks.rewrite = 1;
  expect(
    eligible(s).every(
      (u) => !u.weapon && u.type !== "属性" && u.id !== "ascend",
    ),
  ).toBe(true);
  expect(grant(s, "weapon_bow")).toBe(false);
  expect(rerollBody(s, 1)).toBe(true);
  expect(rerollBody(validateRun(s), 1)).toBe(false);
  const first = s.journey!.offers[0],
    fee = price(s);
  expect(forge(s, 0)).toBe(true);
  expect(s.player.upgrades[first.id]).toBe(first.layers);
  expect(s.journey!.gold).toBe(150 - fee);
  expect(buy(s, "drone")).toBe(false);
  offer(s);
  const old = [...s.choices];
  expect(redraw(s, 0)).toBe(true);
  expect(s.choices.slice(1)).toEqual(old.slice(1));
  expect(old).not.toContain(s.choices[0]);
  expect(redraw(validateRun(s), 0)).toBe(false);
  expect(forge(s, 0)).toBe(false);
});
it("weapon tiers cost gold and persist independently of draws", () => {
  const s = fresh();
  s.journey!.gold = 1000;
  for (let i = 0; i < 3; i++) expect(buy(s, "drone")).toBe(true);
  expect(validateRun(s).player.weapons.drone).toBe(3);
  expect(buy(s, "drone")).toBe(false);
  expect(s.journey!.gold).toBe(390);
});
it("contracts are consumed once and shed penalties, even after saving", () => {
  const s = fresh();
  for (const [i, r] of recipes.entries()) {
    expect(fuse(s, i)).toBe(false);
    for (const id of r.pair) expect(grant(s, id)).toBe(true);
    expect(fuse(s, i)).toBe(true);
    expect(fuse(s, i)).toBe(false);
    expect(grant(s, r.pair[0])).toBe(false);
  }
  const t = validateRun(s);
  expect(t.journey!.fused).toEqual([0, 1, 2]);
  expect(t.player.maxHp).toBe(fresh().player.maxHp);
  expect(t.player.attack).toBeCloseTo(1.35);
  expect(modifier(t, "taken")).toBe(1);
  expect(modifier(t, "xp")).toBe(1.4);
  earn(t, false, false);
  expect(t.journey!.gold).toBe(156);
});
it("normal kills pay gold and xp in the same frame", () => {
  const s = fresh(),
    w = new World(s);
  spawn(w, "crawler", { x: 1900, y: 1800 })!.hp = 0;
  w.step(0.02, { x: 0, y: 0, aim: { x: 0, y: 0 } });
  expect(s.journey!.gold).toBe(154);
  expect(s.player.xp).toBeGreaterThan(0);
  expect(s.gems.length).toBeGreaterThan(0);
});
it("one star advances and only a single perfect clear opens endless", () => {
  const p = blank(),
    profile = { ...DEFAULT_PROFILE, progress: p };
  expect(() => begin(createRun("endless"), profile)).toThrow();
  for (const [bosses, deaths, n] of [
    [1, 1, 1],
    [4, 1, 2],
    [3, 0, 2],
    [4, 0, 3],
  ]) {
    const s = fresh(),
      w = new World(s);
    s.wave = newWave(20, 0);
    s.time = s.wave.duration - 0.01;
    s.stats.bosses = bosses;
    s.bossIndex = 4;
    s.revival!.deaths = deaths;
    expect(rating(s)).toBe(0);
    w.step(0.02, { x: 0, y: 0, aim: { x: 0, y: 0 } });
    expect(rating(s)).toBe(n);
    const id = bosses + "-" + deaths;
    expect(settle(s, p, id)).toBeGreaterThan(0);
    expect(settle(s, p, id)).toBe(0);
    expect(available(profile, "cavern", "standard")).toBe(true);
    expect(available(profile, "garden", "standard")).toBe(false);
    expect(available(profile, "forest", "endless")).toBe(n === 3);
    w.continueEndless();
    expect(s.mode).toBe(n === 3 ? "endless" : "standard");
  }
});
it("new chapters scale the same spawn on every map", () => {
  const p = blank();
  let last = 0;
  for (const id of route) {
    const s = begin(
      createRun("standard", "ranger", 5, undefined, undefined, id),
      { ...DEFAULT_PROFILE, progress: p },
    );
    const e = spawn(new World(s), "crawler")!;
    expect(e.maxHp).toBeGreaterThan(last);
    last = e.maxHp;
    p.stars[id] = 1;
  }
});
it("batch uses displayed price, spends only available gold and yields the same draws as manual choices", () => {
  const s = fresh();
  s.journey!.gold = 410;
  const draft = structuredClone(s);
  const quote = batchSize(s);
  expect(s.rng).toBe(draft.rng);
  expect(bulkForge(s)).toBe(quote.count);
  expect(s.journey!.gold).toBe(410 - quote.total);
  for (let i = 0; i < quote.count; i++) {
    const options = draft.journey!.offers;
    const highest = Math.max(...options.map((x) => x.layers));
    expect(
      forge(
        draft,
        options.findIndex((x) => x.layers === highest),
      ),
    ).toBe(true);
  }
  expect(s.journey).toEqual(draft.journey);
  expect(s.player).toEqual(draft.player);
});
it("standard bosses may die out of order and each pays a single spark", async () => {
  const { rewardBossLife } = await import("../src/core/revival");
  const s = fresh(),
    w = new World(s);
  s.bossIndex = 4;
  const { MAPS } = await import("../src/data/maps");
  for (const ordinal of [4, 2, 3, 1]) {
    const e = spawn(w, MAPS.forest.bosses[ordinal - 1])!;
    e.hp = 0;
    e.bossOrdinal = ordinal;
    expect(rewardBossLife(s, e)).toBe(true);
    expect(rewardBossLife(s, e)).toBe(false);
  }
  expect(s.revival!.earned).toBe(4);
});
it("early defeat is worth no stars, cannot earn twice, and continuation does not repay standard kills", () => {
  const p = blank(),
    s = fresh();
  s.stats.kills = 160;
  s.stats.bosses = 4;
  s.phase = "dead";
  expect(rating(s)).toBe(0);
  expect(settle(s, p, "failed")).toBe(58);
  expect(settle(s, p, "failed")).toBe(0);
  expect(p.stars.forest).toBe(0);
  s.phase = "victory";
  settle(s, p, "clear");
  new World(s).continueEndless();
  s.phase = "dead";
  expect(settle(s, p, "continued")).toBe(0);
  expect(p.stars.forest).toBe(3);
});
it("corrupt shop and slot data cannot poison a checkpoint", () => {
  const s = fresh();
  s.journey!.gold = -1;
  expect(() => validateRun(s)).toThrow();
  s.journey!.gold = 10;
  s.journey!.offers[0].id = "weapon_bow";
  expect(() => validateRun(s)).toThrow();
});

it("each track forks after rank one and accepts either learning order", () => {
  expect(Object.values(branches).flat().sort()).toEqual(
    Object.keys(talents).sort(),
  );
  for (const { trunk, left, right } of Object.values(paths)) {
    for (const lanes of [
      [left, right],
      [right, left],
    ]) {
      const p = blank();
      p.dust = 10000;
      for (const lane of lanes)
        for (const key of lane) expect(train(p, key)).toBe(false);
      for (const key of trunk) expect(train(p, key)).toBe(true);
      for (const lane of lanes)
        for (const [i, key] of lane.entries()) {
          expect(prerequisite(key)).toBe(i ? lane[i - 1] : trunk.at(-1));
          expect(train(p, key)).toBe(true);
        }
      refund(p);
      expect(p.dust).toBe(10000);
    }
  }
});
it("refunds the original tree only once", () => {
  const p = blank();
  delete p.treeVersion;
  p.ranks = { draw: 2 };
  p.dust = 15;
  p.spent = 75;
  p.stars.forest = 3;
  migrateTree(p);
  expect(p.dust).toBe(90);
  expect(p.ranks).toEqual({});
  train(p, "power");
  migrateTree(p);
  expect(p.dust).toBe(60);
  expect(p.stars.forest).toBe(3);
});
it("retains only general forge cards and migrates removed offers", () => {
  const s = fresh();
  s.player.level = 5;
  const pool = eligible(s, "positive", true);
  expect(pool.map((x) => x.id).sort()).toEqual(
    "burn shatter haste vitality stride critical renew magnet power armor scholar crit_damage boss_hunter tempo"
      .split(" ")
      .sort(),
  );
  expect(pool.every((u) => !u.requires && !u.conditions.source)).toBe(true);
  s.player.upgrades.burn = 1;
  expect(
    eligible(s, "positive", true).some((u) => u.id === "burning_judge"),
  ).toBe(true);
  s.journey!.offers = [
    { id: "bow_power", layers: 1 },
    { id: "ascend", layers: 1 },
    { id: "wide", layers: 1 },
  ];
  offer(s);
  s.choices = ["chest_common", "reroll", "forget"];
  const t = validateRun(s);
  expect(t.journey!.offers.every((x) => pool.some((u) => x.id === u.id))).toBe(
    true,
  );
  expect(t.choices.every((x) => eligible(t).some((u) => x === u.id))).toBe(
    true,
  );
});
it("locks per-slot rerolls behind rewrite and preserves negative polarity", () => {
  const s = fresh();
  offer(s, [], "negative");
  expect(redraw(s, 0)).toBe(false);
  s.journey!.ranks.rewrite = 1;
  for (let i = 0; i < 3; i++) {
    const before = [...s.choices];
    expect(redraw(s, i)).toBe(true);
    expect(before).not.toContain(s.choices[i]);
    expect(s.choices[i]).toMatch(/^hex_/);
    expect(redraw(validateRun(s), i)).toBe(false);
  }
  offer(s, [], "positive");
  expect(refresh(s)).toBe(false);
  expect(redraw(s, 0)).toBe(true);
});
it("uncaps stats and all seven curses while limiting total weapon speed", () => {
  const s = fresh(),
    p = s.player;
  Object.assign(p.upgrades, {
    critical: 20,
    magnet: 15,
    stride: 50,
    haste: 100,
    tempo: 40,
  });
  recalculate(s);
  expect(p.crit).toBeGreaterThan(2);
  expect(criticalMultiplier(s)).toBeGreaterThan(3);
  expect(p.speed).toBeGreaterThan(1000);
  expect(p.magnet).toBeGreaterThan(900);
  expect(p.cooldown).toBeCloseTo(1 / 13);
  const w = new World(s);
  spawn(w, "crawler", { x: 1850, y: 1800 });
  w.auto(0.01);
  expect(p.weaponTimers.bow).toBeCloseTo(0.65 / 3);
  expect(validateRun(s).player.speed).toBe(p.speed);
  for (const u of eligible(s, "negative"))
    for (let i = 0; i < 20; i++) expect(grant(s, u.id)).toBe(true);
  expect(p.speed).toBeGreaterThan(0);
  expect(p.maxHp).toBeGreaterThan(0);
  expect(validateRun(s).fate!.curses.wither).toBe(20);
});
it("new opening talents survive reload without applying twice or modifying old runs", () => {
  const progress = blank();
  progress.ranks = { capital: 1, bounty: 1, interest: 1 };
  const old = begin(createRun("standard"), { ...DEFAULT_PROFILE, progress });
  Object.assign(progress.ranks, { magnet: 1, haste: 1, aegis: 1 });
  const s = validateRun(
    begin(createRun("standard"), { ...DEFAULT_PROFILE, progress }),
  );
  expect(s.player.magnet).toBe(old.player.magnet + 60);
  expect(s.player.cooldown).toBeCloseTo(old.player.cooldown - 0.06);
  expect(s.player.shield).toBe(24);
  expect(validateRun(old).journey!.ranks).toEqual({
    capital: 1,
    bounty: 1,
    interest: 1,
  });
});

it("boss bounty, tier-three rebate and contract draws grant only on matching events", () => {
  const s = fresh(),
    j = s.journey!;
  j.ranks = { trophy: 1, salvage: 1, oracle: 1 };
  earn(s, false, false);
  expect(j.gold).toBe(154);
  earn(s, true, false);
  expect(j.gold).toBe(329);
  j.gold = 1000;
  expect(buy(s, "drone")).toBe(true);
  expect(buy(s, "drone")).toBe(true);
  expect(j.gold).toBe(670);
  expect(buy(s, "drone")).toBe(true);
  expect(buy(s, "drone")).toBe(false);
  expect(j.gold).toBe(435);
  for (const card of recipes[0].pair) expect(grant(s, card)).toBe(true);
  expect(fuse(s, 0)).toBe(true);
  expect(fuse(s, 0)).toBe(false);
  expect(validateRun(s).deck!.pending.positive).toBe(1);
});

it("the fifth forge heals once, including across a save and batch purchase", () => {
  const s = fresh();
  s.journey!.gold = 10000;
  s.journey!.ranks.breath = 1;
  s.player.hp = 1;
  for (let i = 0; i < 4; i++) {
    const choice = s.journey!.offers.findIndex(
      (o) => !["vitality", "ascend"].includes(o.id),
    );
    expect(forge(s, choice)).toBe(true);
    expect(s.player.hp).toBe(1);
  }
  const t = validateRun(structuredClone(s));
  const control = structuredClone(t);
  delete control.journey!.ranks.breath;
  expect(bulkForge(t)).toBe(5);
  expect(bulkForge(control)).toBe(5);
  expect(t.player.hp).toBeGreaterThan(control.player.hp);
});
