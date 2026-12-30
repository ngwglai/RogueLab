import {blank,payout,rating} from "../core/campaign";
import {chapterRecordId,createChapterRun,freshChapterProgress} from "../core/chapterProgress";
import type {Run} from "../core/types";
import {decodeChapterRun} from "./expeditionStorage";

export const FOREST_CONTINUATION_DB="roguelab-private-forest-continuation-v1";
type Stage="standard"|"endless";
type Receipt={stage:Stage;claimId:string;kills:number;bosses:number;dust:number;stars:0|3};
export type ForestContinuationSlot={version:1;revision:number;dust:number;current?:Run;backup?:Run;standard?:Receipt;endless?:Receipt};
type Command={kind:"start";seed:number;id:string}|{kind:"save"|"settle";run:Run}|{kind:"continue"};
export const emptyForestContinuation=():ForestContinuationSlot=>({version:1,revision:0,dust:0});
const permit=(valid:unknown,message="森林接续档不合法或不属于本局。")=>{
 if(!valid)throw new Error(message);
};
const int=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const same=(a:Run,b:Run)=>a.recordId===b.recordId&&a.seed===b.seed&&a.character===b.character;
function runOf(value:unknown):Run{
 const r=decodeChapterRun(value);
 permit(r.character==="ranger"&&r.environment?.mapId==="forest"&&r.chapterFence===undefined&&
   r.chapterRoundMode===undefined&&r.chapterCardPool===undefined&&r.recorded===undefined&&
   int(r.stats.kills)&&int(r.stats.bosses)&&r.stats.kills>=r.stats.bosses);
 return r;
}
function qualified(r:Run){
 const w=r.wave,j=r.journey;
 return r.mode==="standard"&&r.phase==="victory"&&r.victoryClaimed===true&&rating(r)===3&&
   r.stats.bosses===4&&j?.bossMask===15&&j.paidKills===0&&j.paidBosses===0&&
   w?.number===20&&w.boss&&r.time>=16*36+4*55-1e-6&&r.time>=w.startedAt+w.duration-1e-6&&
   !r.enemies.some(e=>e.bossOrdinal!==undefined&&e.hp>0);
}
function matchReceipt(r:Run,x:Receipt|undefined,stage:Stage,basisKills:number,basisBosses:number){
 if(!x||Object.keys(x).sort().join(",")!=="bosses,claimId,dust,kills,stage,stars"||
   x.stage!==stage||x.claimId!==r.recordId+":"+stage||!int(x.kills)||!int(x.bosses)||
   x.kills<basisKills||x.bosses<basisBosses||x.kills<x.bosses||x.bosses>r.stats.bosses||x.kills>r.stats.kills)return false;
 const expected=Math.floor((x.kills-basisKills)/16+(x.bosses-basisBosses)*12)+(stage==="standard"?315:0);
 return x.dust===expected&&x.stars===(stage==="standard"?3:0);
}
export function decodeForestContinuation(value:unknown):ForestContinuationSlot{
 permit(!!value&&typeof value==="object"&&!Array.isArray(value));
 const s=structuredClone(value) as ForestContinuationSlot;
 permit(Object.keys(s).every(k=>["version","revision","dust","current","backup","standard","endless"].includes(k))&&
   s.version===1&&int(s.revision)&&int(s.dust));
 if(!s.current){
  permit(Object.keys(s).length===3&&s.revision===0&&s.dust===0);return s;
 }
 const r=s.current=runOf(s.current),j=r.journey!;
 permit(s.revision>0&&!!j);
 if(s.standard)permit(matchReceipt(r,s.standard,"standard",0,0));
 if(r.mode==="standard"){
  permit(!s.endless&&j.paidKills===0&&j.paidBosses===0&&
   (r.phase==="victory"?qualified(r)&&!!s.standard&&s.standard.kills===r.stats.kills&&s.standard.bosses===r.stats.bosses:
    !s.standard&&r.phase!=="dead"));
 }else{
  permit(!!s.standard&&s.standard.bosses===4&&r.victoryClaimed===true&&j.paidKills===s.standard.kills&&
    j.paidBosses===s.standard.bosses&&r.phase!=="victory"&&r.wave!.number>=20);
  if(r.phase==="dead")permit(s.endless&&r.player.hp===0&&(r.revival?.deaths??0)>0&&
    matchReceipt(r,s.endless,"endless",j.paidKills,j.paidBosses)&&
    s.endless.kills===r.stats.kills&&s.endless.bosses===r.stats.bosses);
  else permit(!s.endless);
 }
 permit(s.dust===(s.standard?.dust??0)+(s.endless?.dust??0));
 if(s.backup){
  s.backup=runOf(s.backup);
  permit(same(r,s.backup)&&s.backup.time<=r.time&&s.backup.stats.kills<=r.stats.kills&&
    s.backup.stats.bosses<=r.stats.bosses&&(r.mode==="endless"||s.backup.mode==="standard"));
 }else permit(!s.standard&&!s.endless);
 return s;
}
export function nextForestContinuation(input:ForestContinuationSlot,revision:number,operation:Command):ForestContinuationSlot{
 const prior=decodeForestContinuation(input);
 const current=prior.current;
 // Duplicated settlement is a read/no-op, never a repeated payout or a stale overwrite.
 if(operation.kind==="settle"&&current){
  const claim=operation.run.mode==="standard"?prior.standard:prior.endless;
  if(claim&&current.mode===operation.run.mode&&same(current,operation.run)&&
   JSON.stringify(runOf(operation.run))===JSON.stringify(current))return prior;
 }
 permit(prior.revision===revision,"森林接续档已修改，请重新读取。");
 const next={...prior,revision:revision+1};
 if(operation.kind==="start"){
  permit(!current&&chapterRecordId(operation.id),"此私有试验只能从全新有限局开始。");
  next.current=createChapterRun(freshChapterProgress(),"forest","ranger","standard",operation.seed,operation.id);
  return decodeForestContinuation(next);
 }
 permit(current);
 const old=current!;
 next.backup=old;
 if(operation.kind==="continue"){
  permit(prior.standard&&qualified(old)&&!prior.endless,"只能接续本档已经实际结算的有限三星对局。");
  const r=structuredClone(old);
  r.mode="endless";r.phase="playing";r.player.hp=r.player.maxHp;
  r.journey!.paidKills=prior.standard!.kills;r.journey!.paidBosses=prior.standard!.bosses;
  next.current=r;
 }else{
  const r=runOf(operation.run);
  permit(same(old,r)&&old.mode===r.mode&&r.time>=old.time&&r.nextId>=old.nextId&&
   r.stats.kills>=old.stats.kills&&r.stats.bosses>=old.stats.bosses&&old.phase!=="dead"&&old.phase!=="victory"&&
   r.journey!.paidKills===old.journey!.paidKills&&r.journey!.paidBosses===old.journey!.paidBosses);
  const terminal=r.phase==="victory"||r.phase==="dead";
  permit((operation.kind==="settle")===terminal);
  if(terminal){
   if(r.mode==="standard")permit(qualified(r)&&!prior.standard,"只有实际完成第20波、四首领且无死亡才能获三星接续。");
   else permit(prior.standard&&!prior.endless&&r.phase==="dead"&&r.player.hp===0&&(r.revival?.deaths??0)>0);
   const stars=r.mode==="standard"?3:0,dust=payout(r,blank());
   const receipt={stage:r.mode,claimId:r.recordId+":"+r.mode,kills:r.stats.kills,bosses:r.stats.bosses,dust,stars} as Receipt;
   next[r.mode]=receipt;next.dust+=dust;
  }
  next.current=r;
 }
 return decodeForestContinuation(next);
}

