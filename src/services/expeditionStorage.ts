import { toyScope } from "../toy/context";
import {chapterTerrain04Enabled} from "../core/chapterTerrain04";
import {chapterPreview} from "../core/chapterEdition";
import {freshEndlessRun} from "./chapterFreshEndlessPayment";
import {paidChapterTerminal} from "./chapterPaidContinuation";
import {COMPLETE_CHAPTER_EDITION,completeChapterEdition,keepsChapterPurchasedSkills} from "../core/chapterEdition";
import { applyChapterShopQuote, type ChapterShopQuote } from "../core/chapterShopActions";
import { buyChapterSkill, type ChapterSkillQuote } from "../core/chapterSkillGrowth";
import { buyChapterQ, type ChapterQQuote } from "../core/chapterSkillTrial";
import {masteryNaturalMode,masteryQaMode,masteryFixtureTestMode} from "../core/privateMasteryMode";
import { keepsPrivateStarCut } from "../core/forestGrowthState";
import type { ForestStarCutProof,StarCutScope } from "../core/forestStarCut";
import { chapterTalentSpend, keepsChapterRerolls, rerollChapterOption, sameChapterTalentRanks, trainChapterTalent, validateChapterTalentSnapshot,
  type ChapterForestTalent, type ChapterRerollQuote, type ChapterTalentRanks } from "../core/chapterForestTalents";
import { CHAPTER_FOREST_KEY, applyForestAction, decodeForestLedger, forestDust, forestInProgress, transitionForestWithCampaign, type ForestAction, type ForestLedger } from "./chapterForestContinuation";
import type { Mode, Run } from "../core/types";
import {
  chapterAvailable, chapterRecordId, createChapterRun, freshChapterProgress, readChapterProgress,
  recordChapterTerminal, type ChapterProgress,
} from "../core/chapterProgress";
import { unifiedRoleEndlessEnabled, roleEndlessTrialEnabled, roleEndlessTrialConfig, recurringChapter, chapterCrossState, chapterRecurringState, chapterCrossStop, chapterTerminal, isChapterCrossStop, isChapterId, PRIVATE_CHAPTER_VERSION, supportsChapterForestPool, type ChapterRoundMode } from "../core/chapterRules";
import { CHAPTER_V2_CARD_POOL, type ChapterCardPool } from "../core/chapterCardEdition";
import { validateRun } from "./storage";
import { CHAPTER_CAVERN_KEY, applyCavernAction, cavernDust, cavernInProgress, decodeCavernLedger, observeCavernCampaign,
  type CavernAction, type CavernLedger } from "./chapterCavernContinuation";
import { CHAPTER_GARDEN_KEY, applyGardenAction, gardenDust, gardenInProgress, decodeGardenLedger, observeGardenCampaign,
  type GardenAction, type GardenLedger } from "./chapterGardenContinuation";

import { CHAPTER_CASTLE_KEY, applyCastleAction, castleDust, castleInProgress, decodeCastleLedger, observeCastleCampaign,
  type CastleAction, type CastleLedger } from "./chapterCastleContinuation";

export const CHAPTER_QA_DATABASE = "roguelab-private-four-chapters-v1";
export const CHAPTER_V2_DATABASE = "roguelab-four-chapters-forest-cards-v2";
export type ChapterStorageLane = "chapters" | "chapters-v2";
export function chapterDatabaseName(lane:ChapterStorageLane){
  if (lane==="chapters-v2" && import.meta.env?.VITE_ROGUELAB_TOY==="1") return toyScope("campaign");
  if(lane==="chapters-v2"&&completeChapterEdition()&&chapterTerrain04Enabled())return chapterPreview()?"roguelab-four-chapters-04-rooms-v1-preview":"roguelab-four-chapters-04-rooms-v1";
  if(lane==="chapters-v2"&&chapterPreview())return "roguelab-four-chapters-complete-v1-preview";
  if(lane==="chapters")return CHAPTER_QA_DATABASE;
  if(lane==="chapters-v2")return completeChapterEdition()?"roguelab-four-chapters-complete-v1":masteryNaturalMode()?"roguelab-mastery-natural-qa-v1":masteryFixtureTestMode()?"roguelab-mastery-isolated-qa-v1":CHAPTER_V2_DATABASE;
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
  if(lane==="chapters-v2"&&(completeChapterEdition()?(s.chapterEdition!==COMPLETE_CHAPTER_EDITION||s.chapterImpactTrial!==1):s.chapterEdition!==undefined))throw Error("存档不属于当前四章版本。");
  validateChapterTalentSnapshot(s,lane==="chapters-v2");
  return s;
};
export const cappedChapterRecord = (slot:ChapterSlot|undefined,run:Run|undefined) =>
   !!run && !!slot?.progress.results.some(row=>row.id===run.recordId&&isChapterCrossStop(row.supportedStop));
