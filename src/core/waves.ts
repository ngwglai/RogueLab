import {applyExpeditionVitals} from "./expeditionBossPressure";
import {
  CROSS_25_FENCES, chapterCrossState, chapterCrossHost, chapterEndlessRestricted, chapterRecurringState, recurringChapter, CROSS_CHAPTER_FENCE, isChapterId, isPrivateChapterRun,
  localChapterEncounter, PRIVATE_CHAPTER_FENCE_AFTER,
} from "./chapterRules";
import { admitCavern25, beginCavern25 } from "./cavern25World";
import { admitLateCastleBoss } from "./castleLateWorld";
import { castleBossQa, usesCastleBossWorld } from "./castleBossWorld";
import { isGardenQa } from "./gardenWorld";
import { pairTwins } from "./cavernTwins";
import { isCavernQa } from "./cavernWorld";
import { duration, waveBonus } from "./market";
import type { Combat } from "./combat";
import type { Enemy, EnemyId, Run, Vec } from "./types";
import { difficulty, ENEMIES, LIMITS } from "../data/content";
import { mapDefinition } from "../data/maps";
import { CASTLE_MAP_ID } from "../data/castleMap";
import { environment } from "./environment";
import { random } from "./math";

export const WAVE_RULES = {
  bossEvery: 5,
  finalBoss: 4,
  normalDuration: 70,
  bossDuration: 90,
  restDuration: 5,
  maxBudget: 360,
  maxNumber: LIMITS.number,
};
export interface WaveState {
  schema: 2;
  number: number;
  startedAt: number;
  duration: number;
  budget: number;
  processed: number;
  spawned: number;
  skipped: number;
  status: "entering" | "active" | "resting";
  restUntil: number;
  boss: boolean;
  announced: boolean;
}
function budget(number: number) {
  const points = [
    [1, 28],
    [5, 52],
    [10, 86],
    [15, 120],
    [20, 156],
    [30, 210],
    [60, 280],
    [120, 360],
  ];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [a, b] = points[i - 1];
    if (number <= x) return Math.round(b + ((y - b) * (number - a)) / (x - a));
  }
  return WAVE_RULES.maxBudget;
}
export function newWave(number: number, startedAt: number): WaveState {
  number = Math.max(1, Math.min(WAVE_RULES.maxNumber, Math.floor(number)));
  const boss = number % WAVE_RULES.bossEvery === 0;
  return {
    schema: 2,
    number,
    startedAt,
    duration: boss ? WAVE_RULES.bossDuration : WAVE_RULES.normalDuration,
    budget: budget(number),
    processed: 0,
    spawned: 0,
    skipped: 0,
    status: "entering",
    restUntil: 0,
    boss,
    announced: false,
  };
}
export function entryWindow(w: WaveState) {
  return Math.min(30, 18 + (w.number - 1) * 0.3);
}
/** Explicit legacy conversion: existing enemies are already admitted, never replay them. */
export function migrateWaves(s: Run): WaveState {
  const w = newWave(
    Math.max(Math.floor(s.time / 60) + 1, s.bossIndex * 5, 1),
    s.time,
  );
  w.processed = w.budget;
  w.spawned = w.budget;
  w.status = "active";
  w.announced = true;
  for (const e of s.enemies)
    if (ENEMIES[e.kind]?.boss) e.bossOrdinal ??= Math.max(1, s.bossIndex);
  return w;
}
export function ensureWaves(s: Run) {
  return (s.wave ??= migrateWaves(s));
}
export function bossesDue(s: Run) {
  const series=recurringChapter(s);
  if(series?.host==="castle")return Math.min(series.cap/5,Math.floor(ensureWaves(s).number/WAVE_RULES.bossEvery));
  if (s.environment?.mapId === CASTLE_MAP_ID && !mapDefinition(CASTLE_MAP_ID).bosses.length)
    return usesCastleBossWorld(s) ? Math.min(4, Math.floor(ensureWaves(s).number / WAVE_RULES.bossEvery)) : 0;
  const due = Math.floor(ensureWaves(s).number / WAVE_RULES.bossEvery);
  const cap=recurringChapter(s)?.cap;
  const max=cap!==undefined?cap/5:WAVE_RULES.finalBoss+(chapterCrossHost(s)?1:0);
  return s.mode === "standard" || chapterEndlessRestricted(s) ? Math.min(max, due) : due;
}
export function waveRemaining(s: Run) {
  const w = ensureWaves(s);
  if (w.status === "resting") return Math.max(0, w.restUntil - s.time);
  return Math.max(0, w.duration - (s.time - w.startedAt));
}
/** Called before environment damage, and by the scheduler. Pending deaths settle first. */
export function prepareRest(c: Combat) {
  const s = c.s,
    w = ensureWaves(s);
  const recurring=recurringChapter(s);
  if (s.journey && (s.mode === "standard" || (chapterCrossHost(s)&&w.number===25&&!recurring) ||
      (recurring&&w.number===recurring.cap))) return;
  const clear = s.enemies.length === 0 && s.bossIndex >= bossesDue(s);
  if (w.status === "resting") {
    if (!clear) {
      w.status = "active";
      w.restUntil = 0;
    }
    return;
  }
  if (!clear || w.processed < w.budget || waveRemaining(s) <= 0) return;
  w.status = "resting";
  w.restUntil = Math.min(LIMITS.number, s.time + WAVE_RULES.restDuration);
  // A cleared arena gets an actual respite; no rewards are produced by cleanup.
  s.bullets = s.bullets.filter((b) => !b.enemy);
  s.zones = s.zones.filter((z) => !z.enemy);
  const env = environment(s);
  env.fields = env.fields.filter((f) => f.kind !== "eclipse");
  if (["兽潮来袭", "流星雨", "月蚀弹幕"].includes(s.event))
    s.eventUntil = s.time;
}
type Spawn = (
  c: Combat,
  kind: EnemyId,
  position?: Vec,
  elite?: boolean,
) => Enemy | undefined;
/** At most one transition per step. Unadmitted ordinary slots expire at the cap, not a queue. */
export function forestBossForOrdinal(ordinal: number, mode: Run["mode"], seed: number): EnemyId {
  const roster: readonly EnemyId[] = ['warden', 'wolfKing', 'witch', 'flora'];
  if (mode !== "endless" || ordinal <= roster.length)
    return roster[(ordinal - 1) % roster.length];
  // Independent of per-frame RNG; a capacity denial/reload cannot reroll the pending boss.
  let hash = (seed ^ Math.imul(ordinal, 0x9e3779b9)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return roster[((hash ^ (hash >>> 16)) >>> 0) % roster.length];
}
// Indexed by successful admission, including when a previous boss is still pursuing.
export const expeditionForestHp = [0.75, 0.90, 1.60, 1.50] as const;
const forestCampaignHp = [0.75, 0.80, 1.75, 1.50] as const;

export function tickWaves(c: Combat, _dt: number, spawn: Spawn) {
  const s = c.s;
  prepareRest(c);
  let w = ensureWaves(s);
  if (w.status === "resting" && waveRemaining(s) > 0) return;
  const hosted=chapterCrossHost(s),recurring=recurringChapter(s);
  const holdLocalBoss=hosted&&w.number===24&&(s.bossIndex<4||(recurring&&s.stats.bosses!==4)||
    s.enemies.some(e=>e.hp>0&&ENEMIES[e.kind].boss));
  const holdLast=hosted&&!recurring&&w.number===25;
  const series=chapterRecurringState(s);
  const seriesWave=recurring&&w.number>=25&&w.number%5===0;
  const waitingSeries=seriesWave&&(!series||series.schedule.admitted!==w.number/5||!!series.schedule.active);
  const seriesCap=recurring&&w.number===recurring.cap;
  if(seriesCap&&waveRemaining(s)<=0&&!waitingSeries&&series?.history.at(-1)?.receipt.ordinal===w.number/5){
    s.chapterFence=recurring.stop;
    return;
  }
  if(holdLast&&waveRemaining(s)<=0&&chapterCrossState(s)?.cleared) {
    s.chapterFence=CROSS_25_FENCES[hosted];
    return;
  }
  if (waveRemaining(s) <= 0 && !holdLocalBoss && !holdLast && !waitingSeries && !seriesCap) {
    if (w.number === PRIVATE_CHAPTER_FENCE_AFTER && chapterEndlessRestricted(s) && !hosted) {
      s.chapterFence = CROSS_CHAPTER_FENCE;
      return;
    }
    if (s.journey && s.mode === "standard" && w.number === 20) {
      // The isolated castle is not a complete chapter until the real boss roster is integrated.
      if (environment(s).mapId !== CASTLE_MAP_ID || isPrivateChapterRun(s) || mapDefinition(CASTLE_MAP_ID).bosses.length === WAVE_RULES.finalBoss) {
        s.phase = "victory";
        s.victoryClaimed = true;
        return;
      }
    }
    w = s.wave = newWave(w.number + 1, s.time);
    if (hosted&&w.number===25)beginCavern25(s);
    if (s.journey) {
      if (s.mode === "standard") {
        const finalExpedition = w.number === 20 && s.layout06 && s.chapterEdition === "chapters-complete-v1";
        w.duration = finalExpedition ? WAVE_RULES.bossDuration : duration(w.boss);
      }
      waveBonus(s);
    }
  }
  if (s.mode === "standard" && w.number > 20) {
    w.boss = false;
    w.duration = WAVE_RULES.normalDuration;
  }
  if (!w.announced) {
    w.announced = true;
    c.sound(w.boss ? "bossWave" : "wave");
  }
  const map = mapDefinition(environment(s).mapId);
  const cross=!!hosted&&(recurring?w.number>=25:w.number===25);
  if(cross&&w.number%5===0){
    admitCavern25(c,spawn);
    if(s.bossIndex<w.number/5)return;
  }
  // Pending bosses are an ordinal range [bossIndex+1, due], constant space even in endless.
  if (
    !cross && (map.bosses.length > 0 || usesCastleBossWorld(s)) && s.bossIndex < bossesDue(s) &&
    ((s.journey && s.mode === "standard") ||
      !s.enemies.some((e) => e.hp > 0 && ENEMIES[e.kind].boss))
  ) {
    const index = s.bossIndex;
    const chapter = isPrivateChapterRun(s) && isChapterId(map.id);
    const encounter = chapter && isChapterId(map.id) ? localChapterEncounter(map.id,index+1,s.mode,s.seed) : undefined;
    const kind = chapter ? encounter?.leader :
      castleBossQa(s)&&index<4 ? (["eina","shion","mia","selena"] as const)[index]
        : isGardenQa(s)&&index<4 ? (["mimi","pudding","nicole","aili"] as const)[index]
        : isCavernQa(s) && index < 3
        ? (index===0 ? "titan" : index===1 ? "alice" : "narlie")
        : map.id === "forest" && s.ruleset === "forest-sample-v1"
        ? forestBossForOrdinal(index + 1, s.mode, s.seed)
        : s.mode === "endless" && index >= 4 && index % 3 === 2
          ? "mirrorMaiden"
          : map.bosses[index % map.bosses.length];
    const e = kind ? spawn(c, kind) : undefined;
    if (e) {
      const partnerId = encounter?.partner ?? (isCavernQa(s)&&kind==="narlie" ? "noya" : undefined);
      if(partnerId){
        const partner=spawn(c,partnerId,{x:e.x+112,y:e.y});
        if(!partner){s.enemies=s.enemies.filter(x=>x!==e);return;}
        pairTwins(e,partner);
        partner.bossOrdinal=s.bossIndex+1;
        applyExpeditionVitals(s,partner);
      }
      // Both editions use their own spawn HP, including the 08 logarithmic factor.
      const ordinary = !s.ruleset && !s.chapterQa && !chapter && !s.journey?.growth;
      const preview08 = chapter && s.layout06 && s.chapterEdition === "chapters-complete-v1";
      if (map.id === "forest" && s.mode === "standard" && s.journey && (ordinary || preview08)) {
        e.maxHp *= (preview08 ? expeditionForestHp : forestCampaignHp)[index] ?? 1;
        e.hp = e.maxHp;
      }
      e.bossOrdinal = ++s.bossIndex;
      applyExpeditionVitals(s,e);
      if(usesCastleBossWorld(s))admitLateCastleBoss(s,e);
      s.event = `首领降临 · ${s.ruleset === "forest-sample-v1" && kind === "witch" ? "黑猫蒂娜" : ENEMIES[e.kind].name}`;
      s.eventUntil = s.time + 8;
      c.sound("bossWave");
    }
  }
  const elapsed = Math.max(0, s.time - w.startedAt);
  const swarm = s.event === "兽潮来袭" && s.time < s.eventUntil ? 1 / 0.6 : 1;
  const windowLength =
    s.journey && s.mode === "standard" ? w.duration - 5 : entryWindow(w);
  const target = Math.min(
    w.budget,
    Math.floor(w.budget * Math.min(1, (elapsed * swarm + 0.8) / windowLength)),
  );
  // Unlock composition by expedition progress, strength remains tied to actual survival time.
  const unlock = Math.max(s.time, (w.number - 1) * 60);
  const pool = map.spawns.filter((x) => unlock >= x.after);
  const d = difficulty(s.time);
  while (w.processed < target) {
    let roll = random(s) * pool.reduce((n, x) => n + x.weight, 0);
    const chosen = pool.find((x) => (roll -= x.weight) < 0) || pool[0];
    const elite = random(s) < d.elite;
    const kind =
      elite && unlock > 300 && random(s) < 0.3
        ? map.elite[Math.floor(random(s) * map.elite.length)]
        : chosen.kind;
    w.processed++;
    if (
      s.enemies.length < LIMITS.enemies - 3 &&
      spawn(c, kind, undefined, elite)
    )
      w.spawned++;
    else w.skipped++;
  }
  w.status = w.processed >= w.budget ? "active" : "entering";
}
