import {COMPLETE_CHAPTER_EDITION,completeChapterEdition} from "./chapterEdition";
import {masteryNaturalMode,masteryQaMode} from "./privateMasteryMode";
import { MASTERY, MASTERY_PATHS } from "../data/cards/starlight";
import { isPrivateChapterRun,ownsChapterForestPool,recurringModeFor,recurringChapter } from "./chapterRules";
import type { Run, Vec, Rock } from "./types";
import { LIMITS } from "../data/content";

export type Mastery = typeof MASTERY_PATHS[number];
export function naturalMasteryRun(s:Run){
  if(!masteryNaturalMode()||!isPrivateChapterRun(s))return false;
  if(s.mode==="standard")return true;
  if(completeChapterEdition()&&s.chapterEdition===COMPLETE_CHAPTER_EDITION)return s.mode==="endless"&&(s.environment?.mapId==="forest"||!!recurringChapter(s));
  if(!s.victoryClaimed)return false;
  const map=s.environment?.mapId;
  if(map==="forest")return s.chapterRoundMode===undefined;
  const expected=recurringModeFor(map,s.character,s.mode);
  return !!expected&&s.chapterRoundMode===expected;
}
export const privateMasteryRun=(s:Run)=>naturalMasteryRun(s)||
  (masteryQaMode()||import.meta.env?.DEV&&import.meta.env?.MODE==="test")&&ownsChapterForestPool(s)&&s.mode==="standard";
export function ownedMastery(s:Run):Mastery|undefined {
  if(!privateMasteryRun(s))return;
  const u=s.player.upgrades;
  return MASTERY_PATHS.find(side=>u[MASTERY[side].result]===1);
}
export function masteryCard(id:string){
  return MASTERY_PATHS.some(side=>MASTERY[side].result===id||MASTERY[side].parts.includes(id));
}
export function validPrivateMastery(s:Run){
  const u=s.player.upgrades, results=MASTERY_PATHS.filter(side=>Object.hasOwn(u,MASTERY[side].result));
  return results.length===0 || results.length===1&&
    u[MASTERY[results[0]].result]===1&&MASTERY_PATHS.every(side=>MASTERY[side].parts.every(id=>!Object.hasOwn(u,id)));
}
export const MASTERY_TRIAL=Object.freeze({blinkDistanceMultiplier:1.45,landingRadius:256,landingLattice:4,bodyRadius:16});
type Check=(p:Vec)=>boolean;
export const masteryLandingCheck=(solids:readonly Rock[]):Check=>p=>
  Number.isFinite(p.x)&&Number.isFinite(p.y)&&
  p.x>=MASTERY_TRIAL.bodyRadius&&p.y>=MASTERY_TRIAL.bodyRadius&&
  p.x<=LIMITS.world-MASTERY_TRIAL.bodyRadius&&p.y<=LIMITS.world-MASTERY_TRIAL.bodyRadius&&
  solids.every(o=>Math.hypot(o.x-p.x,o.y-p.y)>=o.r+MASTERY_TRIAL.bodyRadius+1e-5);

/** Closest checked 4-unit footing within the local rescue area; never guesses a landing. */
export function findMasteryGround(p:Vec,allowed:Check):Vec|undefined {
  if(allowed(p))return {x:p.x,y:p.y};
  const step=MASTERY_TRIAL.landingLattice,n=MASTERY_TRIAL.landingRadius/step;
  let best:Vec|undefined,d2=n*n+1;
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
    const score=i*i+j*j;
    if(score>=d2)continue;
    const q={x:p.x+i*step,y:p.y+j*step};
    if(allowed(q)){best=q;d2=score;}
  }
  return best;
}
