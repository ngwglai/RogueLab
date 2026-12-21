import { keepsChapterRerolls, rerollChapterOption, sameChapterTalentRanks, trainChapterTalent, validateChapterTalentSnapshot,
  type ChapterForestTalent, type ChapterRerollQuote, type ChapterTalentRanks } from "../core/chapterForestTalents";
import { CHAPTER_FOREST_KEY, applyForestAction, decodeForestLedger, forestDust, transitionForestWithCampaign, type ForestAction, type ForestLedger } from "./chapterForestContinuation";
import type { Mode, Run } from "../core/types";
import {
  chapterAvailable, createChapterRun, freshChapterProgress, readChapterProgress,
  recordChapterTerminal, type ChapterProgress,
} from "../core/chapterProgress";
import { chapterCrossState, chapterRecurringState, chapterCrossStop, chapterTerminal, isChapterCrossStop, isChapterId, PRIVATE_CHAPTER_VERSION, supportsChapterForestPool, type ChapterRoundMode } from "../core/chapterRules";
import { CHAPTER_V2_CARD_POOL, type ChapterCardPool } from "../core/chapterCardEdition";
import { validateRun } from "./storage";

export const CHAPTER_QA_DATABASE = "roguelab-private-four-chapters-v1";
export const CHAPTER_V2_DATABASE = "roguelab-four-chapters-forest-cards-v2";
export type ChapterStorageLane = "chapters" | "chapters-v2";
export function chapterDatabaseName(lane:ChapterStorageLane){
  if(lane==="chapters")return CHAPTER_QA_DATABASE;
  if(lane==="chapters-v2")return CHAPTER_V2_DATABASE;
  throw Error("未知的四关存档隔离区。");
}
export interface ChapterSlot {
  version: typeof PRIVATE_CHAPTER_VERSION;
  revision: number;
  progress: ChapterProgress;
  current?: Run;
  backup?: Run;
}
export const decodeChapterRun = (input:unknown,lane:ChapterStorageLane="chapters") => {
  const s=validateRun(input,lane);
  validateChapterTalentSnapshot(s,lane==="chapters-v2");
  return s;
};
export const cappedChapterRecord = (slot:ChapterSlot|undefined,run:Run|undefined) =>
   !!run && !!slot?.progress.results.some(row=>row.id===run.recordId&&isChapterCrossStop(row.supportedStop));
