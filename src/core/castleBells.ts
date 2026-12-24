import {terrainRocks04} from "../data/chapterTerrain04";
import {castleSeriesState,gardenBorrowedCavern} from "./cavern25Context";
import { inPrivateChapter } from "./chapterRules";
import {
  CASTLE_BELLS, CASTLE_BELL_BALANCE, CASTLE_BELL_KINDS,
  CASTLE_BELL_TEXT, type CastleBellKind, type CastleBellConfig,
} from "../data/castleBells";
import { CASTLE_GRAVE_PORTALS, CASTLE_MAP_ID, CASTLE_PILLARS, CASTLE_RULESET } from "../data/castleMap";
import { ENEMIES, LIMITS } from "../data/content";
import type { Combat } from "./combat";
import type { Enemy, Run, Vec } from "./types";

export interface CastleClockState {
  schema: 1;
  /** Combat-only time. Never advance it from wall time or from a save/load. */
  elapsed: number;
}
export interface CastleToll {
  ordinal: number;
  kind: CastleBellKind;
  at: number;
  endsAt: number;
}
export type CastleBellView = ({
  stage: "warning" | "active" | "resting";
  remaining: number;
} & CastleToll) | undefined;
type CastleSpawn = (c: Combat, kind: "ghost", at: Vec) => Enemy | undefined;

const EPS = 1e-8;
export function initialCastleClock(): CastleClockState { return { schema: 1, elapsed: 0 }; }
export function castleSeed(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
}
function validClock(clock: unknown, time: number): clock is CastleClockState {
  if (!clock || typeof clock !== "object" || Array.isArray(clock)) return false;
  const x = clock as CastleClockState;
  return Object.keys(clock).length === 2 && Object.hasOwn(clock, "schema") &&
    Object.hasOwn(clock, "elapsed") && x.schema === 1 && Number.isFinite(x.elapsed) &&
    x.elapsed >= 0 && x.elapsed <= time + EPS;
}

