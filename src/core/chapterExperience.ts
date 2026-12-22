import { isPrivateChapterRun } from "./chapterRules";
import type { Run } from "./types";

export const studyMultiplier = (s:Run) => 1 + .04 * (s.journey?.ranks.study ?? 0);

// These fixed map/encounter awards never used card XP modifiers. Apply only the
// frozen chapter talent, once at credit time, not when writing a pending purse.
export function chapterFieldExperience(s:Run,base:number){
  return isPrivateChapterRun(s) ? base*studyMultiplier(s) : base;
}
