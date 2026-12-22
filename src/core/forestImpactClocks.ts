import { ENEMIES, LIMITS } from "../data/content";
import { forestImpactAllowed } from "./forestImpactCards";
import type { ForestImpactState } from "./forestImpactCards";
import type { Enemy, EnemyId, Run, Bullet, Vec } from "./types";
import { distance } from "./math";
export const FOREST_IMPACT_CLOCKS={
  walkerRadius:88,walkerSlow:.8,walkerDuration:1,
  stopPeriod:30,stopDuration:3,bossSlow:.35,
} as const;
export const ownedImpactClock=(s:Run,id:"time_walker"|"time_stop")=>
  forestImpactAllowed(s)&&s.player.upgrades[id]===1;
function ordinary(e:Enemy){
 return !ENEMIES[e.kind].boss&&!e.elite&&!e.forestTarget&&!e.gardenProp&&!e.gardenFood&&!e.castleProp;
}
export function startForestImpactClock(s:Run,id:string){
 const g=s.journey?.growth;
 if(id==="time_stop"&&g&&ownedImpactClock(s,id))
   (g.impactCards??={}).stopFirst??=s.time+FOREST_IMPACT_CLOCKS.stopPeriod;
}
export function finishForestTimeWalker(s:Run,at:number){
 const g=s.journey?.growth;
 if(!g||!ownedImpactClock(s,"time_walker"))return false;
 const state=g.impactCards??={}, previous=new Map(state.walked??[]);
 for(const e of s.enemies)
  if(e.hp>0&&ordinary(e)&&distance(s.player,e)<=FOREST_IMPACT_CLOCKS.walkerRadius+e.r)
   previous.set(e.id,at+FOREST_IMPACT_CLOCKS.walkerDuration);
 if(previous.size)state.walked=[...previous].sort((a,b)=>a[0]-b[0]);
 if(!Object.keys(state).length)delete g.impactCards;
 return true;
}
export function pruneForestImpactClocks(s:Run){
 const g=s.journey?.growth,state=g?.impactCards;
 if(!g||!state?.walked)return;
 const live=new Set(s.enemies.filter(e=>e.hp>0).map(e=>e.id));
 state.walked=state.walked.filter(([id,end])=>end>s.time&&live.has(id));
 if(!state.walked.length)delete state.walked;
 if(!Object.keys(state).length)delete g.impactCards;
}
const {stopPeriod,stopDuration,walkerDuration}=FOREST_IMPACT_CLOCKS;
function stoppedMeasure(t:number,first:number){
 const x=Math.max(0,t-first),cycles=Math.floor(x/stopPeriod);
 return cycles*stopDuration+Math.min(stopDuration,x-cycles*stopPeriod);
}
function stopBetween(s:Run,from:number,to:number){
 const first=s.journey?.growth?.impactCards?.stopFirst;
 if(first===undefined||!ownedImpactClock(s,"time_stop")||!(to>from))return 0;
 return Math.max(0,Math.min(to-from,stoppedMeasure(to,first)-stoppedMeasure(from,first)));
}
export const forestStopOverlap=(s:Run,dt:number)=>stopBetween(s,s.time-dt,s.time);
export const forestStopStartsFrame=(s:Run,dt:number)=>forestStopOverlap(s,dt)>1e-8&&stopBetween(s,s.time-2*dt,s.time-dt)<=1e-8;
export function forestWalkerOverlap(s:Run,e:Enemy,dt:number){
 if(!ownedImpactClock(s,"time_walker"))return 0;
 const end=s.journey?.growth?.impactCards?.walked?.find(x=>x[0]===e.id)?.[1];
 return end===undefined?0:Math.max(0,Math.min(s.time,end)-Math.max(s.time-dt,end-walkerDuration));
}
export function forestImpactControls(s:Run,e:Enemy){
 return ordinary(e)&&(forestWalkerOverlap(s,e,1e-7)>0||forestStopOverlap(s,1e-7)>0);
}
export function forestEnemyImpactDt(s:Run,e:Enemy,dt:number,stop:number){
 if(ENEMIES[e.kind].boss)return dt;
 if(!ordinary(e))return dt;
 let walk=forestWalkerOverlap(s,e,dt);
 if(walk>0&&stop>0){
   const end=s.journey?.growth?.impactCards?.walked?.find(x=>x[0]===e.id)?.[1];
   if(end!==undefined)walk-=stopBetween(s,Math.max(s.time-dt,end-walkerDuration),Math.min(s.time,end));
 }
 // Both effects use only the portions of this frame actually covered by their windows.
 return Math.max(0,dt-stop-Math.max(0,walk)*FOREST_IMPACT_CLOCKS.walkerSlow);
}
export const forestBossWalkRatio=(dt:number,stop:number)=>dt>0?1-FOREST_IMPACT_CLOCKS.bossSlow*stop/dt:1;
export type TimedEnemyShot={id:number;kind:EnemyId};
export function forestTimedEnemyShot(s:Run,origin:Vec,motion:Bullet["motion"]):TimedEnemyShot|undefined{
 if(!forestImpactAllowed(s))return;
 const id=motion?.owner??(origin as Vec&{id?:number}).id;
 if(id===undefined)return;
 const e=s.enemies.find(e=>e.id===id&&e.hp>0);
 if(e&&ordinary(e))return {id:e.id,kind:e.kind};
}
export function validForestTimedEnemyShot(s:Run,b:Bullet){
 const x=b.forestTimeOwner;
 if(x===undefined)return true;
 if(!b.enemy||!forestImpactAllowed(s)||!x||Object.keys(x).length!==2||
   !Number.isSafeInteger(x.id)||x.id<1||x.id>=s.nextId||!Object.hasOwn(ENEMIES,x.kind)||ENEMIES[x.kind].boss||
   b.motion&&b.motion.owner!==x.id)return false;
 const source=s.enemies.find(e=>e.id===x.id);
 return !source||source.kind===x.kind&&ordinary(source);
}
export function validForestImpactClocks(s:Run,m:ForestImpactState|undefined){
 const first=m?.stopFirst,walked=m?.walked;
 if(ownedImpactClock(s,"time_stop")){
  if(first===undefined||!Number.isFinite(first)||first<stopPeriod||first>s.time+stopPeriod+1e-7)return false;
 }else if(first!==undefined)return false;
 if(walked===undefined)return true;
 if(!ownedImpactClock(s,"time_walker")||!Array.isArray(walked)||!walked.length||walked.length>LIMITS.enemies)return false;
 return walked.every((x,i)=>{
  if(!Array.isArray(x)||x.length!==2||!Number.isSafeInteger(x[0])||x[0]<1||x[0]>=s.nextId||
    (i>0&&walked[i-1][0]>=x[0])||!Number.isFinite(x[1])||x[1]<=0||x[1]>s.time+walkerDuration+1e-7)return false;
  const e=s.enemies.find(v=>v.id===x[0]&&v.hp>0);
  return !!e&&ordinary(e);
 });
}
