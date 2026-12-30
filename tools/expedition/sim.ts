import { World } from "../../src/core/world";
import {
  createChapterRun,
  freshChapterProgress,
} from "../../src/core/chapterProgress";
import { chapterTerminal, type ChapterHero } from "../../src/core/chapterRules";
import {
  chapterSkillQuotes,
  buyChapterSkill,
} from "../../src/core/chapterSkillGrowth";
import { activeUniversalWeapons } from "../../src/core/forestGrowthState";
import { growthStats } from "../../src/core/forestGrowth";
import {
  forestForgePrice,
  forgeForest,
  buyForestWeapon,
  forestWeaponPrice,
  equippedWeaponRank,
} from "../../src/core/forestRewards";
import { forestCharacter } from "../../src/data/characters";
import { forestSkill } from "../../src/data/forestSkills";
import { ENEMIES } from "../../src/data/content";
import { FOREST_CARDS } from "../../src/data/cards/starlight";
import { CombatPolicy, COMBAT_V3 } from "../../src/ai/combat";
import { observe } from "../../src/ai/types";
import { distance, segmentDistance } from "../../src/core/math";
import {
  terrainBoundaryPath04,
  terrainSegmentClear04,
} from "../../src/core/chapterTerrain04";
import type { Input, Vec } from "../../src/core/types";

import { PRIVATE_CHAPTERS } from "../../src/core/chapterRules";
import {
  chapterAvailable,
  recordChapterTerminal,
} from "../../src/core/chapterProgress";
import {
  chapterTalentPath,
  trainChapterTalent,
  chapterTalentSpend,
  type ChapterTalentRanks,
} from "../../src/core/chapterForestTalents";
import { supportsChapterForestPool } from "../../src/core/chapterRules";

import type { Run } from "../../src/core/types";
import {
  transitionForestWithCampaign,
  emptyForestLedger,
  forestDust,
} from "../../src/services/chapterForestContinuation";
import {
  observeCavernCampaign,
  emptyCavernLedger,
  cavernDust,
} from "../../src/services/chapterCavernContinuation";
import {
  observeGardenCampaign,
  emptyGardenLedger,
  gardenDust,
} from "../../src/services/chapterGardenContinuation";
import {
  observeCastleCampaign,
  emptyCastleLedger,
  castleDust,
} from "../../src/services/chapterCastleContinuation";

