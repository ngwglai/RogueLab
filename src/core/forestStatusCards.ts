import type { BuffKind } from "./environmentTypes";
import { isTemporaryDebuff } from "./forestCombatState";
import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import type { Run } from "./types";

export const FOREST_STATUS_RULES=Object.freeze({resistanceDuration:.70,talismanPeriod:30});
const owner=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const owns=(s:Run,id:string)=>!!owner(s)&&s.player.upgrades[id]===1;

/** Input comes only from an accepted hostile hit; ambient and collectible statuses are distinct. */
export function forestStatusDuration(s:Run,kind:BuffKind,duration:number){
  return owns(s,"debuff_resistance")&&isTemporaryDebuff(kind)
    ? duration*FOREST_STATUS_RULES.resistanceDuration:duration;
}
export function initializeForestStatusCard(s:Run,id:string){
  if(id==="talisman"&&owns(s,id))owner(s)!.talismanNextAt??=s.time+FOREST_STATUS_RULES.talismanPeriod;
}
/** One automatic cleanse on the game clock, never a frame counter or a draw/reload side effect. */
export function tickForestTalisman(s:Run){
  const g=owner(s),next=g?.talismanNextAt,period=FOREST_STATUS_RULES.talismanPeriod;
  if(!g||next===undefined||!owns(s,"talisman")||s.time<next)return false;
  g.talismanNextAt=next+(Math.floor((s.time-next)/period)+1)*period;
  const env=s.environment;
  if(!env?.buffs.some(b=>isTemporaryDebuff(b.kind)))return false;
  env.buffs=env.buffs.filter(b=>!isTemporaryDebuff(b.kind));
  return true;
}
export function validForestStatusCards(s:Run,g:ForestGrowthState){
  const next=g.talismanNextAt;
  return owns(s,"talisman")
    ? typeof next==="number"&&Number.isFinite(next)&&next>s.time&&next<=s.time+FOREST_STATUS_RULES.talismanPeriod+1e-7
    : next===undefined;
}
