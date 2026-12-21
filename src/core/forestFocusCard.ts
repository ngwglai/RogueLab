import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import type { Enemy,Run } from "./types";

export const FOREST_FOCUS_RULES=Object.freeze({conditionPerContact:.04,limit:10,minimumLevel:5});
export interface ForestFocusStreak { target:number; contacts:number }
const owner=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const holds=(s:Run)=>!!owner(s)&&s.player.upgrades.focus_stars===1&&s.player.level>=FOREST_FOCUS_RULES.minimumLevel;

/** Preview reads only accepted earlier contacts; current damage cannot benefit retroactively. */
export function forestFocusBonus(s:Run,targetId:number){
  const streak=holds(s)?owner(s)?.focusStreak:undefined;
  return streak?.target===targetId?streak.contacts*FOREST_FOCUS_RULES.conditionPerContact:0;
}
/** Combat already excludes dead, zero-damage, periodic, card and prop events. */
export function confirmForestFocusContact(s:Run,target:Enemy){
  if(!holds(s)||!Number.isSafeInteger(target.id)||target.id<=0||target.id>=s.nextId)return;
  const g=owner(s)!,last=g.focusStreak;
  if(last?.target===target.id)last.contacts=Math.min(FOREST_FOCUS_RULES.limit,last.contacts+1);
  else g.focusStreak={target:target.id,contacts:1};
}
export function validForestFocus(s:Run,g:ForestGrowthState){
  const f=g.focusStreak;
  if(s.player.upgrades.focus_stars===1&&!holds(s))return false;
  return f===undefined||holds(s)&&!!f&&typeof f==="object"&&!Array.isArray(f)&&
    Object.keys(f).length===2&&Number.isSafeInteger(f.target)&&f.target>0&&f.target<s.nextId&&
    Number.isSafeInteger(f.contacts)&&f.contacts>0&&f.contacts<=FOREST_FOCUS_RULES.limit;
}
