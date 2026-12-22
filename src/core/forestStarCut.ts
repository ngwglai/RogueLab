import {COMPLETE_CHAPTER_EDITION,completeChapterEdition} from "./chapterEdition";
import {recurringChapter} from "./chapterRules";
import {endForestImpactOwnership,forestImpactTrialEnabled,FOREST_IMPACT_IDS,isForestImpactCard} from "./forestImpactCards";
import {lifecycleCutIds,lifecycleCutKind,lifecycleCutWait,endLifecycleOwnership,type LifecycleCutKind} from "./forestLifecycleCut";
import {futureCutIds,futureCutKind,futureCutCanStart,endFutureCutOwnership,type FutureCutKind} from "./forestFutureCut";
import {masteryNaturalMode,masteryQaMode} from "./privateMasteryMode";
import {naturalMasteryRun} from "./forestMasteryPrivate";
import {supportsForestCardInRun} from "./rulesets";
import {quotePrivateUniversalCut,stagePrivateUniversalCut} from "./forestUniversalCut";
import {FOREST_WEAPONS,universalIds,type UniversalWeaponId} from "../data/cards/starlight";
// Private callable kernel. There is no authorizer in the released draw, UI, or codec.
// The future genuine draw owner must certify the selected opportunity before a quote exists.
import {FOREST_CARDS,MASTERY,MASTERY_PATHS} from "../data/cards/starlight";
import {eligibleForest,implementedForestCard} from "./forestCards";
import {inPrivateChapter,isPrivateChapterRun,ownsChapterForestPool,recurringModeFor,type ChapterCrossHost} from "./chapterRules";
import {relinquishForestShield,validForestShieldCards} from "./forestShieldCards";
import {hasForestSoulReturn} from "./forestRevivalCards";
import {growthStats,syncForestGrowth} from "./forestGrowth";
import {forestGrowth,MIN_RNG} from "./forestGrowthState";
import {closeForestDrawWithoutRoll} from "./forestProgression";
import type {Run} from "./types";

const admitted={fragile:"negative",spell_crit:"positive",power:"forge",regen:"forge",pickup:"forge"} as const;
// The mode does not alter card generation or the chapter card-pool marker.
const derived={healthy_power:"positive",healthy_regen:"positive",lead_foot:"negative",
  dim_light:"negative",barren:"negative",erosion:"negative",aspect_power:"forge",attack_radius:"forge",
  silence:"negative",reduction:"forge",experience:"forge",perplexity:"negative",
  haste:"forge",speed:"forge",critical:"forge",crit_damage:"forge",weapon_frequency:"forge",
  soul_return:"positive",death_refusal:"positive",vitality:"forge",wither:"negative",
  life_overflow:"positive",one_life:"positive"} as const;
function statSeries(id:string){return admitted[id as keyof typeof admitted]??(qaComponents()?derived[id as keyof typeof derived]??(futureCutKind(id)||lifecycleCutKind(id)||isForestImpactCard(id)&&forestImpactTrialEnabled()?id==="boss_damage"?"forge":"positive":undefined):undefined);}
type TargetId=string;
type TargetSeries=typeof admitted[keyof typeof admitted]|"warrior"|"mage"|"universal"|"rack";
const qaComponents=masteryQaMode;
export type ForestStarCutTarget=Readonly<{id:TargetId;name:string;series:TargetSeries;layers:number;policy?:FutureCutKind|LifecycleCutKind|"impact-retirement";equipment?:NonNullable<ReturnType<typeof quotePrivateUniversalCut>>}>;
type Stats=Readonly<{incoming:number;allDamage:number;skillCanCrit:boolean;regen:number;pickup:number;power:number;speed:number;frequency:number;range:number;cooldown:number;reduction:number;experience:number;critChance:number;critDamage:number;soulReturn:boolean;deathRefusal:boolean;hp:number;maxHp:number;shield:number}>;
export type StarCutScope="ordinary"|"forest-active"|`${ChapterCrossHost}-active`;
export type ForestStarCutDraw=Readonly<{
  runId:string;revision:number;serial:string;slot:number;originalOption:string;scope:StarCutScope;
}>;
export type ForestStarCutQuote=Readonly<{
  draw:ForestStarCutDraw;
  target:ForestStarCutTarget;
  disable?:UniversalWeaponId;
  before:Stats;after:Stats;synthesis:"unavailable"|readonly ("warrior"|"mage")[];
}>;
declare const sealed:unique symbol;
export type ForestStarCutProof=Readonly<{[sealed]:true}>;
export type ForestStarCutResult<T>= {ok:true;saved:T}|{ok:false;reason:"no-current-quote"|"busy"|"storage-rejected"};
type Pending={quote:ForestStarCutQuote;staged:boolean;committed:boolean};
const pending=new WeakMap<ForestStarCutProof,Pending>();

