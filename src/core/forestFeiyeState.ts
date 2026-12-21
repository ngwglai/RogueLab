import type { Run, Vec } from "./types";
import { FOREST_FEIYE_ID } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import { LIMITS } from "../data/content";
import { FOREST_SAMPLE_RULESET } from "./rulesets";

export const FEIYE_TICK = 0.5;
export const FEIYE_TICKS = 8;
export const FEIYE_PIT_LIMIT = 1000;
export const FEIYE_EXTRA = 3;
const [, fear, r] = FOREST_SKILLS[FOREST_FEIYE_ID];
const EPS = 1e-8;
export type Deadline = [number, number];
export interface FirePit {
  id: number;
  center: Vec;
  from: number;
  ticks: number;
  radius: number;
  rank: number;
  advance: boolean;
}
export interface ForestFeiyeState {
  frenzyUntil: number;
  frenzyRank: number;
  extra: number;
  pits: FirePit[];
  fear: Deadline[];
  lastPit: Deadline[];
}
export function feiyeState(s: Run) {
  return s.ruleset === FOREST_SAMPLE_RULESET && s.character === FOREST_FEIYE_ID
    ? s.forestedCombat?.feiye
    : undefined;
}
export function feiyeExtraQ(s: Run) {
  const f = feiyeState(s);
  return f && f.frenzyUntil > s.time + EPS ? f.extra : 0;
}
const fearsByRows = new WeakMap<Deadline[], Map<number, number>>();
export function feiyeFearUntil(s: Run, id: number) {
  const rows = feiyeState(s)?.fear;
  if (!rows?.length) return 0;
  let map = fearsByRows.get(rows);
  if (!map) {
    map = new Map(rows);
    fearsByRows.set(rows, map);
  }
  return map.get(id) ?? 0;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const num = (x: unknown, a: number, b: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= a && x <= b;
const integer = (x: unknown, a: number, b: number): x is number =>
  num(x, a, b) && Number.isSafeInteger(x);
function deadlines(v: unknown, t: number, max: number, nextId: number) {
  return (
    Array.isArray(v) &&
    v.length <= LIMITS.enemies &&
    v.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        integer(row[0], 1, nextId - 1) &&
        num(row[1], 0, t + max + 0.0001),
    ) &&
    new Set(v.map((row) => row[0])).size === v.length
  );
}
export function validFeiyeState(v: unknown, t: number, nextId: number) {
  if (
    !object(v) ||
    !num(v.frenzyUntil, 0, t + r.duration[0] + 0.0001) ||
    !integer(v.frenzyRank, 1, 3) ||
    !integer(v.extra, 0, FEIYE_EXTRA) ||
    (v.extra !== 0 && (v.frenzyUntil <= 0 || v.frenzyUntil < t - 0.051)) ||
    !deadlines(v.fear, t, fear.duration[4], nextId) ||
    !deadlines(v.lastPit, t, FEIYE_TICK, nextId) ||
    !Array.isArray(v.pits) ||
    v.pits.length > FEIYE_PIT_LIMIT
  )
    return false;
  const ids = new Set<number>();
  for (const p of v.pits) {
    if (
      !object(p) ||
      !num(p.id, 1, nextId - 1) ||
      !Number.isSafeInteger(p.id) ||
      ids.has(p.id) ||
      !num(p.from, Math.max(0, t - FEIYE_TICK * FEIYE_TICKS - 0.051), t) ||
      !integer(p.ticks, 0, FEIYE_TICKS - 1) ||
      !integer(p.rank, 1, 5) ||
      !num(p.radius, Number.EPSILON, LIMITS.world * Math.SQRT2) ||
      typeof p.advance !== "boolean" ||
      !object(p.center) ||
      !num(p.center.x, 0, LIMITS.world) ||
      !num(p.center.y, 0, LIMITS.world) ||
      p.from + FEIYE_TICK * p.ticks > t + 0.0001
    )
      return false;
    ids.add(p.id);
  }
  return true;
}