export const settledChapterRecord = (slot:ChapterSlot|undefined,run:Run|undefined)=>
  completeChapterEdition()&&!!run&&!!slot?.progress.results.some(row=>row.id===run.recordId);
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
  lane:ChapterStorageLane="chapters",talents?:ChapterTalentRanks,purchaseInput?:Run,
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
      command.seed,command.id,command.roundMode,edition,lane==="chapters-v2"?talents:undefined,lane==="chapters-v2"),lane);
    if (index.current) next.backup=index.current;
  } else if (command.kind==="restore-backup") {
    if (!index.backup) throw new Error("没有四关备份。");
    if (chapterTerminal(index.backup) || cappedChapterRecord(index,index.backup)||settledChapterRecord(index,index.backup))
      throw new Error("结算或已封顶的同局备份可保留，不能再次结算。");
    next.current=index.backup;
    if (index.current) next.backup=index.current;
    else delete next.backup;
  } else {
    if(command.kind!=="save"&&command.kind!=="settle")throw Error("未知的四关对局事务。");
    const run=decodeChapterRun(command.run,lane), current=index.current;
    if (!current || current.recordId!==run.recordId || current.mode!==run.mode ||
        current.seed!==run.seed || current.character!==run.character || current.environment?.mapId!==run.environment?.mapId ||
        current.layout06!==run.layout06 || current.chapterTerrain04!==run.chapterTerrain04 || current.chapterEdition!==run.chapterEdition || current.chapterRoleEndlessTrial!==run.chapterRoleEndlessTrial || current.chapterRoundMode!==run.chapterRoundMode || current.chapterCardPool!==run.chapterCardPool ||
        current.chapterImpactTrial!==run.chapterImpactTrial ||
        !keepsChapterPurchasedSkills(current,purchaseInput??run) ||
        (lane==="chapters-v2"&&(!sameChapterTalentRanks(current.journey!.ranks,run.journey!.ranks)||!keepsChapterRerolls(current,run)||!keepsPrivateStarCut(current,run))) ||
        run.time+1e-7 < current.time)
      throw new Error("本次进度不属于当前已认领的四关对局。");
    if(freshEndlessRun(current)&&(run.stats.kills<current.stats.kills||run.stats.bosses<current.stats.bosses))
      throw Error("独立无尽不能回退已经记录的击杀。");
    if (!(!recurringChapter(current)&&!recurringChapter(run)?advancesCrossClaim(current,run):advancesRecurringClaim(current,run)))
      throw new Error("跨图首领已认领，不能换实体或重复结算。");
    if (command.kind==="settle") {
      const progress=recordChapterTerminal(index.progress,run);
      if (progress===index.progress) return index;
      next.progress=progress;
    } else if (chapterTerminal(run)) {
      throw new Error("终局必须与成绩同时写入。");
    }
    if (chapterTerminal(current) || cappedChapterRecord(index,current)||settledChapterRecord(index,current))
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
  if(!recurringChapter(current)&&!recurringChapter(next))
    return next.nextId>=current.nextId&&advancesCrossClaim(current,next);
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

const openings=new Map<string,Promise<IDBDatabase>>();
function database(lane:ChapterStorageLane) {
  const name=chapterDatabaseName(lane);
  const existing=openings.get(name);
  if(existing)return existing;
  const opening=new Promise<IDBDatabase>((ok,fail)=>{
    const request = indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore("chapters");
    request.onerror=()=>{openings.delete(name);fail(new Error("私有四关存档不可用。"));};
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();openings.delete(name);};
      ok(db);
    };
  });
  openings.set(name,opening);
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
function openEdition(c:unknown,forest:unknown,cave:unknown,gardenRaw:unknown,castleRaw:unknown):ChapterEditionSnapshot {
  if((c===undefined)!==(forest===undefined)||(c===undefined&&(cave!==undefined||gardenRaw!==undefined||castleRaw!==undefined)))
    throw Error("本版远征存档不完整，未覆盖任何记录。");
  const campaign=c===undefined?emptyChapterSlot():decodeChapterSlot(c,"chapters-v2");
  const cavern=decodeCavernLedger(campaign,cave,decodeV2,advancesRecurringClaim);
  const garden=decodeGardenLedger(campaign,gardenRaw,decodeV2,advancesRecurringClaim);
  const castle=decodeCastleLedger(campaign,castleRaw,decodeV2,advancesRecurringClaim);
  const continuation=decodeForestLedger(campaign,forest,decodeV2,cavernDust(cavern)+gardenDust(garden)+castleDust(castle));
  if([forestInProgress(continuation),cavernInProgress(cavern),gardenInProgress(garden),castleInProgress(castle)].filter(Boolean).length>1)
    throw Error("同一存档存在多个活动接续，未覆盖任何记录。");
  return {campaign,cavern,garden,castle,continuation};
}
export function readChapterForestPair(){
  return chapterForestTransaction().then(({campaign,continuation})=>({campaign,continuation}));
}
export type ChapterForestReroll = {kind:"reroll-forest";run:Run;quote:ChapterRerollQuote;carrying:boolean};
type ChapterMarketCommand = {kind:"chapter-shop";run:Run;quote:ChapterShopQuote};
export type ChapterAbandon = Readonly<{kind:"abandon-chapter";runId:string}>;
type ChapterReroll = {kind:"reroll-chapter";run:Run;quote:ChapterRerollQuote};
type ChapterQPurchase = {kind:"buy-chapter-q";run:Run;quote:ChapterQQuote}|{kind:"buy-chapter-skill";run:Run;quote:ChapterSkillQuote};
type ChapterTalentCommand={kind:"train-forest-talent";talent:ChapterForestTalent}|{kind:"reset-forest-talents"};
type ForestPairCommand=Parameters<typeof nextChapterSlot>[2]|ForestAction|ChapterForestReroll|ChapterTalentCommand;

