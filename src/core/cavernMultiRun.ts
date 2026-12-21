import type { Run } from "./types";
import { ENEMIES } from "../data/content";
import { decodeEncounterSchedule } from "./endlessEncounterSchedule";
import { cavernMultiRoute, gardenMultiRoute, castleMultiRoute } from "./cavern25Context";
import { encounterReceiptWatermark } from "./encounterReceiptWindow";

/** Read-only validation of one actual recurring series, never a new encounter claim. */
export function validateRecurringChapter(s:Run){
 const host=cavernMultiRoute(s)?"cavern":gardenMultiRoute(s)?"garden":castleMultiRoute(s)?"castle":undefined;
 const z=host==="cavern"?s.cavernMulti:host==="garden"?s.gardenMulti:s.castleMulti,wave=s.wave?.number??0,ordinal=Math.floor(wave/5);
 if(!host||!z||Object.keys(z).some(k=>!["schedule","defeated","waiting","history","compacted",...(host==="castle"?["sweets"]:[])].includes(k))||
    !Array.isArray(z.history)||!Array.isArray(z.defeated)||z.defeated.length>1||
    (z.waiting!==undefined&&(wave%5!==0||!["placement","capacity"].includes(z.waiting))))return false;
 const q=decodeEncounterSchedule(z.schedule,wave);
 if(!q||q.seed!==s.seed||q.chapter!==host||q.mode!=="endless"||q.admitted!==s.bossIndex||q.admitted<4||
    (q.admitted!==ordinal&&(wave%5!==0||q.admitted!==ordinal-1)))return false;
 const occupied=new Set(s.enemies.map(e=>e.id));
 const watermark=encounterReceiptWatermark({history:z.history,compacted:z.compacted},q,4,s.nextId,occupied);
 if(!watermark||s.stats.bosses!==watermark.complete)return false;
 const active=q.active?.actors.filter(a=>!z.defeated.includes(a.id))??[];
 const ids=new Set(active.map(a=>a.id));
 const ownedQueen=(id:number)=>active.some(a=>a.id===id&&a.kind==="crystalQueen");
 const ownedAili=(id:number)=>host!=="cavern"&&active.some(a=>a.id===id&&a.kind==="aili");
 if(s.rocks.some(x=>x.cavernObstacle&&!ids.has(x.cavernObstacle.owner)))return false;
 if(host!=="cavern"&&s.enemies.some(e=>[e.gardenProp?.owner,e.gardenFood?.owner,e.forestTarget?.owner,e.castleProp?.owner]
    .some(id=>id!==undefined&&!ids.has(id))))return false;
 if(s.zones.some(x=>(x.garden25Owner!==undefined&&(!ownedAili(x.garden25Owner)||!x.enemy||
      x.source!=="aili"||!x.kind.startsWith("gardenPuppet")))||
    (x.cavern25Owner!==undefined&&(!ownedQueen(x.cavern25Owner)||x.kind!=="cavern-frost"||
      !x.enemy||x.source!=="crystalQueen"||x.anchor===undefined))))return false;
 const oldIds=new Set(z.history.flatMap(x=>x.receipt.actors.map(a=>a.id)));
 if(z.compacted)oldIds.add(z.compacted.highActorId);
 if(s.bullets.some(b=>b.motion&&oldIds.has(b.motion.owner))||
    s.zones.some(x=>[x.shape?.owner,x.forestOwner,x.cavern25Owner,x.garden25Owner].some(id=>id!==undefined&&oldIds.has(id)))||
    s.enemies.some(e=>[e.behavior?.summonOwner,e.forestTarget?.owner,e.gardenProp?.owner,e.gardenFood?.owner].some(id=>id!==undefined&&oldIds.has(id))))return false;
 if(s.castleTrap&&!ids.has(s.castleTrap.owner))return false;
 const sweets=s.castleMulti?.sweets;
 if(sweets!==undefined&&(q.active?.encounter!=="pudding"||!Array.isArray(sweets)||sweets.length>4||
    sweets.some(x=>!x)||new Set(sweets.map(x=>x.id)).size!==sweets.length||
    sweets.some(x=>Object.keys(x).sort().join(",")!=="id,p,sweet"||!Number.isInteger(x.id)||x.id<1||x.id>4||
      ["pink","green","gold","blue"][x.id-1]!==x.sweet||
      !Number.isFinite(x.p?.x)||!Number.isFinite(x.p?.y)||Math.min(x.p.x,x.p.y,3600-x.p.x,3600-x.p.y)<=0||
      s.rocks.some(r=>Math.hypot(r.x-x.p.x,r.y-x.p.y)<=r.r+14))))return false;
 const living=s.enemies.filter(e=>e.bossOrdinal!==undefined||ENEMIES[e.kind].boss);
 if(!q.active)return living.length===0&&z.defeated.length===0&&(z.waiting===undefined||q.admitted===ordinal-1);
 if(wave!==q.active.ordinal*5||z.waiting!==undefined||z.defeated.some(id=>!q.active!.actors.some(a=>a.id===id)))return false;
 let high=watermark.last;
 for(const [i,a] of q.active.actors.entries()){
  if(a.id>=s.nextId||a.id<=high)return false;
  high=a.id;
  const e=living.find(x=>x.id===a.id&&x.kind===a.kind&&x.hp>0&&x.bossOrdinal===q.active!.ordinal);
  if(z.defeated.includes(a.id)?!!e:!e)return false;
  if(e&&q.active.actors.length===2&&(e.cavernTwin?.partner!==q.active.actors[1-i].id||e.cavernTwin.leader!==(i===0)))return false;
 }
 return living.length===active.length;
}
