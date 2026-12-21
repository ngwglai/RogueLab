import type { Mode, Run } from "../core/types";
import {
  chapterAvailable, createChapterRun, freshChapterProgress, readChapterProgress,
  recordChapterTerminal, type ChapterProgress,
} from "../core/chapterProgress";
import { chapterCrossState, chapterRecurringState, chapterCrossStop, chapterTerminal, isChapterCrossStop, isChapterId, PRIVATE_CHAPTER_VERSION, type ChapterRoundMode } from "../core/chapterRules";
import type { ChapterCardPool } from "../core/chapterCardEdition";
import { validateRun } from "./storage";

export const CHAPTER_QA_DATABASE = "roguelab-private-four-chapters-v1";
export const CHAPTER_C22_DATABASE = "roguelab-private-four-chapters-c22-v1";
export type ChapterStorageLane = "chapters" | "chapters-c22";
export function chapterDatabaseName(lane:ChapterStorageLane){
  if(lane==="chapters")return CHAPTER_QA_DATABASE;
  if(lane==="chapters-c22")return CHAPTER_C22_DATABASE;
  throw Error("未知的四关存档隔离区。");
}
export interface ChapterSlot {
  version: typeof PRIVATE_CHAPTER_VERSION;
  revision: number;
  progress: ChapterProgress;
  current?: Run;
  backup?: Run;
}
export const decodeChapterRun = (input:unknown,lane:ChapterStorageLane="chapters") => validateRun(input,lane);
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
  lane:ChapterStorageLane="chapters",
):ChapterSlot {
  chapterDatabaseName(lane);
  if (index.revision!==version) throw new Error("四关档已在另一页面变化，请重新读取后继续。");
  if(lane==="chapters"&&(index.current?.chapterCardPool!==undefined||index.backup?.chapterCardPool!==undefined||
    (command.kind==="start"&&command.cardPool!==undefined)))throw Error("C22 对局须使用独立牌池档。");
  const next={...index,revision:index.revision+1};
  if (command.kind==="start") {
    if (index.current?.recordId===command.id || index.backup?.recordId===command.id) throw new Error("新局标识已经用过。");
    next.current=decodeChapterRun(createChapterRun(index.progress,command.chapter,command.hero,command.mode,
      command.seed,command.id,command.roundMode,command.cardPool),lane);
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