export function starCutDeferred(id:string,s?:Run):"unknown"|"instant"|"mastery"|"universal"|"rack"|"in-flight"|"unverified-effect"|undefined{
  const c=FOREST_CARDS.get(id);
  if(!c)return "unknown";
  if(c.category==="instant"||id==="windfall")return "instant";
  if(s&&isForestImpactCard(id)&&!supportsForestCardInRun(s,id))return "unverified-effect";
  if(s&&qaComponents()&&(!futureCutCanStart(s,id)||lifecycleCutWait(s,id)))return "in-flight";
  if(c.category==="mastery-part")return qaComponents()?undefined:"mastery";
  if(c.category==="mastery-result")return "mastery";
  if(c.universal)return qaComponents()?undefined:"universal";
  if(id==="rack_expansion")return qaComponents()?undefined:"rack";
  if((s&&s.revival?.freeForDeath!==undefined&&(id==="soul_return"||id==="death_refusal"))||
     (s&&id==="attack_radius"&&s.character!=="ranger")||c.category!==statSeries(id))return "unverified-effect";
}
function targets(s:Run):readonly ForestStarCutTarget[]{
  const u=s.player.upgrades;
  const candidates=[...Object.keys(admitted),...(qaComponents()?[...Object.keys(derived),...futureCutIds,...lifecycleCutIds,...FOREST_IMPACT_IDS]:[]),
    ...(qaComponents()&&(ownsChapterForestPool(s)||naturalMasteryRun(s))?[...MASTERY_PATHS.flatMap(k=>MASTERY[k].parts),...universalIds.map(k=>FOREST_WEAPONS[k].card),"rack_expansion"]:[])];
  return Object.freeze(candidates.flatMap<ForestStarCutTarget>(id=>{
    const card=FOREST_CARDS.get(id),layers=Object.hasOwn(u,id)?u[id]:0;
    if(!card||!supportsForestCardInRun(s,id)||starCutDeferred(id,s)||!Number.isSafeInteger(layers)||layers<=0||
      Object.entries(u).some(([key,count])=>count>0&&FOREST_CARDS.get(key)?.requires.includes(id)))return [];
    const equipment=qaComponents()?quotePrivateUniversalCut(s,id):undefined;
    if(equipment)return [Object.freeze({id,name:card.name,series:equipment.kind==="rack"?"rack":"universal",layers,equipment})];
    const series=statSeries(id)??MASTERY_PATHS.find(k=>MASTERY[k].parts.includes(id));
    const policy=futureCutKind(id)??lifecycleCutKind(id)??(isForestImpactCard(id)?"impact-retirement":undefined);
    return series?[Object.freeze({id,name:card.name,series,layers,...(policy?{policy}:{})})]:[];
  }));
}
export const hasNaturalCutTarget=(s:Run)=>naturalMasteryRun(s)&&targets(s).length>0;
function stats(s:Run):Stats{
  const n=growthStats(s)!;
  return Object.freeze({incoming:n.incomingMultiplier,allDamage:n.allDamage,skillCanCrit:n.canSkillCrit,
    regen:n.regen,pickup:n.pickupRadius,power:n.power,speed:n.speed,frequency:n.attackFrequency,range:n.attackRange,cooldown:n.cooldownMultiplier,
    reduction:n.reduction,experience:n.experienceMultiplier,critChance:n.critChance,critDamage:n.normalCritMultiplier,
    soulReturn:hasForestSoulReturn(s),deathRefusal:s.player.upgrades.death_refusal===1,
    hp:s.player.hp,maxHp:n.maxHp,shield:s.player.shield});
}
/** The storage revision is monotonic; the draw fingerprint also rejects same-revision/replaced options. */
const isFreshCompleteEndless=(s:Run)=>completeChapterEdition()&&s.chapterEdition===COMPLETE_CHAPTER_EDITION&&s.mode==="endless"&&s.victoryClaimed!==true&&naturalMasteryRun(s);
function draw(s:Run,revision:number,slot:number):ForestStarCutDraw|undefined{
  const g=forestGrowth(s),a=g?.offers, d=s.deck,j=s.journey;
  const host=s.environment?.mapId;
  const paid=host==="cavern"||host==="garden"||host==="castle"?host:undefined;
  const paidMode=paid&&recurringModeFor(paid,s.character,s.mode);
  let active:StarCutScope|undefined;
  if(s.mode==="endless"&&qaComponents()&&s.victoryClaimed===true){
    if(inPrivateChapter(s,"forest")&&!s.chapterRoundMode)active="forest-active";
    else if(paid&&inPrivateChapter(s,paid)&&(paidMode&&s.chapterRoundMode===paidMode||completeChapterEdition()&&s.chapterEdition===COMPLETE_CHAPTER_EDITION&&recurringChapter(s)?.host===paid))active=`${paid}-active`;
  }
  if(!(ownsChapterForestPool(s)||qaComponents()&&isPrivateChapterRun(s))||(!active&&s.mode!=="standard"&&!isFreshCompleteEndless(s))||s.phase!=="upgrade"||s.revival?.freeForDeath!==undefined||!s.recordId||!(s.player.hp>0)||
     !Number.isSafeInteger(revision)||revision<1||!Number.isInteger(slot)||slot<0||
     !g||!a||a.privateCutSpent||(g.privateCutCount??0)>=MIN_RNG||!d||!j||d.active!=="positive"||a.polarity!=="positive"||
     (a.picks!==1&&!(qaComponents()&&a.picks===2))||g.chosenInDraw.length>=a.picks||
     (a.picks===1&&g.chosenInDraw.length!==0)||!Object.hasOwn(s.choices,slot)||g.chosenInDraw.includes(s.choices[slot])||
     (masteryNaturalMode()?s.choices[slot]!=="star_cut"||!naturalMasteryRun(s):!implementedForestCard(s.choices[slot]))||!supportsForestCardInRun(s,s.choices[slot]))return;
  return Object.freeze({runId:s.recordId,revision,slot,originalOption:s.choices[slot],scope:active??"ordinary",
    serial:JSON.stringify([s.chapterQa,s.chapterCardPool??null,s.chapterImpactTrial??null,s.chapterEdition??null,s.chapterRoleEndlessTrial??null,s.ruleset,s.environment?.mapId,s.mode,s.chapterRoundMode??null,s.seed,s.character,s.time,s.rng,s.wave?.number,s.nextId,s.player.level,d.revision,
      s.build?.draws,a.source,a.picks,g.chosenInDraw,g.privateCutCount??0,g.pendingLevels,g.pendingBosses,d.pending,s.choices,j.rerolled])});
}
function stage(s:Run,target:ForestStarCutTarget,basis:ForestStarCutDraw,close:boolean,disable?:UniversalWeaponId):Run|undefined{
  if(!targets(s).some(x=>x.id===target.id&&x.layers===target.layers))return;
  if(disable&&!target.equipment)return;
  const out=target.equipment?stagePrivateUniversalCut(s,target.equipment,disable):structuredClone(s);
  if(!out)return;
  if(!target.equipment){
    const healthChange=["vitality","wither","life_overflow","one_life","heavy_armor","glass_cannon"].includes(target.id);
    const g=forestGrowth(out);
    if(healthChange&&(!g||!validForestShieldCards(out,g)))return;
    if((target.id==="life_overflow"||target.id==="one_life")&&!relinquishForestShield(out,target.id))return;
    if(!endFutureCutOwnership(out,target.id)||!endLifecycleOwnership(out,target.id)||
      isForestImpactCard(target.id)&&!endForestImpactOwnership(out,target.id))return;
    delete out.player.upgrades[target.id];
    if(!syncForestGrowth(out)||healthChange&&(!(out.player.hp>0)||!g||!validForestShieldCards(out,g)))return;
  }
  const growth=forestGrowth(out)!;
  const spare=growth.offers!.picks-growth.chosenInDraw.length-1;
  if(spare>0){
    // The selected native offer was exchanged for the test cut, never granted.
    // Keep the consumed option ID as a group-local slot tombstone; it cannot be selected.
    const others=out.choices.filter((_,i)=>i!==basis.slot);
    const legal=new Set(eligibleForest(out,"positive",[...growth.chosenInDraw,basis.originalOption]).map(c=>c.id));
    // Do not redraw or silently lose an unaffected second choice after this cut.
    if(others.length<spare||others.some(id=>!legal.has(id)))return;
    if(close){
      growth.offers!.privateCutSpent=true;
      growth.chosenInDraw.push(basis.originalOption);
      out.choices=others;
      out.journey!.rerolled=out.journey!.rerolled.flatMap(i=>i===basis.slot?[]:[i>basis.slot?i-1:i]);
    }
  }else if(close)closeForestDrawWithoutRoll(out);
  if(close&&qaComponents())growth.privateCutCount=(growth.privateCutCount??0)+1;
  return out;
}