type ChapterOptionCommand=Pick<ChapterReroll,"run"|"quote"> | ChapterMarketCommand;
function verifyChapterOption(stored:Run|undefined,command:ChapterOptionCommand){
  const r=decodeV2(structuredClone(command.run));
  if(!stored||chapterTerminal(stored)||stored.recordId!==r.recordId||stored.mode!==r.mode||
     stored.seed!==r.seed||stored.character!==r.character||stored.environment?.mapId!==r.environment?.mapId||
     stored.layout06!==r.layout06||stored.chapterTerrain04!==r.chapterTerrain04||stored.chapterEdition!==r.chapterEdition||stored.chapterRoleEndlessTrial!==r.chapterRoleEndlessTrial||stored.chapterRoundMode!==r.chapterRoundMode||stored.chapterCardPool!==r.chapterCardPool||stored.chapterImpactTrial!==r.chapterImpactTrial||
     r.time+1e-7<stored.time||r.journey!.rolls<stored.journey!.rolls||
     !sameChapterTalentRanks(stored.journey!.ranks,r.journey!.ranks)||!keepsChapterRerolls(stored,r)||!keepsChapterPurchasedSkills(stored,r))
    throw Error("这组重抽不属于当前对局，或原位置已保存。");
  if("kind" in command&&command.kind==="chapter-shop"){
    if(!completeChapterEdition()||r.chapterEdition!==COMPLETE_CHAPTER_EDITION)throw Error("本版本不支持新的星铺操作。");
    const old=stored.journey!.growth?.universals, proposed=r.journey!.growth?.universals;
    if(old&&Object.entries(old).some(([id,w])=>w&&
      proposed?.[id as keyof typeof old]?.enabled!==w.enabled))
      throw Error("通用武器状态已变化，请重新读取。");
    if(!applyChapterShopQuote(r,command.quote))throw Error("星铺报价已变更或当前操作不可用，进度未改动。");
  }else if(!rerollChapterOption(r,(command as Pick<ChapterReroll,"quote">).quote))
    throw Error("当前卡位不可重抽，进度未改动。");
  return decodeV2(r);
}

function applyCampaignReroll(before:ChapterForestSnapshot,command:ChapterOptionCommand,
    carrying:boolean,verifiedOtherDust:number):ChapterForestSnapshot{
  const c=before.campaign,l=before.continuation;
  const changed=verifyChapterOption(carrying?l.current:c.current,command);
  if(carrying){
    const campaign={...c,revision:c.revision+1};
    return {campaign,continuation:decodeForestLedger(campaign,
      applyForestAction(c,l,{kind:"save-forest",run:changed},decodeV2),decodeV2,verifiedOtherDust)};
  }
  const saved=nextChapterSlot(c,c.revision,{kind:"save",run:changed},"chapters-v2");
  // Restore of the same-run backup cannot undo a spent slot. Other runs are untouched.
  delete saved.backup;
  if(c.backup)saved.backup=c.backup.recordId===changed.recordId?saved.current:c.backup;
  return {campaign:saved,continuation:transitionForestWithCampaign(c,saved,l,"save")};
}

