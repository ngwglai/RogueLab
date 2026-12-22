import { forestSkill } from "../data/forestSkills";
import { isPrivateChapterRun } from "./chapterRules";
import { forestGrowth } from "./forestGrowthState";
import type { Run } from "./types";

// Trial only. Default/release builds do not offer this purchase.
export const CHAPTER_Q_TRIAL = {
  enabled: () => import.meta.env?.VITE_CHAPTER_Q_TRIAL === "private-q-v1",
  cost: 180,
  firstReward: 1,
} as const;
export type ChapterQQuote = Readonly<{runId:string; map:string; hero:"ranger"|"warrior"; from:1; cost:number}>;
export function chapterQQuote(s:Run):ChapterQQuote|undefined {
  if(!CHAPTER_Q_TRIAL.enabled()||!isPrivateChapterRun(s)||s.mode!=="standard"||
     (s.character!=="ranger"&&s.character!=="warrior")||s.phase!=="playing"||!s.recordId||!s.journey||
     !s.environment || !s.wave || s.wave.number<5 || s.choices.length ||
     (s.deck?.pending.positive??0)>0 || (s.deck?.pending.negative??0)>0) return;
  const g=forestGrowth(s), bit=1<<(CHAPTER_Q_TRIAL.firstReward-1);
  if(!g||!(g.bossMask&bit)||!(s.journey.bossMask&bit)||
     (s.revival?.rewardedBoss??0)<CHAPTER_Q_TRIAL.firstReward||g.pendingBosses||g.pendingLevels||g.offers||
     forestSkill(s,0)?.level!==1) return;
  return {runId:s.recordId,map:s.environment.mapId,hero:s.character,from:1,cost:CHAPTER_Q_TRIAL.cost};
}
export function buyChapterQ(s:Run,quote:ChapterQQuote):boolean {
  const current=chapterQQuote(s), j=s.journey;
  if(!current||!j||current.runId!==quote.runId||current.map!==quote.map||current.hero!==quote.hero||
     current.from!==quote.from||current.cost!==quote.cost||j.gold<current.cost) return false;
  j.gold-=current.cost;
  s.player.skillLevels[s.player.skills[0]]=2;
  return true;
}
