import {appendFreshEndlessReceipt,checkFreshEndlessReceipts,type FreshEndlessReceipt} from "./chapterFreshEndlessPayment";
import {completeChapterEdition,keepsChapterPurchasedSkills} from "../core/chapterEdition";
import {keepsPrivateStarCut} from "../core/forestGrowthState";
import { chapterBest, chapterRecordId, chapterResult } from "../core/chapterProgress";
import { chapterTerminal, isChapterHero, isRoleEndlessTrialPair, isRoleEndlessW30Pair, roleEndlessTrialConfig, roleEndlessEnrollment, roleEndlessTrialHost, PAID_ROLE_ENDLESS_W30, PAID_ROLE_ENDLESS_UNIFIED, ROLE_ENDLESS_MAX_WAVE, CROSS_25_FENCES, CROSS_CHAPTER_FENCE, PRIVATE_CHAPTER_FENCE_AFTER, recurringChapter, type ChapterRoundMode, type ChapterCrossStop } from "../core/chapterRules";
import { keepsChapterRerolls, sameChapterTalentRanks } from "../core/chapterForestTalents";
import type { Run } from "../core/types";
import type { ChapterSlot } from "./expeditionStorage";

type Host = "cavern"|"garden"|"castle";
type CapReason = "wave35"|"wave70";
export type PaidChapterAction<H extends Host> = {kind:`continue-${H}`} | {kind:`save-${H}`;run:Run}|{kind:`settle-${H}`;run:Run};
type Baseline = {id:string; kills:number; bosses:4};
type StandardPayment = {id:string; reason:"death"|"victory"; kills:number; bosses:number; starGain:number; dust:number};
type Receipt<C extends CapReason> = {id:string; reason:"death"|"wave24"|"wave25"|"wave30"|"ordinal-limit"|C; kills:number; bosses:number; deltaKills:number; deltaBosses:number; dust:number};
export interface PaidChapterLedger<C extends CapReason = "wave70"> {version:2; enrolled?:string; baseline?:Baseline; current?:Run; standard:StandardPayment[]; receipts:Receipt<C>[]; fresh?:FreshEndlessReceipt[]}
const emptyPaidChapterLedger = <C extends CapReason>():PaidChapterLedger<C>=>({version:2,standard:[],receipts:[]});
type Decode = (v:unknown)=>Run;
type Advances = (previous:Run,next:Run)=>boolean;
const uint = (n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=1e12;
/** Both map scores take one floor after their multiplier. */
export const paidChapterDust = (l:PaidChapterLedger<CapReason>)=>[...l.standard,...l.receipts,...(l.fresh??[])].reduce((a,b)=>a+b.dust,0);
// Only the paid-ledger owner may settle this existing development fence.
export const paidChapterTerminal = (s:Run) => chapterTerminal(s) ||
  (s.mode==="endless"&&s.character!=="ranger"&&s.victoryClaimed===true&&
   s.chapterFence===CROSS_CHAPTER_FENCE&&s.wave?.number===PRIVATE_CHAPTER_FENCE_AFTER);
export const paidChapterInProgress = (l:PaidChapterLedger<CapReason>)=>!!l.current&&!hasReceipt(l,l.enrolled);
const tally = (s:Run)=>uint(s.stats.kills)&&uint(s.stats.bosses)&&s.stats.kills>=s.stats.bosses;
const keys = (v:unknown,expected:string)=>!!v&&typeof v==="object"&&Object.keys(v).sort().join(",")===expected;
const frame = (c:ChapterSlot,l:PaidChapterLedger<CapReason>)=>c.current?.recordId===l.enrolled?c.current:undefined;
const hasReceipt = (l:PaidChapterLedger<CapReason>,id:string|undefined)=>l.receipts.some(x=>x.id===id);
type PaidChapterPolicy<H extends Host,C extends CapReason> = {host:H;label:string;mode:ChapterRoundMode;stop:ChapterCrossStop;
  cap:{reason:C;bosses:number};factor:readonly [number,number];
  additionalQualification?:(s:Run)=>boolean};
export function paidChapterRules<H extends Host,C extends CapReason>({host,label,mode,stop,cap,factor,additionalQualification}:PaidChapterPolicy<H,C>){
  const fail = ():never=>{throw Error(label+"同局接续不属于当前已结算远征，或已终止。");};
  const mapScore = (kills:number,bosses:number)=>Math.floor((kills+192*bosses)*factor[0]/factor[1]);
  const eligibleHero=(hero:unknown)=>hero==="ranger"||isChapterHero(hero)&&(completeChapterEdition()||roleEndlessTrialConfig()!==undefined);
  const exact = (s:Run|undefined):s is Run=>!!s&&s.environment?.mapId===host&&eligibleHero(s.character)&&s.mode==="standard";
  const earned = (s:Run|undefined):s is Run=>exact(s)&&tally(s)&&chapterResult(s)?.stars===3&&s.stats.bosses===4&&
    s.bossIndex===4&&s.journey?.bossMask===15&&s.journey.paidKills===0&&s.journey.paidBosses===0&&
    s.wave?.boss===true&&!s.enemies.some(e=>e.bossOrdinal!==undefined&&e.hp>0)&&
      (additionalQualification?.(s)??true);
  const reason = (r:Run):Receipt<C>["reason"]|undefined=>r.chapterFence===stop?cap.reason:r.phase==="dead"?"death":
    roleEndlessTrialHost(r)===host&&r.chapterFence===CROSS_25_FENCES[host]?"wave25":
    r.chapterRoleEndlessTrial===PAID_ROLE_ENDLESS_UNIFIED&&roleEndlessTrialHost(r)===host&&r.chapterFence!==undefined&&r.chapterFence===recurringChapter(r)?.stop?"ordinal-limit":
    r.chapterRoleEndlessTrial===PAID_ROLE_ENDLESS_W30&&roleEndlessTrialHost(r)===host&&r.chapterFence!==undefined&&r.chapterFence===recurringChapter(r)?.stop?"wave30":
    r.chapterFence===CROSS_CHAPTER_FENCE&&paidChapterTerminal(r)?"wave24":undefined;
  const sameWin = (s:Run,c:ChapterSlot)=>c.progress.results.some(r=>r.id===s.recordId&&r.chapter===host&&r.hero===s.character&&
    r.mode==="standard"&&r.stars===3&&r.bosses===4&&r.deaths===0&&r.seconds===s.time);

  function canJoin(c:ChapterSlot|undefined,l:PaidChapterLedger<C>|undefined){
    if(!c||!l||l.current||!l.baseline||hasReceipt(l,l.enrolled))return false;
    const s=frame(c,l),p=l.standard.find(x=>x.id===l.enrolled);
    return earned(s)&&sameWin(s,c)&&p?.reason==="victory"&&p.kills===l.baseline.kills&&p.bosses===l.baseline.bosses;
  }

  function follows(s:Run,r:Run,previous:Run,advance:Advances){
    // On cold read the previous frame can be the standard result. The new edition
    // nevertheless admits only the same transaction-issued enrollment as an atomic join.
    if(completeChapterEdition()&&r.chapterRoleEndlessTrial!==roleEndlessEnrollment(host,s.character))return false;
    const modeMatches=s.character==="ranger"?recurringChapter(r)?.host===host:
      r.chapterRoleEndlessTrial!==undefined?roleEndlessTrialHost(r)===host:
      r.mode==="endless"&&r.environment?.mapId===host&&r.chapterRoundMode===undefined&&
      r.wave!==undefined&&r.wave.number<=PRIVATE_CHAPTER_FENCE_AFTER;
    return keepsChapterPurchasedSkills(previous,r)&&tally(r)&&modeMatches&&(previous.mode==="standard"||previous.chapterRoleEndlessTrial===r.chapterRoleEndlessTrial)&&r.character===s.character&&r.recordId===s.recordId&&r.seed===s.seed&&r.ruleset===s.ruleset&&
      r.chapterTerrain04===s.chapterTerrain04&&r.chapterQa===s.chapterQa&&r.chapterCardPool===s.chapterCardPool&&r.chapterImpactTrial===s.chapterImpactTrial&&r.chapterEdition===s.chapterEdition&&r.victoryClaimed===true&&
      r.journey?.bossMask===s.journey!.bossMask&&r.journey!.paidKills===0&&r.journey!.paidBosses===0&&
      sameChapterTalentRanks(s.journey!.ranks,r.journey!.ranks)&&keepsChapterRerolls(previous,r)&&
      r.time+1e-7>=previous.time&&r.nextId>=previous.nextId&&r.wave!.number>=previous.wave!.number&&
      r.stats.kills>=previous.stats.kills&&r.stats.bosses>=previous.stats.bosses&&r.bossIndex>=previous.bossIndex&&
      (r.revival?.deaths??0)>=(previous.revival?.deaths??0)&&r.phase!=="victory"&&
      (r.phase!=="dead"||(r.player.hp===0&&(r.revival?.deaths??0)>0))&&advance(previous,r);
  }

  function decodeLedger(c:ChapterSlot,v:unknown,decode:Decode,advance:Advances):PaidChapterLedger<C>{
    if(v===undefined){checkFreshEndlessReceipts(c,host,undefined,mapScore);return emptyPaidChapterLedger<C>();}
    const l=v as PaidChapterLedger<C>;
    if(!l||l.version!==2||!Object.keys(l).every(k=>["version","enrolled","baseline","current","standard","receipts","fresh"].includes(k))||
      ("enrolled" in l&&!chapterRecordId(l.enrolled))||("baseline" in l&&!l.baseline)||("current" in l&&!l.current)||
      !Array.isArray(l.standard)||l.standard.length>1000||!Array.isArray(l.receipts)||l.receipts.length>1000)fail();
    const history=new Map(c.progress.results.map((r,i)=>[r.id,{r,i}]));
    const seen=new Set<string>(),paid=new Map<string,StandardPayment>();
    for(const p of l.standard){
      if(!keys(p,"bosses,dust,id,kills,reason,starGain")||!chapterRecordId(p.id)||paid.has(p.id)||
        !uint(p.kills)||!uint(p.bosses)||p.bosses>4||p.kills<p.bosses)fail();
      const row=history.get(p.id);
      if(!row||row.r.chapter!==host||!eligibleHero(row.r.hero)||row.r.mode!=="standard"||row.r.bosses!==p.bosses||
        p.reason!==(row.r.victory?"victory":"death"))return fail();
      const best=chapterBest({...c.progress,results:c.progress.results.slice(0,row.i)},host);
      const stars=Math.max(0,row.r.stars-best);
      if(p.starGain!==stars||p.dust!==mapScore(p.kills,p.bosses)+90*stars+(row.r.victory?45:0))fail();
      paid.set(p.id,p);
    }
    for(const q of l.receipts){
      if(!keys(q,"bosses,deltaBosses,deltaKills,dust,id,kills,reason")||!chapterRecordId(q.id)||seen.has(q.id)||
        !uint(q.kills)||!uint(q.bosses)||!uint(q.deltaKills)||!uint(q.deltaBosses)||
        q.kills<q.bosses||q.deltaKills<q.deltaBosses||
        (q.reason===cap.reason?q.bosses!==cap.bosses||history.get(q.id)?.r.hero!=="ranger":
          q.reason==="wave24"?q.bosses!==4||history.get(q.id)?.r.hero==="ranger":
          q.reason==="wave25"?q.bosses!==5||!isRoleEndlessTrialPair(host,history.get(q.id)?.r.hero):
          q.reason==="ordinal-limit"?q.bosses!==ROLE_ENDLESS_MAX_WAVE/5:
          q.reason==="wave30"?q.bosses!==6||!isRoleEndlessW30Pair(host,history.get(q.id)?.r.hero):q.reason!=="death"))fail();
      const base=paid.get(q.id);
      if(!base||history.get(q.id)?.r.stars!==3||q.deltaKills!==q.kills-base.kills||
        q.deltaBosses!==q.bosses-base.bosses||q.dust!==mapScore(q.deltaKills,q.deltaBosses))fail();
      seen.add(q.id);
    }
    checkFreshEndlessReceipts(c,host,l.fresh,mapScore);
    const s=frame(c,l),b=l.baseline,p=s?.recordId?paid.get(s.recordId):undefined;
    if(l.enrolled&&!exact(s))fail();
    // Once an enrolled standard terminal is in campaign history, its simultaneous payment is mandatory, even if zero.
    if(s&&l.enrolled&&history.has(l.enrolled)&&(!p||!tally(s)||p.kills!==s.stats.kills||p.bosses!==s.stats.bosses))fail();
    if(b&&(!keys(b,"bosses,id,kills")||!earned(s)||!sameWin(s,c)||b.id!==l.enrolled||b.bosses!==4||
      b.kills!==s.stats.kills||!p||p.kills!==b.kills||p.bosses!==b.bosses))fail();
    const r=l.current?decode(l.current):undefined,q=l.receipts.find(x=>x.id===l.enrolled);
    if(r&&(!s||!b||!follows(s,r,s,advance)||!!q!==!!paidChapterTerminal(r)))fail();
    if(q&&(!r||q.reason!==reason(r)||q.kills!==r.stats.kills||q.bosses!==r.stats.bosses||q.deltaKills!==r.stats.kills-b!.kills))fail();
    return {...structuredClone(l),...(r?{current:r}:{})};
  }

  /** Eligibility exists only for the actual new start/settle pair, never a historical result or recovered backup. */
  function observeCampaign(c:ChapterSlot,next:ChapterSlot,l:PaidChapterLedger<C>,kind:string):PaidChapterLedger<C>{
    if(c===next)return l;
    const s=next.current;
    const fresh=appendFreshEndlessReceipt(c,next,host,l.fresh,mapScore,kind);
    if(fresh)return {...l,fresh};
    if(kind==="start"||kind==="restore-backup")
      return {version:2,standard:l.standard,receipts:l.receipts,...(l.fresh?{fresh:l.fresh}:{}),...(kind==="start"&&exact(s)?{enrolled:s.recordId!}:{})};
    if(kind==="settle"&&exact(s)&&s.recordId===l.enrolled&&!l.standard.some(r=>r.id===s.recordId)){
      const row=chapterResult(s);
      if(!row||!tally(s)||s.stats.bosses>4||(row.victory?s.phase!=="victory":s.phase!=="dead"||s.player.hp!==0||row.deaths<1)||
        !next.progress.results.some(r=>r.id===row.id)||c.progress.results.some(r=>r.id===row.id))return fail();
      const {kills,bosses}=s.stats,starGain=Math.max(0,row.stars-chapterBest(c.progress,host));
      const payment:StandardPayment={id:row.id,reason:row.victory?"victory":"death",kills,bosses,starGain,
        dust:mapScore(kills,bosses)+90*starGain+(row.victory?45:0)};
      const updated={...l,standard:[...l.standard,payment]};
      return earned(s)&&sameWin(s,next)?{...updated,baseline:{id:payment.id,kills,bosses:4}}:updated;
    }
    return l;
  }

  /** No caller snapshot or payout amount can authorize the standard→endless boundary. */
  function applyAction(c:ChapterSlot,l:PaidChapterLedger<C>,command:PaidChapterAction<H>,decode:Decode,advance:Advances):PaidChapterLedger<C>{
    const s=frame(c,l),b=l.baseline;
    const paid=l.standard.find(r=>r.id===l.enrolled);
    if(!earned(s)||!sameWin(s,c)||!b||!paid||paid.kills!==b.kills||paid.bosses!==b.bosses||
      paid.reason!=="victory"||hasReceipt(l,l.enrolled))return fail();
    if(command.kind===`continue-${host}`){
      if(l.current)return fail();
      const r=structuredClone(s);
      r.mode="endless";
      r.phase="playing";
      const trial=roleEndlessEnrollment(host,s.character);
      if(trial)r.chapterRoleEndlessTrial=trial;
      else if(s.character==="ranger")r.chapterRoundMode=mode;
      r.player.hp=r.player.maxHp;
      // Chapter ledger is the payment authority; never couple the World to the legacy Journey paid counters.
      return {...l,current:decode(r)};
    }
    if(!l.current)return fail();
    if(!("run" in command))return fail();
    const r=decode(command.run);
    if(!keepsPrivateStarCut(l.current,r)||!follows(s,r,l.current,advance)||(command.kind===`settle-${host}`)!==!!paidChapterTerminal(r))return fail();
    if(command.kind===`save-${host}`)return {...l,current:r};
    const terminal=reason(r);
    if(!terminal)return fail();
    const {kills,bosses}=r.stats;
    return {...l,current:r,receipts:[...l.receipts,{id:b.id,reason:terminal,kills,bosses,
      deltaKills:kills-paid.kills,deltaBosses:bosses-paid.bosses,dust:mapScore(kills-paid.kills,bosses-paid.bosses)}]};
  }
  return {canJoin,decodeLedger,observeCampaign,applyAction,emptyLedger:emptyPaidChapterLedger<C>};
}