export function beginApprovedForestStarCut(
  current:Run,revision:number,slot:number,approve:(offer:ForestStarCutDraw)=>boolean,
){
  const basis=draw(current,revision,slot);
  if(!basis)return;
  const owned=targets(current);
  if(!owned.length||approve(basis)!==true)return;
  const base=structuredClone(current);
  let state:"available"|"pending"|"spent"="available",selected:ForestStarCutQuote|undefined;
  return {
    targets:()=>state==="spent"?[]:owned,
    get remaining(){return state==="spent"?0:1;},
    preview(id:string,disable?:UniversalWeaponId):ForestStarCutQuote|undefined{
      if(state!=="available")return;
      selected=undefined;
      const t=owned.find(x=>x.id===id), remov=t&&stage(base,t,basis,false,disable);
      if(!t||!remov)return;
      const u=remov.player.upgrades;
      const synthesis=qaComponents()&&(ownsChapterForestPool(base)||naturalMasteryRun(base))?Object.freeze(MASTERY_PATHS.filter(k=>
        MASTERY[k].parts.every(id=>u[id]===1)&&MASTERY_PATHS.every(other=>
          !Object.hasOwn(u,MASTERY[other].result)&&(other===k||MASTERY[other].parts.every(id=>!Object.hasOwn(u,id)))))):"unavailable";
      return selected=Object.freeze({draw:basis,target:t,...(disable?{disable}:{}),before:stats(base),after:stats(remov),synthesis});
    },
    cancel(quote:ForestStarCutQuote):boolean{
      if(state!=="available"||!selected||quote!==selected)return false;
      selected=undefined;
      return true;
    },
    async confirm<T>(quote:ForestStarCutQuote,commit:(proof:ForestStarCutProof)=>Promise<T>):Promise<ForestStarCutResult<T>>{
      if(state==="pending")return {ok:false,reason:"busy"};
      if(state!=="available"||!selected||quote!==selected)return {ok:false,reason:"no-current-quote"};
      state="pending";selected=undefined;
      const proof=Object.freeze({}) as ForestStarCutProof;
      const record={quote,staged:false,committed:false};
      pending.set(proof,record);
      try{
        const saved=await commit(proof);
        if(!record.committed)return {ok:false,reason:"storage-rejected"};
        state="spent";
        return {ok:true,saved};
      }catch{
        if(record.committed)state="spent";
        return {ok:false,reason:"storage-rejected"};
      }finally{
        pending.delete(proof);
        if(state==="pending")state="available";
      }
    },
  };
}
/** Internal adapter seam. Arbitrary JSON, even of a visible quote, is never a proof. */
export const starCutProofRevision=(proof:ForestStarCutProof)=>pending.get(proof)?.quote.draw.revision;
export const starCutProofScope=(proof:ForestStarCutProof)=>pending.get(proof)?.quote.draw.scope;
/** Called from within the same-version write transaction with its latest validated current. */
export function stageApprovedForestStarCut(s:Run,revision:number,proof:ForestStarCutProof){
  const ctx=pending.get(proof);
  if(!ctx||ctx.committed)return;
  const q=ctx.quote;
  const actual=draw(s,revision,q.draw.slot);
  if(!actual||actual.runId!==q.draw.runId||actual.revision!==q.draw.revision||
     actual.originalOption!==q.draw.originalOption||actual.serial!==q.draw.serial)return;
  const cut=stage(s,q.target,q.draw,true,q.disable);
  if(!cut)return;
  // Reject a changed preview, even if the same named/layered target somehow survived a same-revision write.
  const same=(a:Stats,b:Stats)=>a.incoming===b.incoming&&a.allDamage===b.allDamage&&
    a.skillCanCrit===b.skillCanCrit&&a.regen===b.regen&&a.pickup===b.pickup&&a.power===b.power&&a.speed===b.speed&&a.frequency===b.frequency&&a.range===b.range&&a.cooldown===b.cooldown&&a.reduction===b.reduction&&a.experience===b.experience&&a.critChance===b.critChance&&a.critDamage===b.critDamage&&a.soulReturn===b.soulReturn&&a.deathRefusal===b.deathRefusal&&a.hp===b.hp&&a.maxHp===b.maxHp&&a.shield===b.shield;
  if(!same(q.before,stats(s))||!same(q.after,stats(cut)))return;
  ctx.staged=true;
  return cut;
}
/** A resolving wrapper is not a payment. Only the trusted adapter calls this after tx.oncomplete. */
export function acknowledgeForestStarCutCommit(proof:ForestStarCutProof,revision:number,s:Run|undefined){
  const ctx=pending.get(proof);
  if(!ctx||!ctx.staged||ctx.committed||revision!==ctx.quote.draw.revision+1||
     !s||s.recordId!==ctx.quote.draw.runId||
     (ctx.quote.draw.scope==="ordinary"?(s.mode!=="standard"&&!isFreshCompleteEndless(s)):s.mode!=="endless")||
     (s.phase!=="playing"&&(s.phase!=="upgrade"||forestGrowth(s)?.offers?.privateCutSpent!==true||forestGrowth(s)?.chosenInDraw.at(-1)!==ctx.quote.draw.originalOption||s.choices.includes(ctx.quote.draw.originalOption)))||
     Object.hasOwn(s.player.upgrades,ctx.quote.target.id))throw Error("星轨裁剪入账凭证无效。");
  const equipment=ctx.quote.target.equipment;
  const g=forestGrowth(s);
  if(equipment?.kind==="weapon"&&g?.universals[equipment.id])throw Error("武器裁剪未完整入账。");
  if(equipment?.kind==="rack"&&ctx.quote.disable){
    const chosen=g?.universals[ctx.quote.disable];
    if(!chosen||chosen.enabled||chosen.tier!==equipment.tiers[ctx.quote.disable])
      throw Error("挂架裁剪未保留已选装备。");
  }
  ctx.committed=true;
}