let opening:Promise<IDBDatabase>|undefined;
function database(){
 return opening??=new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open(FOREST_CONTINUATION_DB,1);
  r.onupgradeneeded=()=>r.result.createObjectStore("continuation");
  r.onerror=()=>{opening=undefined;reject(Error("森林试验档不可用。"));};
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=undefined;};resolve(db);};
 });
}
export async function readForestContinuation(){
 const db=await database();
 return new Promise<ForestContinuationSlot>((resolve,reject)=>{
  const tx=db.transaction("continuation","readonly"),r=tx.objectStore("continuation").get("trial");let slot:ForestContinuationSlot;
  r.onsuccess=()=>{try{slot=r.result===undefined?emptyForestContinuation():decodeForestContinuation(r.result);}catch(e){reject(e);}};
  tx.oncomplete=()=>resolve(slot);
  tx.onabort=tx.onerror=()=>reject(Error("森林试验档读取失败。"));
 });
}
export async function updateForestContinuation(revision:number,operation:Command){
 // Snapshot input before any asynchronous boundary. Only the stored current row authorizes continue.
 const command=structuredClone(operation);
 const db=await database();
 return new Promise<ForestContinuationSlot>((resolve,reject)=>{
  const tx=db.transaction("continuation","readwrite"),store=tx.objectStore("continuation"),r=store.get("trial");
  let slot:ForestContinuationSlot,failure:unknown;
  r.onsuccess=()=>{
   try{
    const old=r.result===undefined?emptyForestContinuation():decodeForestContinuation(r.result);
    slot=nextForestContinuation(old,revision,command);
    if(slot.revision!==old.revision)store.put(slot,"trial");
   }catch(e){failure=e;tx.abort();}
  };
  tx.oncomplete=()=>resolve(slot);
  tx.onabort=tx.onerror=()=>reject(failure??Error("森林试验档未写入。"));
 });
}