export const emptyChapterSlot = ():ChapterSlot => ({version:PRIVATE_CHAPTER_VERSION,revision:0,progress:freshChapterProgress()});
export function decodeChapterSlot(value:unknown,lane:ChapterStorageLane="chapters"):ChapterSlot {
  if (!value || typeof value!=="object" || Array.isArray(value)) throw new Error("四关验收档不合法。");
  const original=value as ChapterSlot;
  if (original.version!==PRIVATE_CHAPTER_VERSION || !Number.isSafeInteger(original.revision) || original.revision<0 ||
      !Object.keys(original).every(k=>["version","revision","progress","current","backup"].includes(k)))
    throw new Error("四关验收档版本或结构不匹配。");
  const progress=readChapterProgress(original.progress);
  const decode=(r:unknown)=>{
    const run=decodeChapterRun(r,lane), chapter=run.environment?.mapId;
    if (!isChapterId(chapter) || !chapterAvailable(progress,chapter,run.mode))
      throw new Error("验收档指向尚未解锁的关卡。");
    if (chapterTerminal(run) && !progress.results.some(item=>item.id===run.recordId&&
      item.supportedStop===chapterCrossStop(run)))
      throw new Error("终局档和星级账不一致。");
    return run;
  };
  return {version:PRIVATE_CHAPTER_VERSION,revision:original.revision,progress,
    ...(original.current===undefined ? {} : {current:decode(original.current)}),
    ...(original.backup===undefined ? {} : {backup:decode(original.backup)})};
}
export function nextChapterSlot(
  index:ChapterSlot, version:number,
  command: {kind:"start"; chapter:unknown; hero:unknown; mode:Mode; seed:number; id:string; roundMode?:ChapterRoundMode; cardPool?:ChapterCardPool} |
    {kind:"save"|"settle"; run:Run} | {kind:"restore-backup"},
  lane:ChapterStorageLane="chapters",talents?:ChapterTalentRanks,
):ChapterSlot {
  chapterDatabaseName(lane);
  if (index.revision!==version) throw new Error("四关档已在另一页面变化，请重新读取后继续。");
  if(lane==="chapters"&&(index.current?.chapterCardPool!==undefined||index.backup?.chapterCardPool!==undefined))
    throw Error("这不是当前版本的远征档。");
  if(index.revision>=Number.MAX_SAFE_INTEGER)throw Error("存档版本超限，不会覆盖当前对局。");
  const next={...index,revision:index.revision+1};
  if (command.kind==="start") {
    if (index.current?.recordId===command.id || index.backup?.recordId===command.id) throw new Error("新局标识已经用过。");
    const edition=lane==="chapters-v2"&&supportsChapterForestPool(command.chapter,command.hero)?CHAPTER_V2_CARD_POOL:undefined;
    if(command.cardPool!==undefined&&command.cardPool!==edition)throw Error("这不是当前版本的牌池。");
    next.current=decodeChapterRun(createChapterRun(index.progress,command.chapter,command.hero,command.mode,
      command.seed,command.id,command.roundMode,edition,lane==="chapters-v2"?talents:undefined),lane);
    if (index.current) next.backup=index.current;
  } else if (command.kind==="restore-backup") {
    if (!index.backup) throw new Error("没有四关备份。");
    if (chapterTerminal(index.backup) || cappedChapterRecord(index,index.backup))
      throw new Error("结算或已封顶的同局备份可保留，不能再次结算。");
    next.current=index.backup;
    if (index.current) next.backup=index.current;
    else delete next.backup;
  } else {
    const run=decodeChapterRun(command.run,lane), current=index.current;
    if (!current || current.recordId!==run.recordId || current.mode!==run.mode ||
        current.seed!==run.seed || current.character!==run.character || current.environment?.mapId!==run.environment?.mapId ||
        current.chapterRoundMode!==run.chapterRoundMode || current.chapterCardPool!==run.chapterCardPool ||
        (lane==="chapters-v2"&&(!sameChapterTalentRanks(current.journey!.ranks,run.journey!.ranks)||!keepsChapterRerolls(current,run))) ||
        run.time+1e-7 < current.time)
      throw new Error("本次进度不属于当前已认领的四关对局。");
    if (!(current.chapterRoundMode===undefined?advancesCrossClaim(current,run):advancesRecurringClaim(current,run)))
      throw new Error("跨图首领已认领，不能换实体或重复结算。");
    if (command.kind==="settle") {
      const progress=recordChapterTerminal(index.progress,run);
      if (progress===index.progress) return index;
      next.progress=progress;
    } else if (chapterTerminal(run)) {
      throw new Error("终局必须与成绩同时写入。");
    }
    if (chapterTerminal(current) || cappedChapterRecord(index,current))
      throw new Error("不能修改已经结算的对局。");
    next.backup=current;
    next.current=run;
  }
  return next;
}

function advancesCrossClaim(current:Run,next:Run) {
  const before=chapterCrossState(current), after=chapterCrossState(next);
  if(!before)return true;
  if(!after||after.schedule.admitted<before.schedule.admitted)return false;
  const prior=before.schedule.active??before.cleared?.receipt;
  if(!prior)return true;
  const updated=after.schedule.active??after.cleared?.receipt;
  if(!updated||prior.ordinal!==updated.ordinal||prior.encounter!==updated.encounter||
    prior.actors.length!==updated.actors.length||
    prior.actors.some((a,i)=>a.id!==updated.actors[i].id||a.kind!==updated.actors[i].kind))return false;
  return before.cleared?!!after.cleared&&before.cleared.bosses===after.cleared.bosses:
    !!after.cleared||before.defeated.every(id=>after.defeated.includes(id));
}

/**
 * A locally validated World may advance past more than the retained window
 * between manual saves. Preserve all overlapping receipts exactly, require
 * monotonic compacted IDs for an earlier covered receipt, and never let an
 * in-flight pair restore an already defeated member.
 */