/** Both actions are one compare-and-swap across the actual same-version pair. */
export function changeChapterForestGrowth(before:ChapterForestSnapshot,command:
    ChapterForestReroll|ChapterTalentCommand, verifiedOtherDust=0):ChapterForestSnapshot {
  const c=before.campaign,l=before.continuation;
  const campaign={...c,revision:c.revision+1};
  if(command.kind==="reset-forest-talents"){
    if(!chapterTalentSpend(l.talents??{}))return before;
    // Balance is derived from all four paid ledgers minus ranks. Do not credit a
    // second payout, touch a Journey snapshot, or make the return restorable.
    return {campaign,continuation:decodeForestLedger(campaign,{...l,talents:{}},decodeV2,verifiedOtherDust)};
  }
  if(command.kind==="train-forest-talent"){
    const talents=trainChapterTalent(l.talents??{},forestDust(l)+verifiedOtherDust,command.talent);
    return {campaign,continuation:decodeForestLedger(campaign,{...l,talents},decodeV2,verifiedOtherDust)};
  }
  if(command.run.environment?.mapId!=="forest")throw Error("不是森林重抽存档。");
  return applyCampaignReroll(before,command,command.carrying,verifiedOtherDust);
}
export function updateChapterForestPair(revision:number,command:ForestPairCommand){
  return chapterForestTransaction(revision,command).then(({campaign,continuation})=>({campaign,continuation}));
}
/** Internal-only seam for independent QA; no player entry calls these commands yet. */
export function readChapterCavernPair(){
  return chapterForestTransaction();
}
export function updateChapterCavernPair(revision:number,command:CavernAction){
  return chapterForestTransaction(revision,command);
}
export type ChapterEditionSnapshot = ChapterForestSnapshot & {cavern:CavernLedger; garden:GardenLedger; castle:CastleLedger};
/** Private Garden verification API; no player entry is wired for these commands. */
export function readChapterGardenPair(){return chapterForestTransaction();}
export function updateChapterGardenPair(revision:number,command:GardenAction){return chapterForestTransaction(revision,command);}
/** Backend-only Castle entry; real menu does not issue these commands yet. */
export function readChapterCastlePair(){return chapterForestTransaction();}
export function updateChapterCastlePair(revision:number,command:CastleAction){
  return chapterForestTransaction(revision,command);
}
/** Compound snapshot for the real chapter menu; all fields come from one commit/revision. */
export function updateChapterEditionPair(revision:number,command:ForestPairCommand|CavernAction|ChapterReroll|ChapterQPurchase|ChapterMarketCommand|ChapterAbandon){
  return chapterForestTransaction(revision,command);
}

