import {completeChapterEdition} from "./chapterEdition";
import {masteryNaturalMode} from "./privateMasteryMode";
import { validForestImpactClocks } from "./forestImpactClocks";
import { isPrivateChapterRun } from "./chapterRules";
import type { ForestBullet } from "./forestCombatState";
import type { ForestAction, ForestHit } from "./forestCombatGrowth";
import type { ForestGrowthState } from "./forestGrowthState";
import type { Run } from "./types";

export const FOREST_IMPACT_TRIAL={
  criticalRatio:.3,pullCooldown:30,starfallChance:.15,repulseCooldown:5,
  starfallRadius:110,repulseRadius:130,repulseLoss:100,repulseDistance:55,
  // Designers have not finalized these geometry values. Trial only.
  rippleRadius:88,pullRadius:170,pullStop:35,pullDistance:75,
} as const;
export const FOREST_IMPACT_IDS=["critical_ripple","starlight_pull","starfall","repulsion","time_walker","time_stop"] as const;
type ForestImpactId=typeof FOREST_IMPACT_IDS[number];
export const isForestImpactCard=(id:string):id is ForestImpactId=>(FOREST_IMPACT_IDS as readonly string[]).includes(id);
// An accidentally inherited trial variable does not activate the default Pages edition.
export const forestImpactTrialEnabled=()=>completeChapterEdition()||import.meta.env?.VITE_CHAPTER_CARD_TRIAL==="private-impact-v1"&&
  (masteryNaturalMode()||import.meta.env?.DEV&&import.meta.env?.MODE==="test");