function advancesRecurringClaim(current:Run,next:Run){
  const a=chapterRecurringState(current),b=chapterRecurringState(next);
  if(next.nextId<current.nextId)return false;
  if(!a)return true;
  if(!b||b.schedule.admitted<a.schedule.admitted)return false;
  if(a.compacted&&(!b.compacted||b.compacted.ordinal<a.compacted.ordinal||
    (b.compacted.ordinal===a.compacted.ordinal?b.compacted.highActorId!==a.compacted.highActorId:
      b.compacted.highActorId<=a.compacted.highActorId)))return false;
  const later=new Map(b.history.map(x=>[x.receipt.ordinal,x.receipt] as const));
  const active=b.schedule.active;
  if(active)later.set(active.ordinal,active);
  const earlier=[...a.history.map(x=>x.receipt),...(a.schedule.active?[a.schedule.active]:[])];
  for(const old of earlier){
    const updated=later.get(old.ordinal);
    if(updated){
      if(old.encounter!==updated.encounter||old.actors.length!==updated.actors.length||
        old.actors.some((actor,i)=>actor.id!==updated.actors[i].id||actor.kind!==updated.actors[i].kind))return false;
    }else if(!b.compacted||b.compacted.ordinal<old.ordinal||
      (b.compacted.ordinal===old.ordinal?b.compacted.highActorId!==old.actors.at(-1)!.id:
        b.compacted.highActorId<=old.actors.at(-1)!.id))return false;
  }
  return a.schedule.active?.ordinal!==active?.ordinal||a.defeated.every(id=>b.defeated.includes(id));
}

const openings=new Map<ChapterStorageLane,Promise<IDBDatabase>>();
function database(lane:ChapterStorageLane) {
  const existing=openings.get(lane);
  if(existing)return existing;
  const name=chapterDatabaseName(lane);
  const opening=new Promise<IDBDatabase>((ok,fail)=>{
    const request = indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore("chapters");
    request.onerror=()=>{openings.delete(lane);fail(new Error("私有四关存档不可用。"));};
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();openings.delete(lane);};
      ok(db);
    };
  });
  openings.set(lane,opening);
  return opening;
}
export async function readChapterSlot(lane:ChapterStorageLane="chapters"):Promise<ChapterSlot> {
  if(lane==="chapters-v2")return (await readChapterForestPair()).campaign;
  const db=await database(lane);
  return new Promise((ok,fail)=>{
    const tx=db.transaction("chapters","readonly");
    const request=tx.objectStore("chapters").get("campaign");
    request.onsuccess=()=>{try {ok(request.result===undefined?emptyChapterSlot():decodeChapterSlot(request.result,lane));} catch(err){fail(err);}};
    tx.onerror=tx.onabort=()=>fail(new Error("私有四关档读取失败。"));
  });
}
export async function updateChapterSlot(revision:number, command:Parameters<typeof nextChapterSlot>[2],
  lane:ChapterStorageLane="chapters"):Promise<ChapterSlot> {
  if(lane==="chapters-v2")return (await updateChapterForestPair(revision,command)).campaign;
  const db=await database(lane);
  return new Promise((ok,fail)=>{
    const tx=db.transaction("chapters","readwrite"), store=tx.objectStore("chapters");
    let last:ChapterSlot|undefined, error:unknown;
    const request=store.get("campaign");
    request.onsuccess=()=>{
      try {
        const before=request.result===undefined?emptyChapterSlot():decodeChapterSlot(request.result,lane);
        last=nextChapterSlot(before,revision,command,lane);
        if (last!==before) store.put(last,"campaign");
      } catch(err) { error=err; tx.abort(); }
    };
    tx.oncomplete=()=>{if(last)ok(last);else fail(new Error("案卷未写入。"));};
    tx.onabort=()=>fail(error??new Error("私有四关存档写入失败。"));
  });
}

/** Both current-edition keys are created and replaced together; no former database is consulted. */
export interface ChapterForestSnapshot {
  campaign: ChapterSlot;
  continuation:ForestLedger;
}
const decodeV2=(v:unknown)=>decodeChapterRun(v,"chapters-v2");
function openForestPair(c:unknown,raw:unknown):ChapterForestSnapshot {
  if((c===undefined)!==(raw===undefined))throw Error("本版远征存档不完整，未覆盖任何记录。");
  const campaign=c===undefined?emptyChapterSlot():decodeChapterSlot(c,"chapters-v2");
  return {campaign,continuation:decodeForestLedger(campaign,raw,decodeV2)};
}
export function readChapterForestPair(){
  return chapterForestTransaction();
}
export type ChapterForestReroll = {kind:"reroll-forest";run:Run;quote:ChapterRerollQuote;carrying:boolean};
type ForestPairCommand=Parameters<typeof nextChapterSlot>[2]|ForestAction|ChapterForestReroll|
  {kind:"train-forest-talent";talent:ChapterForestTalent};

