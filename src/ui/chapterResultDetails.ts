import {chapterPreview} from "../core/chapterEdition";
import {equippedWeaponRank} from "../core/forestRewards";
import {forestGrowth} from "../core/forestGrowthState";
import {FOREST_CARDS,FOREST_WEAPONS} from "../data/cards/starlight";
import {forestCharacter} from "../data/characters";
import {WEAPONS} from "../data/weapons";
import { chapterAvailable, chapterBest, chapterResult, type ChapterResult } from "../core/chapterProgress";
import { PRIVATE_CHAPTERS, isChapterId, isChapterHero, paidRoleStageLimit, ROLE_ENDLESS_MAX_WAVE, recurringCapForStop, type ChapterHero, type ChapterId } from "../core/chapterRules";
import type { Run } from "../core/types";
import { mapDefinition } from "../data/maps";
import { canJoinForest, forestInProgress, type ForestLedger } from "../services/chapterForestContinuation";
import { canJoinCavern, cavernInProgress, type CavernLedger } from "../services/chapterCavernContinuation";
import { canJoinGarden, gardenInProgress, type GardenLedger } from "../services/chapterGardenContinuation";
import { canJoinCastle, castleInProgress, type CastleLedger } from "../services/chapterCastleContinuation";
import { paidChapterTerminal } from "../services/chapterPaidContinuation";
import type { ChapterSlot } from "../services/expeditionStorage";

type EarnedStar={key:"survival"|"bosses"|"deaths";label:string;earned:boolean;reason:string};
type Unlock={key:"next"|"endless"|"continue"|"cavern-continue"|"garden-continue"|"castle-continue";label:string;detail:string};
export type ChapterResultDetails={
  recordId:string;chapter:ChapterId;headline:string;detail:string;
  stars:number;previousBest:number;best:number;conditions:EarnedStar[];unlocks:Unlock[];
  hero:ChapterHero;outcome:"victory"|"complete"|"defeat";seconds:number;
  totals:{kills?:number;damage?:number;gold?:number;dust?:number;bosses:number;deaths:number};
  finalBuild?:{cards:{label:string;layers:number}[];weapons:{label:string;tier:number;active:boolean}[]};
};

/** Explanations for an already recorded result; the stored star total owns the award. */
export function chapterStarReasons(row:ChapterResult):EarnedStar[] {
  if(row.mode!=="standard")return [];
  const clear=row.victory, noDeaths=row.deaths===0;
  const noClear="未完成第20波，额外条件不计星。";
  return [
    {key:"survival",label:"坚持到第20波结束",earned:clear,
      reason:clear?"已完成第20波。":"远征已结束，未完成第20波。"},
    {key:"bosses",label:"击败全部4名首领",earned:clear&&row.bosses>=4,
      reason:"本局计入 "+row.bosses+" 名首领。"+(clear?"":noClear)},
    {key:"deaths",label:"整局零死亡",earned:clear&&noDeaths,
      reason:(noDeaths?"本局没有死亡。":"本局死亡 "+row.deaths+" 次，复活也计入。")+(clear?"":noClear)},
  ];
}

const sameResult=(a:ChapterResult,b:ChapterResult)=>a.id===b.id&&a.mode===b.mode&&a.chapter===b.chapter&&
  a.hero===b.hero&&a.victory===b.victory&&a.supportedStop===b.supportedStop&&a.stars===b.stars&&a.bosses===b.bosses&&
  a.deaths===b.deaths&&Math.abs(a.seconds-b.seconds)<=1e-6;
type CavernResultSource=Readonly<{ledger:CavernLedger|undefined;carrying?:boolean}>;
type GardenResultSource=Readonly<{ledger:GardenLedger|undefined;carrying?:boolean}>;

const continuationStage=(host:"cavern"|"garden"|"castle",run:Run|undefined)=>{
  const limit=paidRoleStageLimit(host,run);
  return limit===ROLE_ENDLESS_MAX_WAVE?"连续无尽。":"第"+limit+"波止。";
};

type CastleResultSource=Readonly<{ledger:CastleLedger|undefined;carrying?:boolean}>;

// W24 settlement belongs only to the paid lane. The public campaign
// result table does not adopt this local stage fence as a new finish type.
function paidOutcome(run:Run|undefined,receipt:{id:string;reason:string;kills:number;bosses:number}|undefined):ChapterResult|undefined {
  if(!run)return;
  const ordinary=chapterResult(run);
  if(ordinary)return ordinary;
  const chapter=run.environment?.mapId;
  if(receipt?.reason!=="wave24"||receipt.id!==run.recordId||receipt.kills!==run.stats.kills||
    receipt.bosses!==run.stats.bosses||!paidChapterTerminal(run)||!isChapterId(chapter)||!isChapterHero(run.character))return;
  return {id:receipt.id,chapter,hero:run.character,mode:"endless",victory:false,stars:0,
    bosses:run.stats.bosses,deaths:run.revival?.deaths??0,seconds:run.time};
}