export type Strategy = "balanced" | "attack" | "survival";
type Boss = {
  id: number;
  kind: string;
  wave: number;
  spawn: number;
  hp: number;
  ttk: number | null;
  damage10?: number;
  observedSeconds: number;
  path: number;
  movingSeconds: number;
  nearbySeconds: number;
  engagedSeconds?: number;
  remainingHp?: number;
  pressureStarts?: number[];
  blinks?: number;
  attackStarts: number[];
  deathWave?: number;
  engagementSeconds?: number;
  cause?: "player" | "other" | "removed";
};
export function play(
  run: Run,
  strategy: Strategy,
  interval: number,
  limit = 840,
  hz = 60,
  observeAdmission?: (s: Run, wave: number) => void,
  stopAfterEncounter = false,
  seekBoss = false,
) {
  const hero = run.character as ChapterHero;
  const w = new World(run),
    s = w.s,
    p = s.player,
    j = s.journey!;
  if (s.chapterEdition !== "chapters-complete-v1" || !s.layout06)
    throw Error("Wrong rules");
  const bot = new CombatPolicy({ ...COMBAT_V3, directions: 10 });
  const score: Record<string, number> = {
    aspect_power: 23,
    power: 23,
    critical: 16,
    crit_damage: 14,
    weapon_frequency: 20,
    boss_damage: 18,
    haste: 18,
    attack_radius: 16,
    vitality: 17,
    reduction: 20,
    regen: 13,
    speed: 14,
    pickup: 7,
    experience: 12,
  };
  const strong: Record<string, number> = {
    unhurt: 60,
    duet: 70,
    collector: 75,
    boss_dominion: 60,
    dual_arms: 65,
    storm_freq: 60,
    spell_crit: 55,
    midas: 65,
    golden_rule: 38,
    fully_armed: 55,
    healthy_power: 57,
    life_barrier: 45,
    heavy_armor: 35,
    windfall: 37,
    gold_chest: 44,
    after_battle_rest: 43,
    healthy_regen: 35,
    low_hp_fury: 30,
    one_life: -1000,
    glass_cannon: -100,
    life_overflow: 5,
  };
  let input: Input = { x: 0, y: 0, aim: { x: 1800, y: 1800 } };
  let timeShop = -1,
    frames = 0,
    steps = 0,
    maxHit = 0,
    hitN = 0,
    damageSum = 0,
    death = 0,
    purchases = 0,
    forgeSpend = 0,
    skillSpend = 0;
  const waveRows: ReturnType<typeof snapshot>[] = [],
    bosses: Boss[] = [],
    seen = new Set<number>(),
    active = new Map<number, Boss>();
  const draws: { options: string[]; picked: string }[] = [];
  let wave = s.wave!.number,
    curr = { maxHit: 0, hitN: 0, sum: 0 },
    lastDamage = 0,
    lastTaken = 0;
  const lethal = new Set<number>();
  const previous = new Map<number, { x: number; y: number }>();
  const ref = new Map<number, Run["enemies"][number]>();
  const firstContact = new Map<number, number>();
  const recentContact = new Map<number, number>();
  const record = (e: Run["enemies"][number]) => {
    if (!e.bossOrdinal || seen.has(e.id)) return;
    seen.add(e.id);
    const b: Boss = {
      id: e.id,
      kind: e.kind,
      wave: s.wave!.number,
      spawn: s.time,
      hp: e.maxHp,
      ttk: null,
      observedSeconds: 0,
      path: 0,
      movingSeconds: 0,
      nearbySeconds: 0,
      attackStarts: [],
    };
    bosses.push(b);
    active.set(e.id, b);
    ref.set(e.id, e);
    previous.set(e.id, { x: e.x, y: e.y });
  };
  // Listen at the real damage boundary, not to entity disappearance. Never count despawns as kills.
  const damage = w.damage.bind(w);
  w.damage = (e, ...args) => {
    if (e.bossOrdinal) record(e);
    const host =
      e.gardenProp &&
      s.enemies.find(
        (x) =>
          x.id === e.gardenProp!.owner &&
          x.gardenAili?.possess === e.gardenProp!.local,
      );
    const hp = host?.hp ?? 0;
    const before = e.hp;
    damage(e, ...args);
    if (host && hp > 0 && host.hp <= 0) {
      record(host);
      lethal.add(host.id);
    }
    if (e.bossOrdinal && before > 0 && e.hp < before) {
      recentContact.set(e.id, s.time);
      if (!firstContact.has(e.id)) firstContact.set(e.id, s.time);
      if (e.hp <= 0) lethal.add(e.id);
    }
  };
  const released = (kind: string, id?: number) => {
    const b =
      id === undefined
        ? Array.from(active.values()).find((e) => e.kind === kind)
        : active.get(id);
    if (b && s.time - (b.attackStarts.at(-1) ?? -10) > 0.38)
      b.attackStarts.push(+s.time.toFixed(2));
  };
  const shoot = w.shoot.bind(w),
    zone = w.zone.bind(w);
  w.shoot = (...a) => {
    const result = shoot(...a);
    if (result && a[5]) released(a[4], a[6]?.motion?.owner);
    return result;
  };
  w.zone = (...a) => {
    const result = zone(...a);
    if (result && a[4]) released(a[7] ?? a[3]);
    return result;
  };
  const oldEffect = w.effect.bind(w);
  w.effect = (pt, kind, r, text) => {
    if (
      (kind === "damage" || kind === "critical") &&
      text &&
      Number.isFinite(Number(text))
    ) {
      let n = Number(text);
      maxHit = Math.max(maxHit, n);
      hitN++;
      damageSum += n;
      curr.maxHit = Math.max(curr.maxHit, n);
      curr.hitN++;
      curr.sum += n;
    }
    return oldEffect(pt, kind, r, text);
  };
  function snapshot() {
    const g = growthStats(s)!;
    return {
      wave,
      seconds: +s.time.toFixed(2),
      level: p.level,
      hp: +p.hp.toFixed(1),
      maxHp: +p.maxHp.toFixed(1),
      rolls: j.rolls,
      gold: j.gold,
      power: +g.power.toFixed(1),
      allDamage: +g.allDamage.toFixed(2),
      crit: +g.critChance.toFixed(2),
      critMult: +g.normalCritMultiplier.toFixed(2),
      reduction: +g.reduction.toFixed(2),
      attackFreq: +g.weaponFrequency.toFixed(2),
      speed: +g.speed.toFixed(1),
      dmg: Math.round(s.stats.damage - lastDamage),
      taken: Math.round(s.stats.taken - lastTaken),
      maxHit: curr.maxHit,
      meanHit: Math.round(curr.sum / Math.max(1, curr.hitN)),
      skills: p.skills.map((x) => p.skillLevels[x]),
      bossKills: s.stats.bosses,
    };
  }
  function choose() {
    let neg = s.deck?.active === "negative";
    const pick = s.choices
      .filter((id) => id !== "star_cut")
      .sort((a, b) => {
        const sc = (id: string) =>
          !neg &&
          strategy === "survival" &&
          [
            "reflection",
            "healthy_regen",
            "heavy_armor",
            "life_barrier",
            "after_battle_rest",
            "life_overflow",
          ].includes(id)
            ? 100
            : neg
              ? ({
                  wither: 1,
                  lead_foot: 2,
                  fragile: -8,
                  erosion: -7,
                  barren: 4,
                  dim_light: -6,
                  silence: -3,
                  perplexity: 0,
                }[id] ?? 0)
              : FOREST_CARDS.get(id)?.universal
                ? 90
                : (strong[id] ??
                  (FOREST_CARDS.get(id)?.category === "instant" ? 35 : 20));
        return sc(b) - sc(a);
      })[0];
    draws.push({ options: [...s.choices], picked: pick });
    if (!pick || !w.choose(pick))
      throw Error("choice " + pick + " available " + s.choices.join(","));
  }
  function shop() {
    if (s.time < timeShop) return;
    timeShop = s.time + 1.25;
    // Reserve a skill upgrade if affordable soon; use existing legal quotes and live offer costs.
    const q = chapterSkillQuotes(s)
      .filter((x) => x.stage !== "advance" || s.time > 80)
      .sort((a, b) => {
        const val = (x: typeof a) =>
          x.stage === "advance"
            ? 20
            : x.stage === 0
              ? 34 - x.from * 3
              : x.stage === 2
                ? 31 - x.from * 3
                : 24 - x.from * 2;
        return val(b) - val(a);
      });
    const skill = q[0];
    const ex = forestCharacter(hero)!.weapon;
    if (
      skill &&
      j.gold >= skill.cost &&
      (skill.from <= 2 || strategy === "balanced" || j.gold > skill.cost + 150)
    ) {
      if (buyChapterSkill(s, skill)) {
        skillSpend += skill.cost;
        purchases++;
        return;
      }
    }
    const weapons = [ex, ...activeUniversalWeapons(s).map((x) => x.id)];
    // Weapon 3rd tier first when it's affordable.
    for (const id of weapons) {
      const cost = forestWeaponPrice(s, id);
      if (
        Number.isFinite(cost) &&
        j.gold >= cost &&
        equippedWeaponRank(s, id) < 3 &&
        (id === ex || j.gold >= cost + 80)
      ) {
        if (buyForestWeapon(s, id)) {
          purchases++;
          return;
        }
      }
    }
    if (
      skill &&
      j.gold < skill.cost &&
      skill.from === 1 &&
      s.wave!.number < 5 &&
      strategy === "balanced"
    )
      return;
    const cost = forestForgePrice(s);
    if (j.gold < cost) return;
    const idx = j.offers
      .map((o, i) => ({
        i,
        v:
          (score[o.id] ?? 4) *
          (1 + 0.9 * (o.layers - 1)) *
          (strategy === "survival" &&
          ["vitality", "reduction", "regen"].includes(o.id)
            ? 3
            : 1) *
          (strategy === "attack" &&
          [
            "aspect_power",
            "power",
            "critical",
            "crit_damage",
            "weapon_frequency",
            "boss_damage",
          ].includes(o.id)
            ? 1.8
            : 1) *
          (p.hp < p.maxHp * 0.55 &&
          ["vitality", "regen", "reduction"].includes(o.id)
            ? 1.8
            : 1),
      }))
      .sort((a, b) => b.v - a.v)[0]?.i;
    if (idx !== undefined && forgeForest(s, idx)) {
      forgeSpend += cost;
      purchases++;
    }
  }
  while (
    !chapterTerminal(s) &&
    frames < hz * limit &&
    steps++ < hz * (limit + 60)
  ) {
    if (s.phase === "upgrade") {
      choose();
      continue;
    }
    if (s.phase === "dying" || s.phase === "reviving") {
      w.advancePresentation(1 / hz);
      continue;
    }
    if (s.phase === "revive") {
      death++;
      if (!w.revive()) break;
      continue;
    }
    if (s.phase !== "playing") break;
    shop();
    if (frames % interval === 0) {
      const move = bot.act(observe(s)),
        live = s.enemies
          .filter((e) => e.hp > 0)
          .map((e) => ({ e, d: distance(e, p) }))
          .sort((a, b) => a.d - b.d);
      const q = forestSkill(s, 0)!,
        r = forestSkill(s, 2)!,
        n = w.forestNumbers();
      const range =
        (q.range ??
          (hero === "warrior" || hero === "forest-meilu" ? 200 : 550)) *
        n.attackRangeMultiplier;

      const viable = live.filter(
        (t) =>
          t.d <= range &&
          !s.rocks.some((o) => segmentDistance(o, p, t.e) < o.r + 3),
      );
      const target = viable.find((t) => ENEMIES[t.e.kind]?.boss) ?? viable[0];
      const nearby = live.filter(
        (t) => t.d < (r.radius ?? 350) * n.attackRangeMultiplier,
      );
      const danger =
        live.some((t) => t.d < 130) ||
        s.bullets.some((b) => b.enemy && distance(b, p) < 105);
      // Alternative test policy only: approach the real objective instead of indefinitely
      // escaping in a straight line. Movement is still ordinary player input, never teleport.
      const focus = seekBoss ? live.find((t) => t.e.bossOrdinal) : undefined;
      if (focus && !danger && focus.d > Math.max(92, range * 0.8)) {
        const a = Math.atan2(focus.e.y - p.y, focus.e.x - p.x);
        for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5, -1.5]) {
          const x = Math.cos(a + da),
            y = Math.sin(a + da),
            to = { x: p.x + x * 64, y: p.y + y * 64 };
          if (
            terrainBoundaryPath04(s, p, to, 16) &&
            terrainSegmentClear04(p, to, 16, s.rocks)
          ) {
            move.x = x;
            move.y = y;
            break;
          }
        }
      }
      input = {
        x: move.x,
        y: move.y,
        aim: target ? { x: target.e.x, y: target.e.y } : move.aim,
        dash: move.dash && p.dashCd <= 0,
        skills: [
          p.cooldowns[0] <= 0 && !!target,
          p.cooldowns[1] <= 0 && (danger || live.length > 8),
          p.cooldowns[2] <= 0 &&
            (nearby.some((t) => ENEMIES[t.e.kind]?.boss) ||
              nearby.length >= 5 ||
              (danger && p.hp < p.maxHp * 0.4)),
        ],
      };
    } else input = { x: input.x, y: input.y, aim: input.aim };
    const priorIndex = s.bossIndex;
    w.step(1 / hz, input);
    frames++;
    for (const e of s.enemies) if (e.bossOrdinal) record(e);
    if (s.bossIndex !== priorIndex) observeAdmission?.(s, s.bossIndex * 5);
    for (const [id, b] of active) {
      const e = ref.get(id)!;
      const xy = previous.get(id)!;
      const delta = Math.hypot(e.x - xy.x, e.y - xy.y);
      b.observedSeconds += 1 / hz;
      if (delta > 1300 / hz) b.blinks = (b.blinks ?? 0) + 1;
      else {
        b.path += delta;
        if (delta > 2 / hz) b.movingSeconds += 1 / hz;
      }
      b.remainingHp = Math.max(0, Math.round(e.hp));
      const stamp = e.bossFootwork117?.last;
      if (stamp !== undefined && stamp !== b.pressureStarts?.at(-1))
        (b.pressureStarts ??= []).push(stamp);
      if (distance(e, p) < 550) b.nearbySeconds += 1 / hz;
      if (
        s.time - (recentContact.get(id) ?? -10) < 2 ||
        (distance(e, p) < 550 &&
          terrainSegmentClear04(e, p, 3, s.rocks) &&
          terrainBoundaryPath04(s, e, p, 3))
      )
        b.engagedSeconds = (b.engagedSeconds ?? 0) + 1 / hz;
      xy.x = e.x;
      xy.y = e.y;
      if (s.time - b.spawn <= 10) b.damage10 = b.hp - e.hp;
      if (e.hp <= 0 || !s.enemies.includes(e)) {
        b.cause = lethal.has(id) ? "player" : e.hp <= 0 ? "other" : "removed";
        if (b.cause === "player") {
          b.ttk = +(s.time - b.spawn).toFixed(2);
          b.deathWave = s.wave!.number;
          b.engagementSeconds = +(
            s.time - (firstContact.get(id) ?? s.time)
          ).toFixed(2);
        }
        active.delete(id);
      }
    }
    if (stopAfterEncounter && bosses.length && !active.size) break;
    if (s.wave!.number !== wave) {
      waveRows.push(snapshot());
      lastDamage = s.stats.damage;
      lastTaken = s.stats.taken;
      wave = s.wave!.number;
      curr = { maxHit: 0, hitN: 0, sum: 0 };
    }
  }
  waveRows.push(snapshot());

  return {
    hero,
    strategy,
    phase: s.phase,
    terminal: chapterTerminal(s),
    seconds: s.time,
    bosses: bosses.map((b) => ({
      ...b,
      path: Math.round(b.path),
      movingSeconds: +b.movingSeconds.toFixed(2),
      nearbySeconds: +b.nearbySeconds.toFixed(2),
      engagedSeconds: +(b.engagedSeconds ?? 0).toFixed(2),
      observedSeconds: +b.observedSeconds.toFixed(2),
    })),
    death: s.revival?.deaths ?? death,
    rolls: j.rolls,
    purchases,
    forgeSpend,
    skillSpend,
    maxHit,
    draws,
    waves: waveRows,
    final: snapshot(),
    upgrades: p.upgrades,
  };
}
export function series(
  hero: ChapterHero,
  strategy: Strategy,
  seed: number,
  interval: number,
  limit = 840,
  hz = 60,
  isolated = false,
  admission?: (s: Run, wave: number) => void,
  seekBoss = false,
  onlyIsolatedMaps?: string[],
) {
  let progress = freshChapterProgress(),
    talents: ChapterTalentRanks = {},
    earned = 0;
  const rows = [];
  for (const [i, map] of PRIVATE_CHAPTERS.entries()) {
    if (isolated && onlyIsolatedMaps && !onlyIsolatedMaps.includes(map)) continue;
    if (isolated) {
      progress = freshChapterProgress();
      earned = 0;
      talents = {};
    }
    if (!chapterAvailable(progress, map, "standard")) break;
    const run = createChapterRun(
      progress,
      map,
      hero,
      "standard",
      seed + i,
      (i + 1).toString().padStart(32, "0"),
      undefined,
      supportsChapterForestPool(map, hero) ? "forest-cards-v2" : undefined,
      talents,
      true,
    );
    const before = { revision: 0, version: 1 as const, progress },
      start = { ...before, current: structuredClone(run) };
    const result = play(
      run,
      strategy,
      interval,
      limit,
      hz,
      admission,
      false,
      seekBoss,
    );
    const row = {
      map,
      hz,
      isolated,
      seed: seed + i,
      interval,
      talents,
      earned,
      spent: chapterTalentSpend(talents),
      ...result,
      stars: 0,
      dust: 0,
    };
    rows.push(row);
    if (!result.terminal) {
      if (isolated) continue;
      break;
    }
    progress = recordChapterTerminal(progress, run);
    row.stars = progress.results.at(-1)!.stars;
    const end = { ...start, current: run, progress };
    switch (map) {
      case "forest":
        row.dust = forestDust(
          transitionForestWithCampaign(
            start,
            end,
            transitionForestWithCampaign(
              before,
              start,
              emptyForestLedger(),
              "start",
            ),
            "settle",
          ),
        );
        break;
      case "cavern":
        row.dust = cavernDust(
          observeCavernCampaign(
            start,
            end,
            observeCavernCampaign(before, start, emptyCavernLedger(), "start"),
            "settle",
          ),
        );
        break;
      case "garden":
        row.dust = gardenDust(
          observeGardenCampaign(
            start,
            end,
            observeGardenCampaign(before, start, emptyGardenLedger(), "start"),
            "settle",
          ),
        );
        break;
      case "castle":
        row.dust = castleDust(
          observeCastleCampaign(
            start,
            end,
            observeCastleCampaign(before, start, emptyCastleLedger(), "start"),
            "settle",
          ),
        );
        break;
    }
    earned += row.dust;
    for (;;) {
      const next = (["expedition", "armament", "guardian"] as const)
        .flatMap((track) => chapterTalentPath(talents, earned, track))
        .find((t) => t.state === "ready");
      if (!next) break;
      talents = trainChapterTalent(talents, earned, next.key);
    }
  }
  return rows;
}