/** Both actions are one compare-and-swap across the actual same-version pair. */
export function changeChapterForestGrowth(before:ChapterForestSnapshot,command:
    ChapterForestReroll|{kind:"train-forest-talent";talent:ChapterForestTalent}):ChapterForestSnapshot {
  const c=before.campaign,l=before.continuation;
  const campaign={...c,revision:c.revision+1};
  if(command.kind==="train-forest-talent"){
    const talents=trainChapterTalent(l.talents??{},forestDust(l),command.talent);
    return {campaign,continuation:decodeForestLedger(campaign,{...l,talents},decodeV2)};
  }
  const r=decodeV2(command.run),stored=command.carrying?l.current:c.current;
  if(!stored||stored.recordId!==r.recordId||!keepsChapterRerolls(stored,r))throw Error("这组重抽已保存，原位置不可重抽。");
  if(!rerollChapterOption(r,command.quote))throw Error("当前卡位不可重抽，进度未改动。");
  const changed=decodeV2(r);
  if(command.carrying)
    return {campaign,continuation:decodeForestLedger(campaign,
      applyForestAction(c,l,{kind:"save-forest",run:changed},decodeV2),decodeV2)};
  const saved=nextChapterSlot(c,c.revision,{kind:"save",run:changed},"chapters-v2");
  // Restore of the same-run backup cannot undo a spent slot. Other runs are untouched.
  delete saved.backup;
  if(c.backup)saved.backup=c.backup.recordId===changed.recordId?saved.current:c.backup;
  return {campaign:saved,continuation:transitionForestWithCampaign(c,saved,l,"save")};
}
export function updateChapterForestPair(revision:number,command:ForestPairCommand){
  return chapterForestTransaction(revision,command);
}
async function chapterForestTransaction(revision?:number,command?:ForestPairCommand){
  const db=await database("chapters-v2");
  return new Promise<ChapterForestSnapshot>((resolve,reject)=>{
    const tx=db.transaction("chapters",command?"readwrite":"readonly"), store=tx.objectStore("chapters");
    const ordinary=store.get("campaign"), auxiliary=store.get(CHAPTER_FOREST_KEY);
    let next:ChapterForestSnapshot|undefined, fault:unknown;
    auxiliary.onsuccess=()=>{
      try {
        const before=openForestPair(ordinary.result,auxiliary.result);
        next=before;
        if(!command)return;
        const c=before.campaign,l=before.continuation;
        if(c.revision!==revision)throw Error("四关档已在另一页面变化，请重新读取后继续。");
        if(c.revision>=Number.MAX_SAFE_INTEGER)throw Error("存档版本超限，不会覆盖当前对局。");
        if(command.kind==="train-forest-talent"||command.kind==="reroll-forest"){
          next=changeChapterForestGrowth(before,command);
          store.put(next.campaign,"campaign");
          store.put(next.continuation,CHAPTER_FOREST_KEY);
        }else if(command.kind==="continue-forest"||command.kind==="save-forest"||command.kind==="settle-forest"){
          // Advance the original revision to serialize cross-tab actions without changing its actual frames/results.
          const campaign={...c,revision:c.revision+1};
          const continuation=decodeForestLedger(campaign,applyForestAction(c,l,command,decodeV2),decodeV2);
          store.put(campaign,"campaign");
          store.put(continuation,CHAPTER_FOREST_KEY);
          next={campaign,continuation};
        }else{
          const campaign=nextChapterSlot(c,c.revision,command,"chapters-v2",l.talents);
          if(campaign===c)return;
          const changed=transitionForestWithCampaign(c,campaign,l,command.kind);
          const continuation=changed===l?l:decodeForestLedger(campaign,changed,decodeV2);
          store.put(campaign,"campaign");
          store.put(continuation,CHAPTER_FOREST_KEY);
          next={campaign,continuation};
        }
      } catch(e){fault=e;tx.abort();}
    };
    tx.oncomplete=()=>next?resolve(next):reject(Error("森林接续事务未完成。"));
    tx.onabort=()=>reject(fault??Error("森林接续事务失败，未写入存档。"));
  });
}
