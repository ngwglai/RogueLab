import type {Combat} from "./combat";
import type {Enemy,EnemyId,Run,Vec} from "./types";
import { ENEMIES,LIMITS } from "../data/content";
import { closeEncounter,decodeEncounterSchedule,newEncounterSchedule,pendingEncounter,recordEncounter } from "./endlessEncounterSchedule";
import {castleBorrowedGarden,castleSeriesState,castleMultiRoute,cavernMultiRoute,gardenMultiRoute,cross25Binding,type HostedSweet} from "./cavern25Context";
import {admitLateCastleBoss} from "./castleLateWorld";
import {appendEncounterTerminal} from "./encounterReceiptWindow";
import {validateRecurringChapter} from "./cavernMultiRun";
import {chapterCrossHost,chapterCrossState,chapterRecurringState,recurringChapter,type ChapterCrossHost} from "./chapterRules";
import {pairTwins} from "./cavernTwins";
import {distance,segmentDistance} from "./math";
/** Called only by the genuine wave transition; reading an older save does not claim anything. */
export function beginCavern25(s:Run) {
 const host=chapterCrossHost(s);
 if(!host||s.wave?.number!==25||s.bossIndex!==4||chapterCrossState(s))return;
 const common={schedule:{...newEncounterSchedule(s.seed,host,"endless"),admitted:4},defeated:[]};
 const recurring=recurringChapter(s);
 if(recurring){
  if(s.stats.bosses!==4)return;
  if(recurring.host==="cavern")s.cavernMulti={...common,history:[]};
  else if(recurring.host==="garden")s.gardenMulti={...common,history:[]};
  else s.castleMulti={...common,history:[]};
 }else s[host==="cavern"?"cavern25":host==="garden"?"garden25":"castle25"]=common;
}
type Spawn=(c:Combat,kind:EnemyId,p:Vec)=>Enemy|undefined;
function pads(s:Run,members:readonly EnemyId[],host:ChapterCrossHost):Vec[]|undefined{
 const p=s.player,clear=(q:Vec,r:number)=>Math.min(q.x,q.y,LIMITS.world-q.x,LIMITS.world-q.y)>r+3&&
  s.rocks.every(o=>distance(o,q)>o.r+r+3);
 if(!clear(p,16))return;
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8,n={x:Math.cos(a),y:Math.sin(a)};
  if(s.rocks.some(o=>segmentDistance(o,p,{x:p.x+n.x*490,y:p.y+n.y*490})<=o.r+22))continue;
  const mid={x:p.x+n.x*490,y:p.y+n.y*490},origin={x:p.x,y:p.y};
  if(![90,148,215,294].some(t=>clear({x:origin.x+n.y*t,y:origin.y-n.x*t},18)&&
   s.rocks.every(o=>segmentDistance(o,origin,{x:origin.x+n.y*t,y:origin.y-n.x*t})>o.r+20)))continue;
  const spots=members.map((_,j)=>({x:mid.x+n.y*112*j,y:mid.y-n.x*112*j}));
  if(host!=="cavern"&&members.some(k=>k==="crystalQueen"||k==="narlie"||k==="noya")){
   const room=Array.from({length:12},(_,i)=>{
    const angle=i*Math.PI/6;
    return {x:mid.x+Math.cos(angle)*153,y:mid.y+Math.sin(angle)*153};
   });
   // Same E4 contiguous walk-out; the cast still checks its actual whole trajectory.
   if(!room.some((q,j)=>[0,1,2,3].every(k=>clear(room[(j+k)%room.length],24))&&
    s.rocks.every(o=>segmentDistance(o,mid,q)>o.r+23)))continue;
  }
  if(spots.every((q,j)=>clear(q,ENEMIES[members[j]].r)&&
    s.rocks.every(o=>segmentDistance(o,p,q)>o.r+20)&&
    s.enemies.every(o=>o.hp<=0||distance(o,q)>o.r+ENEMIES[members[j]].r+16)))return spots;
 }
}
/** Preflight and commit both members together; do not touch combat RNG on refused placement. */
export function admitCavern25(c:Combat,spawn:Spawn){
 const s=c.s,binding=cross25Binding(s),b=binding?.state;
 const wave=s.wave?.number??0,ordinal=wave/5, recurring=cavernMultiRoute(s)||gardenMultiRoute(s)||castleMultiRoute(s);
 if(!b||!binding||!Number.isInteger(ordinal)||ordinal<5||(!recurring&&wave!==25)||
   b.schedule.active||b.schedule.admitted!==ordinal-1||
   s.enemies.some(e=>e.hp>0&&ENEMIES[e.kind].boss))return;
 const p=pendingEncounter(b.schedule,wave);
 if(!p)return;
 if(s.enemies.length+p.encounter.members.length>LIMITS.enemies){b.waiting="capacity";return;}
 const places=pads(s,p.encounter.members,binding.host);
 if(!places){b.waiting="placement";return;}
 const count=s.enemies.length,seed=s.rng,next=s.nextId, members:Enemy[]=[];
 const rollback=()=>{s.enemies.length=count;s.rng=seed;s.nextId=next;b.waiting="placement";};
 for(const [i,k] of p.encounter.members.entries()){
  const e=spawn(c,k,places[i]);
  if(!e||s.enemies[count+i]!==e||distance(e,places[i])>.01){rollback();return;}
  members.push(e);
 }
 const receipt=recordEncounter(b.schedule,wave,{ordinal,encounter:p.encounter.id,actors:members.map(e=>({id:e.id,kind:e.kind}))});
 if(!receipt){rollback();return;}
 if(members.length===2)pairTwins(members[0],members[1]);
 for(const e of members)e.bossOrdinal=ordinal;
 s.bossIndex=ordinal;b.schedule=receipt;delete b.waiting;
 if(binding.host==="castle"){
  for(const e of members)admitLateCastleBoss(s,e);
  const e=members[0];
  if(e.kind==="pudding"){
   const sweets:HostedSweet[]=[], colors=["pink","green","gold","blue"] as const;
   for(let i=0;i<12&&sweets.length<4;i++){
    const a=Math.atan2(s.player.y-e.y,s.player.x-e.x)+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8;
    const q={x:e.x+Math.cos(a)*(e.r+26),y:e.y+Math.sin(a)*(e.r+26)};
    if(Math.min(q.x,q.y,LIMITS.world-q.x,LIMITS.world-q.y)<14||
      s.rocks.some(r=>segmentDistance(r,e,q)<r.r+15)||sweets.some(o=>distance(o.p,q)<30))continue;
    sweets.push({id:sweets.length+1,p:q,sweet:colors[sweets.length]});
   }
   castleSeriesState(s)!.sweets=sweets;
  }
 }
 s.event="首领降临 · "+p.encounter.members.map(k=>k==="witch"?"黑猫蒂娜":ENEMIES[k].name).join(" + ");s.eventUntil=s.time+8;
 c.sound("bossWave");
}
/** Called only for authoritative hp<=0 while the original World actor is still present. */
export function observeCavern25Defeat(s:Run,e:Enemy,retireChildren:Set<number>){
 const b=cross25Binding(s)?.state,r=b?.schedule.active;
 if(!b||!r||e.hp>0||e.bossOrdinal!==r.ordinal||!r.actors.some(a=>a.id===e.id&&a.kind===e.kind)||b.defeated.includes(e.id))return;
 // Remove precisely owned transients, never rewarding despawn as a kill.
 for(const a of s.enemies)if(a.hp>0&&(a.forestTarget?.owner===e.id||a.behavior?.summonOwner===e.id||
      a.gardenFood?.owner===e.id||a.gardenProp?.owner===e.id||
      (castleSeriesState(s)&&a.castleProp?.owner===e.id)))retireChildren.add(a.id);
 if(e.kind==="pudding"&&castleBorrowedGarden(s,e.id))delete castleSeriesState(s)!.sweets;
 s.bullets=s.bullets.filter(x=>x.motion?.owner!==e.id);
 s.zones=s.zones.filter(x=>x.shape?.owner!==e.id&&x.forestOwner!==e.id&&x.cavern25Owner!==e.id&&x.garden25Owner!==e.id);
 s.rocks=s.rocks.filter(x=>x.cavernObstacle?.owner!==e.id);
 b.defeated.push(e.id);
 const next=closeEncounter(b.schedule,r.ordinal,b.defeated);
 if(next){
  if(cavernMultiRoute(s)||gardenMultiRoute(s)||castleMultiRoute(s)){
   const series=chapterRecurringState(s)!;
   // Four original groups are already paid before this series. The compacted
   // history counts only subsequent groups; global stats are counted by World.
   const marker=appendEncounterTerminal(series.history,{receipt:r,bosses:s.stats.bosses+1-4});
   if(marker)series.compacted=marker;
  }else b.cleared={receipt:r,bosses:s.stats.bosses+1};
  b.schedule=next;b.defeated=[];
 }
}
export function validateCavern25(s:Run){
 if(chapterRecurringState(s)!==undefined)return validateRecurringChapter(s);
 if(chapterCrossState(s)===undefined)
   return s.zones.every(x=>x.cavern25Owner===undefined&&x.garden25Owner===undefined);
 const binding=cross25Binding(s),z=binding?.state;
 if(!z||!binding||s.wave?.number!==25||Object.keys(z).some(k=>!["schedule","defeated","waiting","cleared",...(binding.host==="castle"?["sweets"]:[])].includes(k))||
   !Array.isArray(z.defeated)||z.defeated.length>1||
   new Set(z.defeated).size!==z.defeated.length||(z.waiting!==undefined&&!["placement","capacity"].includes(z.waiting)))return false;
 const q=decodeEncounterSchedule(z.schedule,s.wave.number);
 if(!q||q.seed!==s.seed||q.chapter!==binding.host||q.mode!=="endless"||q.admitted!==s.bossIndex||q.admitted<4)return false;
 const sweets=s.castle25?.sweets;
 if(sweets!==undefined){
  if(q.active?.encounter!=="pudding"||!Array.isArray(sweets)||sweets.length>4||sweets.some(x=>!x)||
     new Set(sweets.map(x=>x.id)).size!==sweets.length||!sweets.every(x=>
     Object.keys(x).sort().join(",")==="id,p,sweet"&&Number.isSafeInteger(x.id)&&x.id>=1&&x.id<=4&&
     ["pink","green","gold","blue"][x.id-1]===x.sweet&&Number.isFinite(x.p?.x)&&Number.isFinite(x.p?.y)&&
     Math.min(x.p.x,x.p.y,LIMITS.world-x.p.x,LIMITS.world-x.p.y)>0&&
     s.rocks.every(o=>distance(o,x.p)>o.r+14)))return false;
 }
 if(binding.host==="castle"&&s.enemies.some(e=>ENEMIES[e.kind].boss&&e.bossOrdinal!==5))return false;
 const stamped=s.enemies.filter(e=>e.bossOrdinal===5);
 if(!s.zones.every(x=>x.cavern25Owner===undefined||
   (x.kind==="cavern-frost"&&x.enemy&&x.source==="crystalQueen"&&x.anchor!==undefined&&
    q.active?.actors.some(a=>a.id===x.cavern25Owner&&a.kind==="crystalQueen")&&!z.defeated.includes(x.cavern25Owner))))return false;
 if(!s.zones.every(x=>x.garden25Owner===undefined||
   (binding.host!=="cavern"&&x.enemy&&x.source==="aili"&&x.kind.startsWith("gardenPuppet")&&
    q.active?.actors.some(a=>a.id===x.garden25Owner&&a.kind==="aili")&&!z.defeated.includes(x.garden25Owner))))return false;
 if(!q.active){
  if(z.defeated.length!==0||stamped.length!==0)return false;
  if(q.admitted===4)return z.cleared===undefined&&(s.wave.number===25||z.waiting===undefined);
  const done=z.cleared;
  return !!done&&Object.keys(done).length===2&&done.bosses===s.stats.bosses&&done.bosses>=1&&z.waiting===undefined&&
    !!decodeEncounterSchedule({...q,active:done.receipt},25)&&done.receipt.actors.every(a=>a.id<s.nextId&&
     !s.enemies.some(e=>e.id===a.id||e.forestTarget?.owner===a.id||e.behavior?.summonOwner===a.id||
       e.gardenFood?.owner===a.id||e.gardenProp?.owner===a.id||
       (binding.host==="castle"&&e.castleProp?.owner===a.id))&&
     !s.bullets.some(x=>x.motion?.owner===a.id)&&!s.zones.some(x=>x.shape?.owner===a.id||x.forestOwner===a.id||x.cavern25Owner===a.id||x.garden25Owner===a.id)&&
     !s.rocks.some(x=>x.cavernObstacle?.owner===a.id));
 }
 if(z.cleared!==undefined||q.active.actors.some(a=>a.id>=s.nextId))return false;
 if(s.wave.number!==25||z.waiting!==undefined||q.active.ordinal!==5||z.defeated.some(id=>!q.active!.actors.some(a=>a.id===id)))return false;
 // A vanished member without a prior actual World death is not a defeated member.
 for(const a of q.active.actors){
  const e=stamped.find(x=>x.id===a.id&&x.kind===a.kind&&x.hp>0);
  if(z.defeated.includes(a.id)?!!e:!e)return false;
  if(e&&q.active.actors.length===2){
   const i=q.active.actors.findIndex(x=>x.id===a.id);
   if(e.cavernTwin?.partner!==q.active.actors[1-i].id||e.cavernTwin.leader!==(i===0))return false;
  }
 }
 return stamped.length===q.active.actors.length-z.defeated.length;
}
