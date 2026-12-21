import type { Run } from "./types";
import { FOREST_MEILU_ID } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import { FOREST_SAMPLE_RULESET } from "./rulesets";

const [q, , r] = FOREST_SKILLS[FOREST_MEILU_ID];
export interface ForestMeiluState {
  qUntil: number;
  qRank: number;
  rUntil: number;
}
export function meiluState(s: Run) {
  return s.ruleset === FOREST_SAMPLE_RULESET && s.character === FOREST_MEILU_ID
    ? s.forestedCombat?.meilu
    : undefined;
}
export function meiluReduction(s: Run) {
  const f = meiluState(s);
  return f && f.qUntil > s.time + 1e-8 ? q.reduction[f.qRank - 1] : 0;
}
export function validMeiluState(
  data: unknown,
  t: number,
): data is ForestMeiluState {
  if (typeof data !== "object" || !data || Array.isArray(data)) return false;
  const f = data as ForestMeiluState;
  const timer = (n: number, max: number) =>
    typeof n === "number" &&
    Number.isFinite(n) &&
    n >= 0 &&
    n <= t + max + 0.0001;
  return (
    Number.isInteger(f.qRank) &&
    f.qRank >= 1 &&
    f.qRank <= 5 &&
    timer(f.qUntil, q.duration[0]) &&
    timer(f.rUntil, r.duration[2])
  );
}
