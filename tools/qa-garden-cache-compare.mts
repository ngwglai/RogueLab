import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { World } from "../src/core/world.ts";
import { decodeChapterRun, decodeChapterSlot, nextChapterSlot } from "../src/services/expeditionStorage.ts";
import { growthStats } from "../src/core/forestGrowth.ts";
import type { Input, Run } from "../src/core/types.ts";

const [folder, witness = "live-derived"] = process.argv.slice(2);
assert.ok(folder, "usage: node --import tsx tools/qa-garden-cache-compare.mts <proof directory> [live-derived|garden-real4]");
const read = (file: string) => JSON.parse(readFileSync(resolve(folder, file), "utf8"));
const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const withoutCache = (s: Run) => {
  const { attack: _, ...player } = s.player;
  return { ...s, player };
};
// Only the shared pre-existing shoot() Vec spread leaves these Enemy-only fields on
// recycled bullet objects. None are read as Bullet fields by the real tick. Keep
// them visible in evidence; never discard unrecognized differences or run fields.
const optionalEnemyKeys = new Set([
  "behavior", "burn", "burnPower", "burnSource", "charge", "elite", "freeze", "hit",
  "hp", "maxHp", "phase", "slow", "speed", "timer",
  "bossOrdinal", "forestBoss", "forestTarget", "dashPattern",
  "cavernQueen", "cavernTwin", "cavernBoss", "castleBellOrdinal", "castleBoss",
  "castleLate", "gardenNicole", "gardenAili", "gardenProp", "castleProp",
  "gardenBoss", "gardenFood", "gardenConsumed",
]);
function tidyCurrentFrame(run: Run) {
  return {
    ...withoutCache(run),
    bullets: run.bullets.map(b => Object.fromEntries(Object.entries(b).filter(([k]) => !optionalEnemyKeys.has(k)))),
  };
}
function differences(a: unknown, b: unknown, path = "", out: string[] = []) {
  if (Object.is(a, b)) return out;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) {
    out.push(path);
    return out;
  }
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && Array.isArray(b) && a.length !== b.length)) {
    out.push(path + ".length");
    return out;
  }
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const p = path ? path + "." + key : key;
    if (!Object.hasOwn(A, key) || !Object.hasOwn(B, key)) out.push(p);
    else differences(A[key], B[key], p, out);
    if (out.length >= 40) break;
  }
  return out;
}
const dt = 1 / 60;
function verify(live: World, loaded: World, label: string, allowPriorPoolHistory: boolean) {
  const old = live.s, newer = loaded.s;
  assert.notEqual(old.player.attack, newer.player.attack);
  assert.equal(newer.player.attack, growthStats(old)?.allDamage);
  const firstReadDelta = differences(old, newer);
  assert.deepEqual(firstReadDelta, ["player.attack"]);
  const actor = old.garden25?.schedule.active!.actors[0]!;
  assert.equal(actor.kind, "crystalQueen");
  const enemy = old.enemies.find(e => e.id === actor.id)!;
  const oldAttack = old.player.attack, newAttack = newer.player.attack;
  const base = { time: old.time, damage: old.stats.damage, kills: old.stats.kills, bosses: old.stats.bosses,
    bySource: { ...old.stats.bySource }, rng: old.rng, HP: old.player.hp, gold: old.journey!.gold,
    cooldown: old.player.cooldowns[0], bodyHp: enemy.hp, role: old.character, weapons: { ...old.player.weapons } };
  let firstPaid: unknown, firstBodyHit: unknown, firstStep: unknown, ticks = 0;
  let qPaid: unknown, immediatePostLoadFirstHit: unknown, immediatePostLoadQHit: unknown;
  const poolDifferences = new Set<string>();
  for (let i = 0; i < 150; i++) {
    const s0 = live.s, paid0 = s0.stats.damage, kills0 = s0.stats.kills, bosses0 = s0.stats.bosses;
    const source0 = { ...s0.stats.bySource };
    const pos = s0.enemies.find(e => e.id === actor.id);
    const previousBody = pos?.hp;
    const beforeTick = s0.time;
    const reopenInput = (!firstPaid || !qPaid) ? structuredClone(s0) : undefined;
    const key: Input = { x: 0, y: 0, aim: pos ? { x: pos.x, y: pos.y } : enemy, skills: [i === 0, false, false] };
    for (const w of [live, loaded]) {
      if (w.s.phase === "upgrade") assert.ok(w.choose(w.s.choices[0]));
      w.step(dt, key);
    }
    ticks++;
    const a = withoutCache(live.s), b = withoutCache(loaded.s);
    const rawDelta = differences(a, b);
    if (rawDelta.length) {
      assert.ok(allowPriorPoolHistory, label + " strict equal frame " + i + ": " + rawDelta.join(","));
      for (const x of rawDelta) {
        const m = /^bullets\.\d+\.([^.]+)(?:\.|$)/.exec(x);
        assert.ok(m && optionalEnemyKeys.has(m[1]), label + " unexpected run field " + x);
        poolDifferences.add(m[1]);
      }
      assert.deepEqual(differences(tidyCurrentFrame(live.s), tidyCurrentFrame(loaded.s)), []);
    }
    const s = live.s, now = s.enemies.find(e => e.id === actor.id);
    const perTick = Object.fromEntries(Object.entries(s.stats.bySource).map(([k, v]) =>
      [k, v - (source0[k] ?? 0)]).filter(([, v]) => Number(v)>0));
    const count = { frame: i+1, beforeTick, tickTime: s.time, amount: s.stats.damage - paid0, bySource: perTick,
      kills: s.stats.kills - kills0, bosses: s.stats.bosses - bosses0 };
    if (i === 0) firstStep = { ...count, cooldown: s.player.cooldowns[0], targetHp: now?.hp, nextId:s.nextId };
    function replayExactlyOnePaidTick() {
      assert.ok(reopenInput);
      // The same genuinely reached pre-hit frame is encoded through the chapter codec.
      const fresh = new World(decodeChapterRun(JSON.parse(JSON.stringify(reopenInput))));
      const reopenedDifference = differences(reopenInput, fresh.s);
      assert.ok(reopenedDifference.every(path => path === "player.attack"),
        "first paid frame restoration changed non-cache fields: "+reopenedDifference.join(","));
      if (reopenedDifference.length) assert.equal(fresh.s.player.attack,growthStats(reopenInput)?.allDamage);
      if (fresh.s.phase === "upgrade") assert.ok(fresh.choose(fresh.s.choices[0]));
      fresh.step(dt, key);
      const actual = {damage:fresh.s.stats.damage - paid0, bySource:fresh.s.stats.bySource,
        kills:fresh.s.stats.kills - kills0, bosses:fresh.s.stats.bosses - bosses0};
      assert.ok(count.amount > 0);
      assert.equal(actual.damage,count.amount);
      assert.deepEqual(actual.bySource,s.stats.bySource);
      assert.equal(actual.kills,count.kills); assert.equal(actual.bosses,count.bosses);
      assert.deepEqual(differences(tidyCurrentFrame(s),tidyCurrentFrame(fresh.s)),[]);
      return {inputHash:digest(reopenInput), changedByReopen:reopenedDifference, gameStepsFromReopenToDamage:1,
        targetHpAfter:fresh.s.enemies.find(e=>e.id===actor.id)?.hp??0, ...count};
    }
    if (!firstPaid && s.stats.damage > paid0) {
      firstPaid = count;
      immediatePostLoadFirstHit = replayExactlyOnePaidTick();
    }
    if (!qPaid && perTick["lief:q"]) {
      qPaid = count;
      immediatePostLoadQHit = replayExactlyOnePaidTick();
    }
    if (!firstBodyHit && previousBody !== undefined &&
       ((now && now.hp < previousBody) || (!now && s.garden25?.cleared?.receipt.actors.some(a => a.id === actor.id)))) {
      firstBodyHit = { ...count, target: actor.id, hpBefore: previousBody, hpAfter: now?.hp ?? 0 };
    }
    if (firstPaid && firstBodyHit && qPaid) break;
  }
  assert.ok(firstPaid, "must see actual paid attack, not just a timer bump");
  assert.ok(firstBodyHit, "must compare actual Queen HP change or defeat");
  assert.ok(qPaid,"cast must pay actual lief:q damage, not only enter cooldown");
  return { label, actor, base, firstReadDelta, cachedAttack: { original: oldAttack, canonical: newAttack },
    firstStep, firstPaid, firstBodyHit, qPaid, immediatePostLoadFirstHit, immediatePostLoadQHit, matchingCombatFrames: ticks,
    comparedTimeActorEquipmentRngAndAllRunFieldsExceptTheDerivedCacheAndListedNonBulletPoolMetadata: true,
    priorPoolMetadataOnly: [...poolDifferences].sort(), endHash: digest(tidyCurrentFrame(live.s)) };
}
if (witness === "live-derived") {
  const slot = decodeChapterSlot(read("garden-real2.garden-endless.wave24.json"));
  const live = new World(decodeChapterRun(slot.current));
  for (let i = 0; i < 11200 && !live.s.garden25?.schedule.active; i++) {
    if (live.s.phase === "upgrade") assert.ok(live.choose(live.s.choices[0]));
    assert.equal(live.s.phase, "playing");
    live.step(dt, { x: i % 80 < 40 ? .35 : -.35, y: i % 140 < 70 ? .1 : -.1 });
  }
  const before = JSON.parse(JSON.stringify(live.s));
  const saved = decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(slot, slot.revision, { kind: "save", run: live.s }))));
  const loaded = new World(decodeChapterRun(saved.current));
  assert.equal(digest(before), digest(live.s), "the save transaction did not mutate the running World");
  console.log(JSON.stringify(verify(live, loaded, witness, true), null, 2));
} else {
  assert.ok(/^garden-real[0-9]+$/.test(witness), "invalid proof stem");
  const audit = read(witness + ".garden-endless.projection-audit.json");
  const slot = decodeChapterSlot(read(witness + ".garden-endless.active25.json"));
  const raw = structuredClone(slot.current!);
  raw.player.attack = audit.rawAttack;
  assert.equal(digest(raw), audit.before, "reconstruct exactly the audited live snapshot, not a manufactured combat base");
  console.log(JSON.stringify(verify(new World(raw), new World(decodeChapterRun(raw)), witness + "-same-frame", false), null, 2));
}