// Resolve the active save owner from the five verified records, not from a UI
// flag or a record ID alone: a paid continuation has its standard run's ID.
function changeChapterOption(before:ChapterEditionSnapshot,command:ChapterReroll|ChapterMarketCommand,verifiedOtherDust:number):ChapterEditionSnapshot{
  const {campaign:c,continuation,cavern,garden,castle}=before;
  const campaign={...c,revision:c.revision+1};
  if(castleInProgress(castle)){
    const run=verifyChapterOption(castle.current,command);
    return {...before,campaign,castle:decodeCastleLedger(campaign,
      applyCastleAction(c,castle,{kind:"save-castle",run},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim)};
  }
  if(gardenInProgress(garden)){
    const run=verifyChapterOption(garden.current,command);
    return {...before,campaign,garden:decodeGardenLedger(campaign,
      applyGardenAction(c,garden,{kind:"save-garden",run},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim)};
  }
  if(cavernInProgress(cavern)){
    const run=verifyChapterOption(cavern.current,command);
    return {...before,campaign,cavern:decodeCavernLedger(campaign,
      applyCavernAction(c,cavern,{kind:"save-cavern",run},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim)};
  }
  return {...before,...applyCampaignReroll(before,command,forestInProgress(continuation),verifiedOtherDust)};
}
/** Do not settle or buy a receipt for abandoning an active run. Only the same
 * verified revision can remove an active body; old immutable receipts remain. */
export function abandonChapterEdition(before:ChapterEditionSnapshot,revision:number,command:ChapterAbandon):ChapterEditionSnapshot{
  const {campaign:c,continuation,cavern,garden,castle}=before;
  if(!completeChapterEdition()||!chapterRecordId(command.runId)||revision!==c.revision||c.revision>=Number.MAX_SAFE_INTEGER)
    throw Error("放弃确认已过期，当前存档未改动。");
  const homes=[
    ...(forestInProgress(continuation)?["forest" as const]:[]),
    ...(cavernInProgress(cavern)?["cavern" as const]:[]),
    ...(gardenInProgress(garden)?["garden" as const]:[]),
    ...(castleInProgress(castle)?["castle" as const]:[]),
  ];
  const host=homes[0],current=host==="forest"?continuation.current:host?before[host].current:c.current;
  const id=command.runId;
  if(homes.length>1||!current||current.recordId!==id||current.chapterEdition!==COMPLETE_CHAPTER_EDITION||
     !["playing","upgrade","revive"].includes(current.phase)||(host&&host!=="forest"?paidChapterTerminal(current):chapterTerminal(current))||
     (!host&&c.progress.results.some(row=>row.id===id)))
    throw Error("不存在这场待放弃的活跃远征。尚未改动存档。");
  const campaign={...c,revision:c.revision+1};
  // Active paid continuations reuse the completed standard ID; its terminal
  // campaign row is historical and remains available to the records screen.
  if(!host)delete campaign.current;
  if(c.backup?.recordId===id)delete campaign.backup;
  const forestRaw={...continuation};
  if(host==="forest"||continuation.eligible===id){delete forestRaw.current;delete forestRaw.eligible;}
  const caveRaw={...cavern},gardenRaw={...garden},castleRaw={...castle};
  for(const l of [caveRaw,gardenRaw,castleRaw]){
    if(l.enrolled!==id)continue;
    delete l.enrolled;delete l.baseline;delete l.current;
  }
  // Existing validators prove every prior reward and owner; no new persistent
  // status or stash makes abandoned bodies restorable or replayable.
  return openEdition(campaign,forestRaw,caveRaw,gardenRaw,castleRaw);
}

/** Private wallet view: all four sources have been validated by the same storage read. */
export async function readChapterSharedWallet(){
  const s=await chapterForestTransaction();
  const forest=forestDust(s.continuation),cavern=cavernDust(s.cavern),garden=gardenDust(s.garden),castle=castleDust(s.castle),spent=chapterTalentSpend(s.continuation.talents??{});
  return {revision:s.campaign.revision,forest,cavern,garden,castle,spent,balance:forest+cavern+garden+castle-spent};
}
/** Isolated test adapter. It is intentionally not a player command or a serialized option. */
export async function confirmApprovedChapterStarCut(proof:ForestStarCutProof):Promise<ChapterSlot>{
  if(!masteryQaMode()&&(!import.meta.env?.DEV||import.meta.env?.MODE!=="test"))throw Error("此构建不支持实验确认。");
  const {acknowledgeForestStarCutCommit,stageApprovedForestStarCut,starCutProofRevision,starCutProofScope}=await import("../core/forestStarCut");
  const revision=starCutProofRevision(proof);
  if(revision===undefined||starCutProofScope(proof)!=="ordinary")throw Error("没有可信的星轨裁剪确认。");
  const saved=(await chapterForestTransaction(revision,undefined,(current,revision)=>
    stageApprovedForestStarCut(current,revision,proof))).campaign;
  acknowledgeForestStarCutCommit(proof,saved.revision,saved.current);
  return saved;
}
function masteryDisplayFrame(tx:ChapterEditionSnapshot,scope:StarCutScope):ChapterSlot{
  if(scope==="ordinary")return tx.campaign;
  const frame=scope==="forest-active"?tx.continuation.current:
    scope==="cavern-active"?tx.cavern.current:scope==="garden-active"?tx.garden.current:tx.castle.current;
  if(!frame)throw Error("缺少已提交的试验活动帧。");
  // Presentation only. The standard campaign row is never replaced by this projection.
  return {...tx.campaign,current:frame};
}
export function masteryActiveDisplay(tx:ChapterEditionSnapshot,scope:StarCutScope){return masteryDisplayFrame(tx,scope);}
export async function confirmPrivateMastery(revision:number,recordId:string,action:"warrior"|"mage"|"remove",scope:StarCutScope="ordinary"):Promise<ChapterSlot>{
  if(!masteryQaMode())throw Error("此构建不开放精通试验。");
  const {synthesizePrivateMastery,removePrivateMastery}=await import("../core/forestMasteryRules");
  return masteryDisplayFrame(await chapterForestTransaction(revision,undefined,current=>{
    if(current.recordId!==recordId)return;
    return action==="remove"?removePrivateMastery(current):synthesizePrivateMastery(current,action);
  },scope),scope);
}
export async function resumePrivateUniversal(revision:number,recordId:string,id:import("../data/cards/starlight").UniversalWeaponId,scope:StarCutScope="ordinary"):Promise<ChapterSlot>{
  if(!masteryQaMode())throw Error("此构建不开放装备停用试验。");
  const [{setUniversalActive},{ownsChapterForestPool},{FOREST_WEAPONS},{naturalMasteryRun}]=await Promise.all([import("../core/forestRewards"),import("../core/chapterRules"),import("../data/cards/starlight"),import("../core/forestMasteryPrivate")]);
  if(!Object.hasOwn(FOREST_WEAPONS,id))throw Error("未知通用装备。");
  return masteryDisplayFrame(await chapterForestTransaction(revision,undefined,current=>{
    if(current.recordId!==recordId||!(naturalMasteryRun(current)||ownsChapterForestPool(current)&&current.mode==="standard")||current.phase!=="playing"||current.player.hp<=0)return;
    const next=structuredClone(current);
    return setUniversalActive(next,id,true)?next:undefined;
  },scope),scope);
}
export async function confirmApprovedForestActiveStarCut(proof:ForestStarCutProof):Promise<ChapterForestSnapshot>{
  if(!masteryQaMode())throw Error("此构建不开放无尽星轨裁剪。");
  const {acknowledgeForestStarCutCommit,stageApprovedForestStarCut,starCutProofRevision,starCutProofScope}=await import("../core/forestStarCut");
  const revision=starCutProofRevision(proof);
  if(revision===undefined||starCutProofScope(proof)!=="forest-active")throw Error("没有可信的无尽星轨裁剪确认。");
  const {campaign,continuation}=await chapterForestTransaction(revision,undefined,
    (current,revision)=>stageApprovedForestStarCut(current,revision,proof),"forest-active");
  acknowledgeForestStarCutCommit(proof,campaign.revision,continuation.current);
  return {campaign,continuation};
}

export async function confirmApprovedPaidActiveStarCut(host:"cavern"|"garden"|"castle",proof:ForestStarCutProof):Promise<ChapterEditionSnapshot>{
  if(!masteryQaMode()||!(host==="cavern"||host==="garden"||host==="castle"))
    throw Error("此构建不开放此无尽星轨裁剪。");
  const {acknowledgeForestStarCutCommit,stageApprovedForestStarCut,starCutProofRevision,starCutProofScope}=await import("../core/forestStarCut");
  const revision=starCutProofRevision(proof),scope=`${host}-active` as const;
  if(revision===undefined||starCutProofScope(proof)!==scope)throw Error("无尽星轨裁剪归属不一致。");
  const committed=await chapterForestTransaction(revision,undefined,(current,stamp)=>stageApprovedForestStarCut(current,stamp,proof),scope);
  acknowledgeForestStarCutCommit(proof,committed.campaign.revision,committed[host].current);
  return committed;
}

async function chapterForestTransaction(revision?:number,command?:ForestPairCommand|CavernAction|GardenAction|CastleAction|ChapterReroll|ChapterQPurchase|ChapterMarketCommand|ChapterAbandon,stageCut?: (current:Run,revision:number)=>Run|undefined,cutScope:StarCutScope="ordinary"){
  const db=await database("chapters-v2");
  return new Promise<ChapterEditionSnapshot>((resolve,reject)=>{
    const tx=db.transaction("chapters",(command||stageCut)?"readwrite":"readonly"), store=tx.objectStore("chapters");
    const ordinary=store.get("campaign"), auxiliary=store.get(CHAPTER_FOREST_KEY);
    const cave=store.get(CHAPTER_CAVERN_KEY), yard=store.get(CHAPTER_GARDEN_KEY), court=store.get(CHAPTER_CASTLE_KEY);
    let next:ChapterEditionSnapshot|undefined, fault:unknown;
    court.onsuccess=()=>{
      try {
        const before=openEdition(ordinary.result,auxiliary.result,cave.result,yard.result,court.result);
        const {cavern,garden,castle}=before, otherDust=cavernDust(cavern)+gardenDust(garden)+castleDust(castle);
        next=before;
        if(!command&&!stageCut)return;
        const c=before.campaign,l=before.continuation;
        if(c.revision!==revision)throw Error("四关档已在另一页面变化，请重新读取后继续。");
        if(c.revision>=Number.MAX_SAFE_INTEGER)throw Error("存档版本超限，不会覆盖当前对局。");
        if((masteryQaMode()||import.meta.env?.DEV&&import.meta.env?.MODE==="test")&&stageCut){
          if(cutScope==="forest-active"){
            if(!masteryQaMode()||command||!l.current||!forestInProgress(l)||
                cavernInProgress(cavern)||gardenInProgress(garden)||castleInProgress(castle))
              throw Error("当前没有合法活动的森林接续。");
            const cut=stageCut(l.current,c.revision);
            if(!cut)throw Error("森林接续的星轨裁剪确认已过期。");
            const campaign={...c,revision:c.revision+1};
            const continuation=decodeForestLedger(campaign,applyForestAction(c,l,{kind:"save-forest",run:cut},decodeV2),decodeV2,otherDust);
            store.put(campaign,"campaign");
            store.put(continuation,CHAPTER_FOREST_KEY);
            next={campaign,continuation,cavern,garden,castle};
            return;
          }
          if(cutScope!=="ordinary"){
            if(!masteryQaMode()||command||forestInProgress(l))throw Error("无合法活动接续。");
            const host=cutScope==="cavern-active"?"cavern":cutScope==="garden-active"?"garden":"castle";
            const ledger=before[host];
            if(!ledger.current||(host==="cavern"?(!cavernInProgress(cavern)||gardenInProgress(garden)||castleInProgress(castle)):
              host==="garden"?(!gardenInProgress(garden)||cavernInProgress(cavern)||castleInProgress(castle)):
                (!castleInProgress(castle)||cavernInProgress(cavern)||gardenInProgress(garden))))
              throw Error("无合法活动接续。");
            const cut=stageCut(ledger.current,c.revision);
            if(!cut)throw Error("无尽星轨裁剪确认已过期。");
            const campaign={...c,revision:c.revision+1};
            if(host==="cavern"){
              const updated=decodeCavernLedger(campaign,applyCavernAction(c,cavern,{kind:"save-cavern",run:cut},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
              store.put(updated,CHAPTER_CAVERN_KEY);next={...before,campaign,cavern:updated};
            }else if(host==="garden"){
              const updated=decodeGardenLedger(campaign,applyGardenAction(c,garden,{kind:"save-garden",run:cut},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
              store.put(updated,CHAPTER_GARDEN_KEY);next={...before,campaign,garden:updated};
            }else{
              const updated=decodeCastleLedger(campaign,applyCastleAction(c,castle,{kind:"save-castle",run:cut},decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
              store.put(updated,CHAPTER_CASTLE_KEY);next={...before,campaign,castle:updated};
            }
            store.put(campaign,"campaign");return;
          }
          if(command||!c.current||forestInProgress(l)||cavernInProgress(cavern)||gardenInProgress(garden)||castleInProgress(castle))
            throw Error("当前对局不能确认星轨裁剪。");
          const cut=stageCut(c.current,c.revision);
          if(!cut)throw Error("星轨裁剪确认已过期。");
          const campaign=nextChapterSlot(c,c.revision,{kind:"save",run:cut},"chapters-v2");
          delete campaign.backup;
          if(c.backup)campaign.backup=c.backup.recordId===cut.recordId?campaign.current:c.backup;
          const changed=transitionForestWithCampaign(c,campaign,l,"save");
          const continuation=changed===l?l:decodeForestLedger(campaign,changed,decodeV2,otherDust);
          store.put(campaign,"campaign");
          store.put(continuation,CHAPTER_FOREST_KEY);
          next={campaign,continuation,cavern,garden,castle};
          return;
        }
        if(!command)return;
        if(command.kind==="abandon-chapter"){
          next=abandonChapterEdition(before,revision!,command);
          store.put(next.campaign,"campaign");
          store.put(next.continuation,CHAPTER_FOREST_KEY);store.put(next.cavern,CHAPTER_CAVERN_KEY);
          store.put(next.garden,CHAPTER_GARDEN_KEY);store.put(next.castle,CHAPTER_CASTLE_KEY);
          return;
        }
        if(command.kind==="buy-chapter-q"||command.kind==="buy-chapter-skill"){
          if(forestInProgress(l)||cavernInProgress(cavern)||gardenInProgress(garden)||castleInProgress(castle))
            throw Error("先继续或结束当前接续，再强化有限局招式。");
          const current=c.current, run=decodeV2(structuredClone(command.run));
          const sameExisting=!!current&&current.forestedCombat?.advanced===run.forestedCombat?.advanced&&
            [0,1,2].every(i=>current.player.skills[i]===run.player.skills[i]&&
              current.player.skillLevels[current.player.skills[i]]===run.player.skillLevels[run.player.skills[i]]);
          const purchaseInput=structuredClone(run);
          const bought=sameExisting&&(command.kind==="buy-chapter-q"?buyChapterQ(run,command.quote):buyChapterSkill(run,command.quote));
          if(!bought)
            throw Error("招式报价已变更、条件不符或余额不足。");
          const campaign=nextChapterSlot(c,c.revision,{kind:"save",run},"chapters-v2",undefined,purchaseInput);
          if(c.backup?.recordId===run.recordId)campaign.backup=campaign.current;
          else if(c.backup)campaign.backup=c.backup;
          else delete campaign.backup;
          next={...before,campaign};
          store.put(campaign,"campaign");
          return;
        }
        if(command.kind==="reroll-chapter"||command.kind==="chapter-shop"){
          next=changeChapterOption(before,command,otherDust);
          store.put(next.campaign,"campaign");
          if(next.continuation!==l)store.put(next.continuation,CHAPTER_FOREST_KEY);
          if(next.cavern!==cavern)store.put(next.cavern,CHAPTER_CAVERN_KEY);
          if(next.garden!==garden)store.put(next.garden,CHAPTER_GARDEN_KEY);
          if(next.castle!==castle)store.put(next.castle,CHAPTER_CASTLE_KEY);
          return;
        }
        const castleCommand=command.kind==="continue-castle"||command.kind==="save-castle"||command.kind==="settle-castle";
        if(castleCommand){
          if(forestInProgress(l)||cavernInProgress(cavern)||gardenInProgress(garden))throw Error("先完成正在进行的其他接续。");
          const campaign={...c,revision:c.revision+1};
          const updated=decodeCastleLedger(campaign,applyCastleAction(c,castle,command,decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
          store.put(campaign,"campaign");
          store.put(updated,CHAPTER_CASTLE_KEY);
          next={campaign,continuation:l,cavern,garden,castle:updated};
          return;
        }
        if(castleInProgress(castle))throw Error("先继续或正常结束正在进行的城堡无尽。");
        const gardenCommand=command.kind==="continue-garden"||command.kind==="save-garden"||command.kind==="settle-garden";
        if(gardenCommand){
          if(forestInProgress(l)||cavernInProgress(cavern))throw Error("先完成正在进行的其他接续。");
          const campaign={...c,revision:c.revision+1};
          const updated=decodeGardenLedger(campaign,applyGardenAction(c,garden,command,decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
          store.put(campaign,"campaign");
          store.put(updated,CHAPTER_GARDEN_KEY);
          next={campaign,continuation:l,cavern,garden:updated,castle};
          return;
        }
        if(gardenInProgress(garden))throw Error("先继续或正常结束正在进行的庭院无尽。");
        const caveCommand=command.kind==="continue-cavern"||command.kind==="save-cavern"||command.kind==="settle-cavern";
        if(caveCommand){
          if(forestInProgress(l))throw Error("先完成正在进行的森林接续。");
          const campaign={...c,revision:c.revision+1};
          const updated=decodeCavernLedger(campaign,applyCavernAction(c,cavern,command,decodeV2,advancesRecurringClaim),decodeV2,advancesRecurringClaim);
          store.put(campaign,"campaign");
          store.put(updated,CHAPTER_CAVERN_KEY);
          next={campaign,continuation:l,cavern:updated,garden,castle};
          return;
        }
        if(cavernInProgress(cavern))throw Error("先继续或正常结束正在进行的洞窟无尽。");
        if(command.kind==="train-forest-talent"||command.kind==="reset-forest-talents"||command.kind==="reroll-forest"){
          const updated=changeChapterForestGrowth(before,command,otherDust);
          if(updated===before)return;
          next={...updated,cavern,garden,castle};
          store.put(next.campaign,"campaign");
          store.put(next.continuation,CHAPTER_FOREST_KEY);
        }else if(command.kind==="continue-forest"||command.kind==="save-forest"||command.kind==="settle-forest"){
          // Advance the original revision to serialize cross-tab actions without changing its actual frames/results.
          const campaign={...c,revision:c.revision+1};
          const continuation=decodeForestLedger(campaign,applyForestAction(c,l,command,decodeV2),decodeV2,otherDust);
          store.put(campaign,"campaign");
          store.put(continuation,CHAPTER_FOREST_KEY);
          next={campaign,continuation,cavern,garden,castle};
        }else{
          const campaign=nextChapterSlot(c,c.revision,command,"chapters-v2",l.talents);
          if(campaign===c)return;
          const changed=transitionForestWithCampaign(c,campaign,l,command.kind);
          const continuation=changed===l?l:decodeForestLedger(campaign,changed,decodeV2,otherDust);
          store.put(campaign,"campaign");
          store.put(continuation,CHAPTER_FOREST_KEY);
          const caveUpdate=observeCavernCampaign(c,campaign,cavern,command.kind);
          if(caveUpdate!==cavern&&(cave.result!==undefined||(caveUpdate.enrolled!==undefined||caveUpdate.fresh!==undefined)))
            store.put(decodeCavernLedger(campaign,caveUpdate,decodeV2,advancesRecurringClaim),CHAPTER_CAVERN_KEY);
          const gardenUpdate=observeGardenCampaign(c,campaign,garden,command.kind);
          if(gardenUpdate!==garden&&(yard.result!==undefined||(gardenUpdate.enrolled!==undefined||gardenUpdate.fresh!==undefined)))
            store.put(decodeGardenLedger(campaign,gardenUpdate,decodeV2,advancesRecurringClaim),CHAPTER_GARDEN_KEY);
          const castleUpdate=observeCastleCampaign(c,campaign,castle,command.kind);
          if(castleUpdate!==castle&&(court.result!==undefined||(castleUpdate.enrolled!==undefined||castleUpdate.fresh!==undefined)))
            store.put(decodeCastleLedger(campaign,castleUpdate,decodeV2,advancesRecurringClaim),CHAPTER_CASTLE_KEY);
          next={campaign,continuation,cavern:caveUpdate,garden:gardenUpdate,castle:castleUpdate};
        }
      } catch(e){fault=e;tx.abort();}
    };
    tx.oncomplete=()=>{
      if(!next){reject(Error("森林接续事务未完成。"));return;}
      resolve(next);
      if(import.meta.env?.VITE_ROGUELAB_TOY==="1" && command && next.campaign.revision!==revision){
        const kind=command.kind;
        if(kind.startsWith("save")||kind.startsWith("settle")||kind==="abandon-chapter"){
          const run="run" in command?command.run:undefined;
          const endless=kind.startsWith("settle")&&run&&(kind!=="settle"||run.mode==="endless");
          window.dispatchEvent(new CustomEvent("roguelab-toy-checkpoint",{detail:{
            score:endless?{wave:run.wave?.number,kills:run.stats.kills}:undefined
          }}));
        }
      }
    };
    tx.onabort=()=>reject(fault??Error("森林接续事务失败，未写入存档。"));
  });
}


/** Toy only: all five related ledgers validate together before any write. */
export async function restoreToyChapter(expectedRevision:number,input:unknown) {
  if(import.meta.env?.VITE_ROGUELAB_TOY!=="1")throw Error("非 Toy 版本。");
  const data=input as ChapterEditionSnapshot;
  if(!data?.campaign||!data.continuation||!data.cavern||!data.garden||!data.castle)throw Error("云档缺少必要账本。");
  const checked=openEdition(data.campaign,data.continuation,data.cavern,data.garden,data.castle);
  const db=await database("chapters-v2");
  await new Promise<void>((ok,fail)=>{
    const tx=db.transaction("chapters","readwrite"),st=tx.objectStore("chapters"),r=st.get("campaign");
    r.onsuccess=()=>{
      if((r.result?.revision??0)!==expectedRevision){tx.abort();return;}
      for(const [key,item] of [["campaign",checked.campaign],[CHAPTER_FOREST_KEY,checked.continuation],[CHAPTER_CAVERN_KEY,checked.cavern],[CHAPTER_GARDEN_KEY,checked.garden],[CHAPTER_CASTLE_KEY,checked.castle]] as const)st.put(item,key);
    };
    tx.oncomplete=()=>ok();tx.onerror=tx.onabort=()=>fail(Error("本机进度已改变或存储不可用；未覆盖本机存档。"));
  });
}