export const forestImpactAllowed=(s:Run)=>forestImpactTrialEnabled()&&s.chapterImpactTrial===1&&isPrivateChapterRun(s);
export type ForestImpactState={
  pullUntil?:number;
  starfalls?:number[];
  repulseLoss?:number;
  repulseUntil?:number;
  stopFirst?:number;
  walked?:[number,number][];
};
const cap=4096;
const own=(s:Run,id:string)=>forestImpactAllowed(s)&&s.player.upgrades[id]===1;
function liveOrdinaryActions(s:Run){
  const live=new Set<number>();
  for(const b of s.bullets){
    const original=(b as ForestBullet).forestProjectile;
    if(!b.enemy&&b.life>0&&original?.kind==="attack")live.add(original.attackId);
  }
  for(const x of s.journey?.growth?.universalRuntime?.effects??[])
    if(x.life>0&&!x.resolved&&x.attack.kind==="attack")live.add(x.attack.id);
  const orbit=s.journey?.growth?.universalRuntime?.clocks.orbGuard;
  if(orbit?.cycle)live.add(orbit.cycleAction?.id||orbit.cycle);
  return live;
}
export function forestStarfallRoll(seed:number,id:number){
  let h=(seed^Math.imul(id|0,0x9e3779b9)^Math.imul(Math.floor(id/0x100000000),0xc2b2ae35)^0xb8a741bd)>>>0;
  h=Math.imul(h^(h>>>16),0x85ebca6b);
  h=Math.imul(h^(h>>>13),0xc2b2ae35);
  return ((h^(h>>>16))>>>0)/0x100000000<FOREST_IMPACT_TRIAL.starfallChance;
}
export function armForestStarfall(s:Run,a:ForestAction){
  const g=s.journey?.growth;
  if(a.kind!=="attack"||!g||!own(s,"starfall")||!Number.isSafeInteger(a.attackId)||
     a.attackId<1||a.attackId!==s.nextId-1||!forestStarfallRoll(s.seed,a.attackId))return;
  const l=(g.impactCards??={}).starfalls??=[];
  if(l.length<cap&&(l.at(-1)??0)<a.attackId)l.push(a.attackId);
}
function clean(g:ForestGrowthState){
 if(g.impactCards?.starfalls?.length===0)delete g.impactCards.starfalls;
 if(g.impactCards&&Object.keys(g.impactCards).length===0)delete g.impactCards;
}
export function pruneForestImpact(s:Run){
 const g=s.journey?.growth,m=g?.impactCards;
 if(!g||!m?.starfalls)return;
 const live=liveOrdinaryActions(s);
 m.starfalls=m.starfalls.filter(x=>live.has(x));clean(g);
}
export function validForestImpactCards(s:Run,g:ForestGrowthState){
  const m=g.impactCards;
  if(!validForestImpactClocks(s,m))return false;
  if(m===undefined)return true;
  if(!forestImpactAllowed(s)||!m||typeof m!=="object"||Array.isArray(m)||
     !Object.keys(m).length||Object.keys(m).some(k=>!["pullUntil","starfalls","repulseLoss","repulseUntil","stopFirst","walked"].includes(k)))return false;
  const timer=(t:number,d:number)=>Number.isFinite(t)&&t>0&&t<=s.time+d+1e-7;
  if(m.pullUntil!==undefined&&(!own(s,"starlight_pull")||!timer(m.pullUntil,FOREST_IMPACT_TRIAL.pullCooldown)))return false;
  if(m.repulseUntil!==undefined&&(!own(s,"repulsion")||!timer(m.repulseUntil,FOREST_IMPACT_TRIAL.repulseCooldown)))return false;
  if(m.repulseLoss!==undefined&&(!own(s,"repulsion")||!Number.isFinite(m.repulseLoss)||
      m.repulseLoss<=0||m.repulseLoss>=FOREST_IMPACT_TRIAL.repulseLoss||(m.repulseUntil??0)>s.time))return false;
  if(m.starfalls!==undefined){
    if(!own(s,"starfall")||!Array.isArray(m.starfalls)||!m.starfalls.length||m.starfalls.length>cap)return false;
    const live=liveOrdinaryActions(s);
    if(!m.starfalls.every((x,i,a)=>Number.isSafeInteger(x)&&x>(a[i-1]??0)&&x<s.nextId&&forestStarfallRoll(s.seed,x)&&live.has(x)))return false;
  }
  return true;
}
export function forestRepulseAfterHpLoss(s:Run,loss:number){
  const g=s.journey?.growth;
  if(!g||!own(s,"repulsion")||!(loss>0)||s.player.hp<=0||(g.impactCards?.repulseUntil??0)>s.time)return false;
  const m=g.impactCards??={};
  const acc=(m.repulseLoss??0)+loss;
  if(acc<FOREST_IMPACT_TRIAL.repulseLoss){m.repulseLoss=acc;return false;}
  delete m.repulseLoss;m.repulseUntil=s.time+FOREST_IMPACT_TRIAL.repulseCooldown;return true;
}
export function forestImpactOnHit(s:Run,hit:ForestHit,power:()=>number){
  const result={criticalWave:0,starfall:0,pull:false};
  const g=s.journey?.growth;
  if(!g||!forestImpactAllowed(s)||!(hit.actualDamage>0)||(hit.kind!=="attack"&&hit.kind!=="skill"))return result;
  if(hit.critical&&s.player.upgrades.critical_ripple===1)
    result.criticalWave=FOREST_IMPACT_TRIAL.criticalRatio*hit.actualDamage;
  if(s.player.upgrades.starlight_pull===1&&(g.impactCards?.pullUntil??0)<=s.time){
    (g.impactCards??={}).pullUntil=s.time+FOREST_IMPACT_TRIAL.pullCooldown;
    result.pull=true;
  }
  if(hit.kind==="attack"&&hit.attackId!==undefined&&own(s,"starfall")){
    const list=g.impactCards?.starfalls, index=list?.indexOf(hit.attackId)??-1;
    if(list&&index>=0){
      list.splice(index,1);clean(g);result.starfall=power();
    }
  }
  return result;
}

/** Only the staged Cut clone calls this. Do not move or reset a live entity,
 * its owner/shot proof, RNG, impacts already credited, or other card fields. */
const endingFields={
  critical_ripple:[],starlight_pull:["pullUntil"],starfall:["starfalls"],
  repulsion:["repulseLoss","repulseUntil"],time_walker:["walked"],time_stop:["stopFirst"],
} as const satisfies Record<ForestImpactId,readonly (keyof ForestImpactState)[]>;
export function endForestImpactOwnership(s:Run,id:ForestImpactId){
  const g=s.journey?.growth;
  if(!g||!own(s,id)||!validForestImpactCards(s,g))return false;
  if(g.impactCards)for(const key of endingFields[id])delete g.impactCards[key];
  if(g.impactCards&&!Object.keys(g.impactCards).length)delete g.impactCards;
  return true;
}
