import type { Run, Vec } from "./types";
import { FOREST_LUNA_ID } from "../data/characters";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import { LIMITS } from "../data/content";
import { FOREST_SKILLS } from "../data/forestSkills";

export const LUNA_R_RANGE = FOREST_SKILLS[FOREST_LUNA_ID][2].range;
export const LUNA_R_WINDUP = FOREST_SKILLS[FOREST_LUNA_ID][2].charge[0];
export interface LunaQCharge {
  from: number;
  at: number;
  rank: number;
  angle: number;
}
export interface LunaRCharge {
  from: number;
  at: number;
  rank: number;
  origin: Vec;
  center: Vec;
  radius: number;
}
export interface ForestLunaState {
  ampUntil: number;
  ampRank: number;
  q?: LunaQCharge;
  r?: LunaRCharge;
}
export function lunaState(s: Run): ForestLunaState | undefined {
  return s.ruleset === FOREST_SAMPLE_RULESET && s.character === FOREST_LUNA_ID
    ? s.forestedCombat?.luna
    : undefined;
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const between = (v: unknown, lower: number, upper: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= lower && v <= upper;
const rank = (v: unknown, max: number) =>
  between(v, 1, max) && Number.isInteger(v);
const point = (v: unknown): v is Vec =>
  isRecord(v) && between(v.x, 0, LIMITS.world) && between(v.y, 0, LIMITS.world);
export function validLunaState(value: unknown, stop: number) {
  if (
    !isRecord(value) ||
    !between(value.ampUntil, 0, stop + 5.0001) ||
    !rank(value.ampRank, 5)
  )
    return false;
  const { q, r } = value;
  if (
    q !== undefined &&
    (!isRecord(q) ||
      !between(q.from, 0, stop) ||
      !between(q.at, Math.max(q.from, stop - 0.051), q.from + 16.0001) ||
      !rank(q.rank, 5) ||
      !between(q.angle, -Math.PI, Math.PI))
  )
    return false;
  if (
    r !== undefined &&
    (!isRecord(r) ||
      !between(r.from, 0, stop) ||
      !between(
        r.at,
        Math.max(r.from, stop - 0.051),
        r.from + LUNA_R_WINDUP + 0.0001,
      ) ||
      Math.abs(r.at - r.from - LUNA_R_WINDUP) > 0.0001 ||
      !rank(r.rank, 3) ||
      !point(r.origin) ||
      !point(r.center) ||
      Math.hypot(r.origin.x - r.center.x, r.origin.y - r.center.y) >
        LUNA_R_RANGE + 0.0001 ||
      !between(r.radius, 0, LIMITS.world * Math.SQRT2))
  )
    return false;
  return true;
}