/** Pure, independent game PRNG lane. A toll never consumes the wave/card random stream. */
function bellHash(seed: number, ordinal: number, channel = 0) {
  let x = (seed ^ Math.imul(ordinal | 0, 0x9e3779b9) ^
    Math.imul(Math.floor(ordinal / 0x100000000), 0x27d4eb2f) ^
    Math.imul(channel, 0x165667b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}
function chooseBell(seed: number, ordinal: number, phase: CastleBellConfig["periods"][number], at: number, rules: CastleBellConfig): CastleToll {
  const total = CASTLE_BELL_KINDS.reduce((n, k) => n + phase.weights[k], 0);
  let r = bellHash(seed, ordinal) / 0x100000000 * total;
  const kind = CASTLE_BELL_KINDS.find((k) => (r -= phase.weights[k]) < 0)!;
  return { ordinal, kind, at, endsAt: at + rules.durationS[kind] };
}
function periodCount(rules: CastleBellConfig, i: number) {
  const p = rules.periods[i], until = rules.periods[i + 1]?.from ?? Infinity;
  return Math.max(0, Math.ceil((until - p.first) / p.every));
}
export function validCastleBellConfig(rules: CastleBellConfig) {
  const maxDuration = Math.max(...CASTLE_BELL_KINDS.map((k) => rules.durationS[k]));
  if (!Number.isFinite(rules.warningS) || rules.warningS <= 0 ||
      rules.periods[0]?.from !== 0 || rules.periods.length > 16 ||
      !CASTLE_BELL_KINDS.every((k) => Number.isFinite(rules.durationS[k]) && rules.durationS[k] >= 1)) return false;
  const gap = maxDuration + rules.warningS;
  return rules.periods.every((p, i) => {
    const previous = rules.periods[i - 1];
    const total = CASTLE_BELL_KINDS.reduce((n,k) => n + p.weights[k],0);
    const count = i > 0 ? periodCount(rules, i - 1) : 0;
    return [p.from, p.first, p.every].every(Number.isFinite) &&
      p.first >= p.from + rules.warningS && p.every >= gap &&
      p.first < (rules.periods[i + 1]?.from ?? Infinity) &&
      (!previous || (p.from > previous.from && count > 0 &&
        p.first - (previous.first + (count - 1) * previous.every) >= gap)) &&
      CASTLE_BELL_KINDS.every((k) => Number.isFinite(p.weights[k]) && p.weights[k] >= 0) &&
      Number.isFinite(total) && total > 0;
  });
}
export function castleTollByOrdinal(seed: number, ordinal: number, rules = CASTLE_BELLS): CastleToll | undefined {
  if (!castleSeed(seed) || !Number.isSafeInteger(ordinal) || ordinal < 1) return;
  let offset = 0;
  for (let i = 0; i < rules.periods.length; i++) {
    const p = rules.periods[i], count = periodCount(rules, i), n = ordinal - offset - 1;
    if (n < count) return chooseBell(seed, ordinal, p, p.first + n * p.every, rules);
    offset += count;
  }
}
/** Direct lookup (constant for the fixed period table) even after a very long endless run. */
export function castleTollsAt(seed: number, elapsed: number, rules = CASTLE_BELLS) {
  let last: CastleToll | undefined, next: CastleToll | undefined, offset = 0;
  for (let i = 0; i < rules.periods.length; i++) {
    const p = rules.periods[i], count = periodCount(rules, i);
    const n = Math.min(count - 1, Math.floor((elapsed - p.first) / p.every));
    if (n >= 0) last = chooseBell(seed, offset + n + 1, p, p.first + n * p.every, rules);
    const future = Math.max(0, n + 1);
    if (future < count) {
      next = chooseBell(seed, offset + future + 1, p, p.first + future * p.every, rules);
      break;
    }
    offset += count;
  }
  return { last, next };
}
export function hasCastleBells(s: Run) {
  return (s.ruleset === CASTLE_RULESET && s.environment?.mapId === CASTLE_MAP_ID) || inPrivateChapter(s,"castle");
}
function castleClock(s: Run) {
  return hasCastleBells(s)
    ? s.environment?.castleBell : undefined;
}
function clockRuns(s: Run) { return s.phase === "playing" && s.wave?.status !== "resting"; }
export function castleBellView(s: Run): CastleBellView {
  const clock = castleClock(s);
  if (!clock) return;
  const { last, next } = castleTollsAt(s.seed, clock.elapsed);
  const active = last && last.endsAt > clock.elapsed;
  const warning = next && next.at - clock.elapsed <= CASTLE_BELLS.warningS + EPS;
  if (active) return { ...last!, stage: clockRuns(s) ? "active" : "resting", remaining: last!.endsAt - clock.elapsed };
  if (warning) return { ...next!, stage: clockRuns(s) ? "warning" : "resting", remaining: next!.at - clock.elapsed };
}
export function castleBellStatusText(s: Run) {
  const view = castleBellView(s);
  if (!view) return "";
  const entry = CASTLE_BELL_TEXT[view.kind];
  const phase = view.stage === "warning" ? "巨钟将响" : view.stage === "resting" ? "钟声暂停" : "午夜钟声";
  return `${phase} · ${entry.label} ${Math.max(1, Math.ceil(view.remaining))}秒 · ${entry.effect}`;
}
/**
 * Fraction of the current simulation interval genuinely under the effect.
 * Using the beginning as well as the end handles both sides of a boundary.
 */
export function castleBellSeconds(s: Run, kind: CastleBellKind, dt: number): number {
  const clock = castleClock(s);
  if (!clock || !clockRuns(s) || !Number.isFinite(dt) || dt <= 0) return 0;
  const { last } = castleTollsAt(s.seed, clock.elapsed);
  if (!last || last.kind !== kind) return 0;
  return Math.max(0, Math.min(clock.elapsed, last.endsAt) -
    Math.max(clock.elapsed - dt, last.at));
}
export function castleActionSpeed(s: Run, dt: number) {
  return dt + castleBellSeconds(s, "manaTide", dt) * (CASTLE_BELL_BALANCE.manaTideRate - 1);
}

function undeadEntry(c: Combat, toll: CastleToll, spawn: CastleSpawn) {
  const s = c.s, positions = CASTLE_GRAVE_PORTALS;
  const { wraithAliveCap, wraithBatch, wraithMinPlayerDistance, wraithMaxPlayerDistance } = CASTLE_BELL_BALANCE;
  let room = Math.min(
    LIMITS.enemies - 3 - s.enemies.length, wraithBatch,
    wraithAliveCap - s.enemies.filter((e) => e.hp > 0 && e.castleBellOrdinal !== undefined).length,
  );
  if (room <= 0) return;
  const radius = ENEMIES.ghost.r;
  const preferred = bellHash(s.seed, toll.ordinal, 1) % positions.length;
  const spots = positions.map((_, i) => positions[(preferred + i) % positions.length]);
  // Visible-to-travel distance is preferred; use farther authored portals only
  // if the player has moved to an outer corner. Never spawn on top of the player.
  const near = spots.filter((p) => Math.hypot(p.x - s.player.x, p.y - s.player.y) <= wraithMaxPlayerDistance);
  const far = spots.filter((p) => Math.hypot(p.x - s.player.x, p.y - s.player.y) > wraithMaxPlayerDistance);
  for (const p of [...near, ...far]) {
    if (room <= 0) break;
    if (Math.hypot(p.x - s.player.x, p.y - s.player.y) < wraithMinPlayerDistance ||
        s.rocks.some((r) => Math.hypot(p.x - r.x, p.y - r.y) < r.r + radius + 14) ||
        s.enemies.some((e) => e.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < e.r + radius + 18)) continue;
    const e = spawn(c, "ghost", p);
    if (!e) continue;
    e.castleBellOrdinal = toll.ordinal;
    c.effect(p, "portal", 49);
    room--;
  }
}
/** Real engine tick: one ringing and at most one admission pass per crossed toll. */
export function advanceCastleBells(c: Combat, dt: number, spawn?: CastleSpawn) {
  const s = c.s, clock = castleClock(s);
  if (!clock || !clockRuns(s) || !Number.isFinite(dt) || dt <= 0 || dt > 0.05 + EPS) return;
  const before = clock.elapsed;
  clock.elapsed = Math.min(s.time, before + dt);
  const toll = castleTollsAt(s.seed, clock.elapsed).last;
  if (!toll || toll.at <= before || toll.at > clock.elapsed) return;
  c.sound("castle-midnight-bell");
  if (toll.kind === "undeadRise" && spawn) undeadEntry(c, toll, spawn);
  return toll;
}
/** Same ordinary gold ledger as any kill, once in the existing rewarded-death branch. */
export function creditCastleBellGold(s: Run, e: Enemy) {
  if (!s.journey || e.hp > 0 || e.behavior?.rewardless) return 0;
  const clock = castleClock(s);
  if (!clock || s.wave?.status === "resting") return 0;
  const toll = castleTollsAt(s.seed, clock.elapsed).last;
  if (!toll || toll.kind !== "goldenNight" || toll.endsAt <= clock.elapsed) return 0;
  const extra = ENEMIES[e.kind].boss ? CASTLE_BELL_BALANCE.goldBoss
    : e.elite ? CASTLE_BELL_BALANCE.goldElite : CASTLE_BELL_BALANCE.goldCommon;
  const before = s.journey.gold;
  s.journey.gold = Math.min(LIMITS.number, before + extra);
  return s.journey.gold - before;
}

export function validateCastleSave(s: Run) {
  const env = s.environment;
  if (!hasCastleBells(s))
    return env?.castleBell === undefined && s.enemies.every((e) => e.castleBellOrdinal === undefined);
  const authored=s.chapterTerrain04?terrainRocks04("castle",s.layout06?s.seed:undefined):CASTLE_PILLARS;
  const engineered=castleSeriesState(s)?s.rocks.filter(r=>!r.cavernObstacle):s.rocks;
  if(castleSeriesState(s)&&s.rocks.some(r=>r.cavernObstacle&&(r.crystalId!==undefined||
    !gardenBorrowedCavern(s,r.cavernObstacle.owner)||
    engineered.some(p=>Math.hypot(p.x-r.x,p.y-r.y)<p.r+r.r))))return false;
  if (!env || env.mapId !== CASTLE_MAP_ID || !castleSeed(s.seed) || !validClock(env.castleBell, s.time) ||
      env.candies.length || env.fields.length || env.crystals.length || env.destroyed.length ||
      env.rule !== 0 || engineered.length !== authored.length ||
      !engineered.every((r, i) => r.x === authored[i].x && r.y === authored[i].y &&
        r.r === authored[i].r && r.crystalId === undefined)) return false;
  let associated = 0;
  return s.enemies.every((e) => {
    if (e.castleBellOrdinal === undefined) return true;
    const toll = castleTollByOrdinal(s.seed, e.castleBellOrdinal);
    return e.kind === "ghost" && !e.elite && !e.behavior?.rewardless &&
      toll?.kind === "undeadRise" && toll.at <= env.castleBell!.elapsed &&
      ++associated <= CASTLE_BELL_BALANCE.wraithAliveCap;
  });
}
