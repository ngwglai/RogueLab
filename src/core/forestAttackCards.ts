import { armForestStarfall } from "./forestImpactCards";
import { LIMITS } from "../data/content";
import type { ForestAction } from "./forestCombatGrowth";
import type { ForestBullet } from "./forestCombatState";
import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET, supportsForestDuet } from "./rulesets";
import type { Run } from "./types";

export const FOREST_ATTACK_CARD_RULES=Object.freeze({thirdEvery:3,barrageEvery:20,barrageDuration:2,duetChance:.25});
export interface ForestAttackCards {
  lastAction: number;
  tripleCount?: number;
  barrageCount?: number;
  duetActions?: number;
  barrageFrom?: number;
  barrageUntil?: number;
}
const owner=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const held=(s:Run,id:string)=>!!owner(s)&&s.player.upgrades[id]===1;
export const hasForestDuet=(s:Run)=>supportsForestDuet(s)&&held(s,"duet");
export const hasForestAttackCards=(s:Run)=>held(s,"triple_beat")||held(s,"barrage")||hasForestDuet(s);
export function initializeForestAttackCard(s:Run,id:string){
  const g=owner(s);
  if(!g||!held(s,id))return;
  if(id==="triple_beat")(g.attackCards??={lastAction:0}).tripleCount??=0;
  if(id==="barrage")(g.attackCards??={lastAction:0}).barrageCount??=0;
  if(id==="duet"&&hasForestDuet(s))(g.attackCards??={lastAction:0}).duetActions??=0;
}
/** A true fire/strike/beam/first-orbit-contact is issued once with a new chronological ID.
 * Snapshot the returned damage factor onto the actual launched body, never any eventual hit callback.
 */
export function settleForestOrdinaryAttack(s:Run,a:ForestAction):{factor:1|2;duetOrdinal?:number}{
  armForestStarfall(s,a);
  const g=owner(s)?.attackCards;
  if(!g||a.kind!=="attack"||!Number.isSafeInteger(a.attackId)||a.attackId<=g.lastAction||a.attackId>=s.nextId)return {factor:1};
  g.lastAction=a.attackId;
  let factor:1|2=1;
  if(held(s,"triple_beat")&&g.tripleCount!==undefined&&++g.tripleCount===FOREST_ATTACK_CARD_RULES.thirdEvery){
    g.tripleCount=0;factor=2;
  }
  if(held(s,"barrage")&&g.barrageCount!==undefined&&++g.barrageCount===FOREST_ATTACK_CARD_RULES.barrageEvery){
    g.barrageCount=0;
    // Preserve the beginning of an already-contiguous burst. A later weapon
    // processed in this frame must not lose the eligible pre-refresh interval.
    if(g.barrageUntil===undefined||g.barrageUntil<s.time)g.barrageFrom=s.time;
    g.barrageUntil=s.time+FOREST_ATTACK_CARD_RULES.barrageDuration;
  }
  if(hasForestDuet(s)&&g.duetActions!==undefined&&g.duetActions<LIMITS.number){
    const ordinal=++g.duetActions;
    if(forestDuetRoll(s.seed,ordinal))return {factor,duetOrdinal:ordinal};
  }
  return {factor};
}
/** Numeric compatibility for callers that only settle the original attack. Never call both on one action. */
export function confirmForestOrdinaryAttack(s:Run,a:ForestAction):1|2{
  return settleForestOrdinaryAttack(s,a).factor;
}
export function forestDuetRoll(seed:number,ordinal:number){
  let x=(seed^Math.imul(ordinal|0,0x9e3779b9)^
    Math.imul(Math.floor(ordinal/0x100000000),0x27d4eb2f)^0x53ad9d4d)>>>0;
  x=Math.imul(x^(x>>>16),0x85ebca6b)>>>0;
  x=Math.imul(x^(x>>>13),0xc2b2ae35)>>>0;
  return ((x^(x>>>16))>>>0)/0x100000000<FOREST_ATTACK_CARD_RULES.duetChance;
}
export function validForestDuetOrdinal(s:Run,n:unknown,attackId:number){
  const ledger=hasForestDuet(s)?owner(s)?.attackCards:undefined;
  return !!ledger&&Number.isSafeInteger(attackId)&&attackId>0&&attackId<=ledger.lastAction&&
    typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<attackId&&n<=(ledger.duetActions??0)&&forestDuetRoll(s.seed,n);
}
/** Ordinary timers get exactly the simulated overlap with the double-frequency window.
 * No interval banked before it starts / after expiry. The bounded past stamp is inert.
 */
