import type { ForestAction } from "./forestCombatGrowth";
import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import type { Run } from "./types";

export const FOREST_ATTACK_CARD_RULES=Object.freeze({thirdEvery:3,barrageEvery:20,barrageDuration:2});
export interface ForestAttackCards {
  lastAction: number;
  tripleCount?: number;
  barrageCount?: number;
  barrageFrom?: number;
  barrageUntil?: number;
}
const owner=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const held=(s:Run,id:string)=>!!owner(s)&&s.player.upgrades[id]===1;
export const hasForestAttackCards=(s:Run)=>held(s,"triple_beat")||held(s,"barrage");
export function initializeForestAttackCard(s:Run,id:string){
  const g=owner(s);
  if(!g||!held(s,id))return;
  if(id==="triple_beat")(g.attackCards??={lastAction:0}).tripleCount??=0;
  if(id==="barrage")(g.attackCards??={lastAction:0}).barrageCount??=0;
}
/** A true fire/strike/beam/first-orbit-contact is issued once with a new chronological ID.
 * Snapshot the returned damage factor onto the actual launched body, never any eventual hit callback.
 */
export function confirmForestOrdinaryAttack(s:Run,a:ForestAction):1|2{
  const g=owner(s)?.attackCards;
  if(!g||a.kind!=="attack"||!Number.isSafeInteger(a.attackId)||a.attackId<=g.lastAction||a.attackId>=s.nextId)return 1;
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
  return factor;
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
  const a=g.attackCards,third=held(s,"triple_beat"),barrage=held(s,"barrage");
  if(!third&&!barrage)return a===undefined;
  const count=(n:unknown,max:number)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<max;
  if(!a||typeof a!=="object"||Array.isArray(a)||!count(a.lastAction,s.nextId)||
    Object.keys(a).some(k=>!["lastAction","tripleCount","barrageCount","barrageFrom","barrageUntil"].includes(k))||
    (third?!count(a.tripleCount,FOREST_ATTACK_CARD_RULES.thirdEvery):a.tripleCount!==undefined)||
    (barrage?!count(a.barrageCount,FOREST_ATTACK_CARD_RULES.barrageEvery):a.barrageCount!==undefined))return false;
  if(a.lastAction===0&&(a.tripleCount||a.barrageCount))return false;
  const starts=a.barrageFrom, ends=a.barrageUntil, duration=FOREST_ATTACK_CARD_RULES.barrageDuration;
  if(ends===undefined)return starts===undefined;
  return barrage&&a.lastAction>0&&typeof starts==="number"&&Number.isFinite(starts)&&starts>=0&&
    Number.isFinite(ends)&&starts<=Math.min(s.time,ends-duration)+1e-7&&
    ends>=duration&&ends<=s.time+duration;
}