/** A confirmed current World result or the latest camp record, never an in-progress preview. */
export function chapterResultDetails(
  slot:ChapterSlot|undefined, ledger:ForestLedger|undefined, run?:Run, carrying=false, cave?:CavernResultSource, garden?:GardenResultSource, castle?:CastleResultSource,
):ChapterResultDetails|undefined {
  if(!slot)return;
  const {progress}=slot;
  const liveReceipt=cave?.carrying?cave.ledger?.receipts.find(x=>x.id===run?.recordId):
    garden?.carrying?garden.ledger?.receipts.find(x=>x.id===run?.recordId):
    castle?.carrying?castle.ledger?.receipts.find(x=>x.id===run?.recordId):undefined;
  const runningRow=run?paidOutcome(run,liveReceipt):undefined;
  if(run&&!runningRow)return;
  const index=runningRow?progress.results.findIndex(x=>x.id===runningRow.id):progress.results.length-1;
  const row=progress.results[index];
  if(!row)return;
  const continued=ledger?.current?.recordId===row.id&&ledger.current.phase==="dead"&&ledger.endless.some(x=>x.id===row.id);
  const forestContinuation=run?carrying&&continued:continued;
  const caveLedger=cave?.ledger,caveCurrent=caveLedger?.current;
  const caveReceipt=row.chapter==="cavern"&&caveCurrent?.recordId===row.id?caveLedger?.receipts.find(x=>x.id===row.id):undefined;
  const caveTerminal=caveReceipt&&caveCurrent?paidOutcome(caveCurrent,caveReceipt):undefined;
  const caveContinuation=!!caveTerminal&&(run?cave?.carrying===true:true);
  const gardenLedger=garden?.ledger,gardenCurrent=gardenLedger?.current;
  const gardenReceipt=row.chapter==="garden"&&gardenCurrent?.recordId===row.id?gardenLedger?.receipts.find(x=>x.id===row.id):undefined;
  const gardenTerminal=gardenReceipt&&gardenCurrent?paidOutcome(gardenCurrent,gardenReceipt):undefined;
  const gardenContinuation=!!gardenTerminal&&(run?garden?.carrying===true:true);
  const castleLedger=castle?.ledger,castleCurrent=castleLedger?.current;
  const castleReceipt=row.chapter==="castle"&&castleCurrent?.recordId===row.id?castleLedger?.receipts.find(x=>x.id===row.id):undefined;
  const castleTerminal=castleReceipt&&castleCurrent?paidOutcome(castleCurrent,castleReceipt):undefined;
  const castleContinuation=!!castleTerminal&&(run?castle?.carrying===true:true);
  const isContinuation=forestContinuation||caveContinuation||gardenContinuation||castleContinuation;
  if(runningRow){
    if(castle?.carrying){
      if(carrying||cave?.carrying||garden?.carrying||!castleContinuation||!castleTerminal||!sameResult(runningRow,castleTerminal))return;
    }else if(garden?.carrying){
      if(carrying||cave?.carrying||!gardenContinuation||!gardenTerminal||!sameResult(runningRow,gardenTerminal))return;
    }else if(cave?.carrying){
      if(carrying||!caveContinuation||!caveTerminal||!sameResult(runningRow,caveTerminal))return;
    }else if(carrying){
      if(runningRow.mode!=="endless"||!forestContinuation||runningRow.seconds!==ledger!.current!.time)return;
    }else if(!sameResult(row,runningRow))return;
  }
  const old={...progress,results:progress.results.slice(0,index)};
  const after={...progress,results:progress.results.slice(0,index+1)};
  const previousBest=chapterBest(isContinuation?after:old,row.chapter),best=chapterBest(progress,row.chapter);
  const following=PRIVATE_CHAPTERS[PRIVATE_CHAPTERS.indexOf(row.chapter)+1];
  const unlock=(map:ChapterId,mode:"standard"|"endless",text:string)=>{
    if(!chapterAvailable(progress,map,mode))return text;
    if(chapterPreview()&&(mode==="endless"?chapterBest(progress,map)<3:PRIVATE_CHAPTERS.indexOf(map)>0&&chapterBest(progress,PRIVATE_CHAPTERS[PRIVATE_CHAPTERS.indexOf(map)-1])<1))
      return "开发版已开放；尚未取得正式解锁所需星级。";
    if(!isContinuation&&!chapterAvailable(old,map,mode)&&chapterAvailable(after,map,mode))return "本局解锁，回营可选。";
    return "已解锁，回营可选。";
  };
  const unlocks:Unlock[]=[
    {key:"next",label:following?"下一关："+mapDefinition(following).name:"下一关",
      detail:following?unlock(following,"standard","未解锁：本关历史最高需至少1星。"):"这是目前最后一关。"},
    {key:"endless",label:"本关无尽",detail:unlock(row.chapter,"endless","未解锁：本关历史最高需3星。")},
  ];
  if(row.chapter==="forest"){
    const eligible=slot.current?.recordId===row.id&&ledger?.eligible===row.id;
    const joined=eligible&&canJoinForest(slot,ledger);
    const active=eligible&&forestInProgress(ledger);
    unlocks.push({key:"continue",label:"森林同局接续",detail:isContinuation?"这次接续已结束，不能重复接续。":
      active?"接续已开始，回营可继续同一局。":joined?"回营选「同一局继续挑战」，保留本局成长并满血继续。":
        row.mode==="standard"&&row.stars<3?"未开启：本次有限远征未达3星。":
        "当前这场不能同局接续；已解锁的新无尽不受影响。"});
  }
  if(row.chapter==="cavern"&&caveLedger?.standard.some(x=>x.id===row.id)){
    const active=caveLedger.current?.recordId===row.id&&cavernInProgress(caveLedger);
    const join=slot.current?.recordId===row.id&&canJoinCavern(slot,caveLedger);
    unlocks.push({key:"cavern-continue",label:"洞窟同局接续",
      detail:caveContinuation?"这次接续已结束，不能重复接续。":active?"接续已开始，回营可继续同一局。":
      join?"选「同局满血继续」，保留本局成长并满血进入洞窟无尽。"+continuationStage("cavern",slot.current):
      row.mode==="standard"&&row.stars<3?"未开启：本次有限远征未达3星。":
      "当前这场不能同局接续；已解锁的新无尽不受影响。"});
  }
  if(row.chapter==="garden"&&gardenLedger?.standard.some(x=>x.id===row.id)){
    const active=gardenLedger.current?.recordId===row.id&&gardenInProgress(gardenLedger);
    const join=slot.current?.recordId===row.id&&canJoinGarden(slot,gardenLedger);
    unlocks.push({key:"garden-continue",label:"庭院同局接续",
      detail:gardenContinuation?"这次接续已结束，不能重复接续。":active?"接续已开始，回营可继续同一局。":
      join?"选「同局满血继续」，保留本局成长并满血进入庭院无尽。"+continuationStage("garden",slot.current):
      row.mode==="standard"&&row.stars<3?"未开启：本次有限远征未达3星。":
      "当前这场不能同局接续；已解锁的新无尽不受影响。"});
  }
  if(row.chapter==="castle"&&castleLedger?.standard.some(x=>x.id===row.id)){
    const active=castleLedger.current?.recordId===row.id&&castleInProgress(castleLedger);
    const join=slot.current?.recordId===row.id&&canJoinCastle(slot,castleLedger);
    unlocks.push({key:"castle-continue",label:"城堡同局接续",
      detail:castleContinuation?"这次接续已结束，不能重复接续。":active?"接续已开始，回营可继续同一局。":
      join?"选「同局满血继续」，保留本局成长并满血进入城堡无尽"+("。"+continuationStage("castle",slot.current)):
      row.mode==="standard"&&row.stars<3?"未开启：本次有限远征未达3星。":
      "当前这场不能同局接续；已解锁的新无尽不受影响。"});
  }
  const resultForCap=castleContinuation?castleTerminal!:gardenContinuation?gardenTerminal!:caveContinuation?caveTerminal!:row;
  const stage24=(caveContinuation&&caveReceipt?.reason==="wave24")||
    (gardenContinuation&&gardenReceipt?.reason==="wave24")||(castleContinuation&&castleReceipt?.reason==="wave24");
  const independentReceipt=(row.chapter==="forest"?ledger:row.chapter==="cavern"?caveLedger:row.chapter==="garden"?gardenLedger:castleLedger)?.fresh?.find(p=>p.id===row.id);
  const cap=stage24?24:resultForCap.supportedStop?(recurringCapForStop(row.chapter,resultForCap.supportedStop)??25):undefined;
  const ledgerForRow=row.chapter==="forest"?ledger:row.chapter==="cavern"?caveLedger:row.chapter==="garden"?gardenLedger:castleLedger;
  const standardReceipt=ledgerForRow?.standard.find(x=>x.id===row.id);
  const paidContinuation=forestContinuation?ledger?.endless.find(x=>x.id===row.id):
    caveContinuation?caveReceipt:gardenContinuation?gardenReceipt:castleContinuation?castleReceipt:undefined;
  const payout=isContinuation?paidContinuation:independentReceipt??standardReceipt;
  const matching=[slot.current,slot.backup].find(r=>{
    const latest=r&&chapterResult(r);return !!latest&&sameResult(row,latest);
  });
  const last=run??(isContinuation?ledgerForRow?.current:matching);
  const frame=last?.recordId===row.id&&last.stats&&last.player&&
    !!(isContinuation?paidContinuation:chapterResult(last))?last:undefined;
  const finalBuild=frame?{
    cards:[...FOREST_CARDS.values()].flatMap(c=>{
      const layers=frame.player.upgrades[c.id]??0;
      return c.category!=="instant"&&layers>0?[{label:c.name,layers}]:[];
    }),
    weapons:(()=>{
      const guild=forestCharacter(frame.character)?.weapon;
      const owned=Object.entries(forestGrowth(frame)?.universals??{}).flatMap(([key,value])=>{
        const spec=FOREST_WEAPONS[key as keyof typeof FOREST_WEAPONS];
        return spec&&value?[{label:spec.name,tier:value.tier,active:value.enabled}]:[];
      });
      return guild?[{label:WEAPONS[guild].name,tier:equippedWeaponRank(frame,guild),active:true},...owned]:owned;
    })(),
  }:undefined;
  return {
    recordId:row.id,chapter:row.chapter,hero:row.hero,seconds:frame?.time??resultForCap.seconds,
    outcome:row.victory&&!isContinuation?"victory":cap!==undefined?"complete":"defeat",
    totals:{kills:frame?.stats.kills??payout?.kills,damage:frame?.stats.damage,gold:frame?.journey?.gold,
      dust:payout?.dust,bosses:frame?.stats.bosses??resultForCap.bosses,deaths:frame?.revival?.deaths??resultForCap.deaths},
    ...(finalBuild?{finalBuild}:{}),
    headline:stage24?"本阶段第24波已结束":castleContinuation?(cap===undefined||cap===ROLE_ENDLESS_MAX_WAVE?"城堡同局无尽已结束":"城堡同局第"+cap+"波挑战已完成"):
      gardenContinuation?(cap===undefined||cap===ROLE_ENDLESS_MAX_WAVE?"庭院同局无尽已结束":"庭院同局第"+cap+"波挑战已完成"):
      caveContinuation?(cap===undefined||cap===ROLE_ENDLESS_MAX_WAVE?"洞窟同局无尽已结束":"洞窟同局第"+cap+"波挑战已完成"):
      forestContinuation?"森林同局无尽已结束":row.mode==="standard"?(row.victory?"有限远征通关":"有限远征未通关"):
      cap!==undefined?"本次无尽挑战已完成":"无尽远征已结束",
    detail:independentReceipt?"独立无尽星尘 +"+independentReceipt.dust+"，无尽不增加星级。":stage24?"仅结算本阶段新增击杀，不增加星级，不重复结算有限远征。第25波尚未开放。":isContinuation?"同局接续不计星，不改变之前的有限成绩。"+((caveContinuation||gardenContinuation||castleContinuation)&&cap!==undefined&&cap!==ROLE_ENDLESS_MAX_WAVE?"第"+(cap+1)+"波及之后未开放。":""):
      row.mode==="standard"?"星级以这次已保存的结算为准。":
      cap!==undefined?"已完成本版第"+cap+"波；无尽不计星。":"无尽不计星，不改变已有最高星。",
    stars:isContinuation?0:row.stars,previousBest,best,conditions:isContinuation?[]:chapterStarReasons(row),unlocks,
  };
}