export function forestBarrageExtraElapsed(s:Run,elapsed:number){
  const m=held(s,"barrage")?owner(s)?.attackCards:undefined;
  const starts=m?.barrageFrom,ends=m?.barrageUntil;
  if(starts===undefined||ends===undefined||elapsed<=0)return 0;
  return Math.max(0,Math.min(elapsed,Math.min(s.time,ends)-Math.max(s.time-elapsed,starts)));
}
export function validForestAttackCards(s:Run,g:ForestGrowthState){
  const a=g.attackCards,third=held(s,"triple_beat"),barrage=held(s,"barrage"),duet=hasForestDuet(s);
  if(!third&&!barrage&&!duet)return a===undefined;
  const count=(n:unknown,max:number)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<max;
  if(!a||typeof a!=="object"||Array.isArray(a)||!count(a.lastAction,s.nextId)||
    Object.keys(a).some(k=>!["lastAction","tripleCount","barrageCount","barrageFrom","barrageUntil","duetActions"].includes(k))||
    (third?!count(a.tripleCount,FOREST_ATTACK_CARD_RULES.thirdEvery):a.tripleCount!==undefined)||
    (barrage?!count(a.barrageCount,FOREST_ATTACK_CARD_RULES.barrageEvery):a.barrageCount!==undefined)||
    (duet?!count(a.duetActions,Math.min(LIMITS.number,a.lastAction)+1):a.duetActions!==undefined)||
    (duet&&!uniquePendingDuets(s,g)))return false;
  if(a.lastAction===0&&(a.tripleCount||a.barrageCount))return false;
  const starts=a.barrageFrom, ends=a.barrageUntil, duration=FOREST_ATTACK_CARD_RULES.barrageDuration;
  if(ends===undefined)return starts===undefined;
  return barrage&&a.lastAction>0&&typeof starts==="number"&&Number.isFinite(starts)&&starts>=0&&
    Number.isFinite(ends)&&starts<=Math.min(s.time,ends-duration)+1e-7&&
    ends>=duration&&ends<=s.time+duration;
}


/** Launch IDs and successful roll ordinals are one-to-one across independent flight/beam/orbit
 * ledgers. Every retained member of a formation may share that receipt; unrelated bodies may not. */
function uniquePendingDuets(s:Run,g:ForestGrowthState){
  const byRoll=new Map<number,string>(),byAction=new Map<number,number>();
  const add=(ordinal:number,id:number,family:string)=>{
    if(!validForestDuetOrdinal(s,ordinal,id))return false;
    const key=id+":"+family,previous=byRoll.get(ordinal),other=byAction.get(id);
    if((previous!==undefined&&previous!==key)||(other!==undefined&&other!==ordinal))return false;
    byRoll.set(ordinal,key);byAction.set(id,ordinal);
    return true;
  };
  for(const b of s.bullets as ForestBullet[]){
    const x=b.forestProjectile;
    if(x?.duet&&!add(x.duet.ordinal,x.attackId,"arrow"))return false;
    if(x?.duetFireball&&!add(x.duetFireball.ordinal,x.attackId,"fireball"))return false;
  }
  // Subschemas reject invalid collections/shapes. Only inspect arrays here so a
  // corrupt archive is never mistaken for a valid replay just by skipping validation.
  for(const e of Array.isArray(g.universalRuntime?.effects)?g.universalRuntime.effects:[]){
    const x=e?.duet;
    if(x&&!add(x.ordinal,e.attack.id,e.weapon))return false;
  }
  const x=g.universalRuntime?.clocks?.orbGuard?.cycleAction;
  return x?.duet===undefined||add(x.duet.ordinal,x.id,"orbit");
}
