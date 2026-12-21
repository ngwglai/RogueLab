import { chapterBest, chapterRecordId, chapterResult } from "../core/chapterProgress";
import { chapterTalentSpend, keepsChapterRerolls, readChapterTalentRanks, sameChapterTalentRanks, type ChapterTalentRanks } from "../core/chapterForestTalents";
import { World } from "../core/world";
import type { Run } from "../core/types";
import type { ChapterSlot } from "./chapterQaStorage";

export const CHAPTER_FOREST_KEY = "forest-continuation-v1";
type Claim = { id:string; kills:number; bosses:number; dust:number; starGain:number };
export type ForestLedger = {version:1; eligible?:string; current?:Run; standard:Claim[]; endless:Claim[]; talents?:ChapterTalentRanks};
export const emptyForestLedger = ():ForestLedger => ({version:1,standard:[],endless:[]});
export type ForestAction = {kind:"continue-forest"}|{kind:"save-forest"; run:Run}|{kind:"settle-forest"; run:Run};
const error = (msg="森林接续记录与原远征不一致。"):never=>{throw Error(msg);};
const uint=(x:number)=>Number.isSafeInteger(x)&&x>=0&&x<=1e12;
const forest=(r:Run|undefined)=>r?.environment?.mapId==="forest";
const source=(campaign:ChapterSlot,l:ForestLedger)=>campaign.current?.recordId===l.eligible?campaign.current:undefined;
const basis=(l:ForestLedger)=>l.standard.find(x=>x.id===l.eligible);
const final=(l:ForestLedger)=>l.endless.some(x=>x.id===l.eligible);
export const forestInProgress=(l:ForestLedger|undefined)=>!!l?.current&&!final(l);
export const forestDust=(l:ForestLedger)=>[...l.standard,...l.endless].reduce((n,x)=>n+x.dust,0);
export const forestTalentBalance=(l:ForestLedger)=>forestDust(l)-chapterTalentSpend(l.talents??{});
const score=(kills:number,bosses:number)=>Math.floor(kills/16+bosses*12);
const tally=(s:Run)=>uint(s.stats.kills)&&uint(s.stats.bosses)&&s.stats.kills>=s.stats.bosses;
const earned=(s:Run|undefined):s is Run=>{
  if(!s||!forest(s)||s.mode!=="standard"||!tally(s)||chapterResult(s)?.stars!==3)return false;
  return s.stats.bosses===4&&s.journey?.bossMask===15&&s.journey.paidKills===0&&s.journey.paidBosses===0&&
    s.wave?.boss===true&&!s.enemies.some(x=>x.bossOrdinal!==undefined&&x.hp>0);
};
export const canJoinForest=(c:ChapterSlot,l:ForestLedger|undefined)=>
  !!l&&!l.current&&!!basis(l)&&!final(l)&&earned(source(c,l));