export function paintChapterResultDetails(panel:HTMLElement, data:ChapterResultDetails|undefined) {
  panel.hidden=!data;
  if(!data){panel.replaceChildren();return;}
  const doc=panel.ownerDocument;
  const h=doc.createElement("h2");h.textContent=mapDefinition(data.chapter).name+" · "+data.headline;
  const rating=doc.createElement("p");rating.className="chapter-result-tally";rating.textContent=
    "本局 "+data.stars+" 星；此前最高 "+data.previousBest+" 星；目前最高 "+data.best+" 星";
  const note=doc.createElement("p");note.textContent=data.detail;
  const content:HTMLElement[]=[h,rating,note];
  if(data.conditions.length){
    const ul=doc.createElement("ul");ul.setAttribute("aria-label","三项星级判定");
    for(const check of data.conditions){
      const item=doc.createElement("li");item.dataset.star=check.key;item.dataset.earned=String(check.earned);
      const label=doc.createElement("strong");label.textContent=(check.earned?"得1星：":"未得星：")+check.label;
      item.append(label,doc.createElement("br"),check.reason);ul.append(item);
    }
    content.push(ul);
  }
  const next=doc.createElement("ul");next.setAttribute("aria-label","解锁与下一步");
  for(const u of data.unlocks){const li=doc.createElement("li");li.dataset.unlock=u.key;li.textContent=u.label+"： "+u.detail;next.append(li);}
  panel.replaceChildren(...content,next);
}
