import {chapterBalance1224} from "./chapterBalance1224";
import {completeChapterEdition} from "./chapterEdition";
import { forestSkill } from "../data/forestSkills";
import { isPrivateChapterRun, type ChapterHero } from "./chapterRules";
import { forestGrowth } from "./forestGrowthState";
import type { Run } from "./types";

type Stage=0|1|2|"advance";
type Row=Readonly<{stage:Stage;from:number;reward:0|1|2|3|4;cost:number}>;
const row=(stage:Stage,from:number,reward:Row["reward"],cost:number):Row=>({stage,from,reward,cost});
// Opt-in next slice only. Prices and earning milestones are test policy, not design-table values.
// From W15 onward there is a real purchase window before the final boss.
// Same milestone opens several sequential tiers; the quote CAS still buys exactly one.
const limitedTrialRanks:readonly Row[]=[
  row(0,1,1,180),row(0,2,2,280),row(0,3,3,360),row(0,4,3,460),
  row(1,1,2,180),row(1,2,3,280),row(1,3,3,360),row(1,4,3,460),
  row(2,1,3,280),row(2,2,3,400),
  row("advance",0,3,450),
];
// Early skill upgrades are a gold choice, not a boss reward. Profession advance still requires W15.
const earlyRanks:readonly Row[]=[
 row(0,1,0,100),row(0,2,0,180),row(0,3,0,300),row(0,4,0,420),
 row(1,1,0,100),row(1,2,0,180),row(1,3,0,300),row(1,4,0,420),
 row(2,1,0,180),row(2,2,0,300),row("advance",0,3,450),
];
const policy:Readonly<Record<ChapterHero,readonly Row[]>>={
  ranger:limitedTrialRanks,warrior:limitedTrialRanks,"forest-luna":limitedTrialRanks,
  "forest-feiye":limitedTrialRanks,"forest-meilu":limitedTrialRanks,
};
const advanceNames:Readonly<Record<ChapterHero,string>>={
 ranger:"双弦",warrior:"巨刃","forest-luna":"常驻聚光","forest-feiye":"余火","forest-meilu":"反击",
};
export const chapterSkillGrowthEnabled=()=>completeChapterEdition()||import.meta.env?.VITE_CHAPTER_Q_TRIAL==="private-skill-growth-v2";
export type ChapterSkillQuote=Readonly<Row & {runId:string; map:string; hero:ChapterHero; name:string}>;
export function chapterSkillQuotes(s:Run):ChapterSkillQuote[] {
  const g=forestGrowth(s),j=s.journey,f=s.forestedCombat,map=s.environment?.mapId,runId=s.recordId;
  if(!chapterSkillGrowthEnabled()||!isPrivateChapterRun(s)||(s.mode!=="standard"&&!(chapterBalance1224(s)&&s.mode==="endless"&&!s.victoryClaimed))||s.phase!=="playing"||
     !runId||!map||!j||!f||!g||s.choices.length||g.pendingBosses||g.pendingLevels||g.offers||
     (s.deck?.pending.positive??0)>0||(s.deck?.pending.negative??0)>0) return [];
  const hero=f.character as ChapterHero;
  return (chapterBalance1224(s)?earlyRanks:(policy[hero]??[])).flatMap(rule=>{
    if(rule.reward){
      const bit=1<<(rule.reward-1);
      if((s.wave?.number??0)<rule.reward*5||(s.mode==="standard"&&(!(g.bossMask&bit)||!(j.bossMask&bit)))||(s.revival?.rewardedBoss??0)<rule.reward)return [];
    }
    if(rule.stage==="advance"){
      // Giant Blade must not modify an already wound heavy swing or an active storm.
      if(f.advanced||f.heavyRank||f.stormUntil>s.time||f.luna?.q||f.luna?.r)return [];
      return [{...rule,runId,map,hero,name:advanceNames[hero]}];
    }
    const skill=forestSkill(s,rule.stage);
    return skill?.level===rule.from?[{...rule,runId,map,hero,name:skill.name}]:[];
  });
}
export function buyChapterSkill(s:Run,quote:ChapterSkillQuote):boolean {
  const q=chapterSkillQuotes(s).find(x=>x.stage===quote.stage);
  if(!q||q.runId!==quote.runId||q.hero!==quote.hero||q.map!==quote.map||q.from!==quote.from||
     q.reward!==quote.reward||q.cost!==quote.cost||s.journey!.gold<q.cost)return false;
  s.journey!.gold-=q.cost;
  if(q.stage==="advance")s.forestedCombat!.advanced=true;
  else s.player.skillLevels[s.player.skills[q.stage]]=q.from+1;
  return true;
}
