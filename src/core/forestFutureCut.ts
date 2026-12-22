import type {Run} from "./types";
import {forestGrowth} from "./forestGrowthState";
import {validForestStatusCards} from "./forestStatusCards";

// Every member was traced to a read-at-event or derived consumer. These are not
// grants, inverse payouts, or generic approval for all cards of a category.
export const FUTURE_CUT_GROUPS={
  "derived-value":["golden_rule","grit","unhurt","boss_dominion","collector","steady_fight",
    "lone_army","light_kit","hard_shield","emergency_exit","dual_arms","fully_armed"],
  "new-hit":["boss_damage","bully","elite_hunter","last_stars","final_verdict",
    "low_hp_fury","close_combat","controlled_prey","immortal"],
  "new-reward":["economy_wave","loot_bonus","midas","silver_lining","fate_favor","lucky_forge","lucky_merchant"],
  "new-heal":["life_harvest","after_battle_rest","after_e","strong_body"],
  "new-status":["debuff_resistance"],
  "next-movement":["distant_pickup"],
  "cancel-future-clock":["talisman"],
} as const;
export type FutureCutKind=keyof typeof FUTURE_CUT_GROUPS;
const lookup=new Map<string,FutureCutKind>();
for(const [kind,ids] of Object.entries(FUTURE_CUT_GROUPS))for(const id of ids)lookup.set(id,kind as FutureCutKind);
export const futureCutIds=Object.freeze([...lookup.keys()]);
export const futureCutKind=(id:string)=>lookup.get(id);
export const futureCutCanStart=(s:Run,id:string)=>futureCutKind(id)!=="next-movement"||s.player.dash<=0;

/** Called only on the staged save clone. Already settled rewards, statuses and
 *  spawned objects are not owned by this operation. */
export function endFutureCutOwnership(s:Run,id:string){
  if(!futureCutCanStart(s,id))return false;
  if(futureCutKind(id)==="cancel-future-clock"){
    const g=forestGrowth(s);
    if(!g||!validForestStatusCards(s,g))return false;
    delete g.talismanNextAt;
  }
  return true;
}