function covered(stored:Run,r:Run,start:Claim){
  return forest(r)&&r.mode==="endless"&&r.phase!=="victory"&&r.recordId===stored.recordId&&r.seed===stored.seed&&
    r.character===stored.character&&r.chapterQa===stored.chapterQa&&r.chapterCardPool===stored.chapterCardPool&&
    r.chapterRoundMode===undefined&&r.chapterFence===undefined&&r.victoryClaimed===true&&
    r.journey?.paidKills===start.kills&&r.journey.paidBosses===start.bosses&&
    !!stored.journey&&sameChapterTalentRanks(stored.journey.ranks,r.journey.ranks)&&keepsChapterRerolls(stored,r)&&
    r.time>=stored.time-1e-7&&r.nextId>=stored.nextId&&tally(r)&&r.stats.kills>=stored.stats.kills&&r.stats.bosses>=stored.stats.bosses&&
    (r.revival?.deaths??0)>=(stored.revival?.deaths??0)&&(r.phase!=="dead"||(r.player.hp===0&&(r.revival?.deaths??0)>0));
}
function record(x:Claim){
  return x&&Object.keys(x).sort().join(",")==="bosses,dust,id,kills,starGain"&&chapterRecordId(x.id)&&
    uint(x.kills)&&uint(x.bosses)&&uint(x.dust)&&x.kills>=x.bosses&&uint(x.starGain);
}
export function decodeForestLedger(c:ChapterSlot,raw:unknown,validate:(v:unknown)=>Run):ForestLedger{
  if(raw===undefined)return emptyForestLedger();
  const l=raw as ForestLedger;
  if(!l||typeof l!=="object"||l.version!==1||!Object.keys(l).every(x=>["version","eligible","current","standard","endless","talents"].includes(x))||
    !Array.isArray(l.standard)||!Array.isArray(l.endless)||l.standard.length>1000||l.endless.length>1000||
    ("eligible" in l&&!chapterRecordId(l.eligible))||("current" in l&&l.current===undefined))error();
  const historical=new Map(c.progress.results.map((x,i)=>[x.id,{x,i}]));
  const standard=new Map<string,Claim>(),endless=new Set<string>();
  for(const x of l.standard){
    if(!record(x)||standard.has(x.id))error();
    const h=historical.get(x.id);
    if(!h||h.x.chapter!=="forest"||h.x.mode!=="standard"||h.x.stars!==3||x.bosses!==4)error();
    const priorBest=chapterBest({...c.progress,results:c.progress.results.slice(0,h!.i)},"forest");
    if(x.starGain!==3-priorBest||x.dust!==score(x.kills,x.bosses)+45+90*x.starGain)error();
    standard.set(x.id,x);
  }
  for(const x of l.endless){
    if(!record(x)||endless.has(x.id))error();
    const b=standard.get(x.id);
    if(!b||x.starGain!==0||x.kills<b.kills||x.bosses<b.bosses||x.dust!==score(x.kills-b.kills,x.bosses-b.bosses))error();
    endless.add(x.id);
  }
  const ranks="talents" in l?readChapterTalentRanks(l.talents):undefined;
  if(ranks&&chapterTalentSpend(ranks)>forestDust(l))error("森林星轨支出超过已结算星尘。");
  const stored=source(c,l), b=basis(l);
  if(l.eligible&&(!forest(stored)||stored?.mode!=="standard"))error();
  if(b&&(!earned(stored)||b.kills!==stored.stats.kills||b.bosses!==stored.stats.bosses))error();
  const r=l.current===undefined?undefined:validate(l.current);
  if(r&&(!stored||!b||!covered(stored,r,b)||(r.phase==="dead")!==final(l)))error();
  if(final(l)&&!r)error();
  if(r?.phase==="dead"){
    const x=l.endless.find(x=>x.id===r.recordId);
    if(x?.kills!==r.stats.kills||x?.bosses!==r.stats.bosses)error();
  }
  return {...structuredClone(l),...(r?{current:r}:{}),...(ranks?{talents:ranks}:{})};
}

/** Wrap a successfully computed ordinary campaign command; do not enroll preexisting saves. */
export function transitionForestWithCampaign(before:ChapterSlot,after:ChapterSlot,l:ForestLedger,kind:string):ForestLedger{
  if(before===after)return l;
  if(forestInProgress(l))error("先回到正在进行的森林无尽，或按正常方式结束挑战。");
  const s=after.current;
  if(kind==="start"||kind==="restore-backup"){
    const next:ForestLedger={version:1,standard:l.standard,endless:l.endless,...(l.talents?{talents:l.talents}:{})};
    if(kind==="start"&&forest(s)&&s?.mode==="standard"&&s.recordId)next.eligible=s.recordId;
    return next;
  }
  if(kind!=="settle"||!earned(s)||s.recordId!==l.eligible||basis(l))return l;
  if(!after.progress.results.some(r=>r.id===s.recordId&&r.stars===3))return l;
  const starGain=3-chapterBest(before.progress,"forest"),{kills,bosses}=s.stats;
  return {...l,standard:[...l.standard,{id:s.recordId!,kills,bosses,starGain,dust:score(kills,bosses)+45+90*starGain}]};
}

/** The UI cannot supply the checkpoint, score, or paid baseline for continuation. */
export function applyForestAction(c:ChapterSlot,l:ForestLedger,command:ForestAction,validate:(v:unknown)=>Run):ForestLedger{
  const s=source(c,l), start=basis(l);
  if(command.kind==="continue-forest"){
    if(!canJoinForest(c,l)||!s)error("只有新资格局的已结算森林三星可继续挑战。");
    const world=new World(structuredClone(s!));
    world.continueEndless();
    return {...l,current:validate(world.s)};
  }
  if(!l.current||!s||!start||final(l))error("没有可提交的森林无尽，或本次已经结算。");
  const r=validate(command.run);
  if(!covered(l.current!,r,start!)||(command.kind==="settle-forest")!==(r.phase==="dead"))error();
  if(command.kind==="save-forest")return {...l,current:r};
  const {kills,bosses}=r.stats, old=start!;
  return {...l,current:r,endless:[...l.endless,{id:old.id,kills,bosses,starGain:0,dust:score(kills-old.kills,bosses-old.bosses)}]};
}
