import { blank, cost, prerequisite, talents, train, type Ranks } from "./campaign";
import { inPrivateChapter } from "./chapterRules";
import { eligibleForest } from "./forestCards";
import { forestGrowth } from "./forestGrowthState";
import { redrawForest } from "./forestProgression";
import { rerollForestBody } from "./forestRewards";
import type { Run } from "./types";

/** First route only; the existing real talent definitions own prices and effects. */
export const CHAPTER_TALENT_ROUTE = ["capital","bounty","study","draw","magnet","rewrite"] as const;
export type ChapterForestTalent = typeof CHAPTER_TALENT_ROUTE[number];
export type ChapterTalentRanks = Partial<Record<ChapterForestTalent, 1>>;
export const CHAPTER_REWRITE_COST = CHAPTER_TALENT_ROUTE.reduce((n,k)=>n+cost(k,{}),0);

export function readChapterTalentRanks(raw:unknown):ChapterTalentRanks {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("森林星轨记录无效。");
  const values=Object.entries(raw);
  if(values.length>CHAPTER_TALENT_ROUTE.length||values.some(([key,value])=>
    value!==1||!CHAPTER_TALENT_ROUTE.slice(0,values.length).some(k=>k===key)))
    throw Error("森林星轨等级或先修记录无效。");
  return Object.fromEntries(CHAPTER_TALENT_ROUTE.slice(0,values.length).map(k=>[k,1]));
}
export function chapterTalentSpend(ranks:ChapterTalentRanks){
  return CHAPTER_TALENT_ROUTE.reduce((n,k)=>n+(ranks[k]===1?cost(k,{}):0),0);
}
export function chapterTalentPath(ranks:ChapterTalentRanks,earned:number){
  const balance=earned-chapterTalentSpend(ranks);
  return CHAPTER_TALENT_ROUTE.map(key=>{
    const [name,,effect]=talents[key], previous=prerequisite(key), fee=cost(key,{});
    const state=ranks[key]===1?"learned":previous&&!ranks[previous as ChapterForestTalent]?"locked":balance<fee?"unfunded":"ready";
    return {key,name,effect,fee,state,...(previous?{previous:talents[previous][0]}:{})} as const;
  });
}
export function trainChapterTalent(ranks:ChapterTalentRanks,earned:number,key:unknown):ChapterTalentRanks {
  const checked=readChapterTalentRanks(ranks), match=chapterTalentPath(checked,earned).find(x=>x.key===key);
  if(!match||match.state!=="ready")throw Error("天赋已点亮、未解锁或星尘不足。");
  const p={...blank(),ranks:checked,dust:earned-chapterTalentSpend(checked)};
  if(!train(p,match.key))throw Error("森林星轨事务被拒绝。");
  return readChapterTalentRanks(p.ranks);
}
export function sameChapterTalentRanks(a:Ranks,b:Ranks) {
  return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k as keyof Ranks]===v);
}
const chapterRewrite=(s:Run)=>CHAPTER_TALENT_ROUTE.every(k=>s.journey?.ranks[k]===1);
export function validateChapterTalentSnapshot(s:Run,enabled:boolean){
  const j=s.journey;
  if(!j)throw Error("四关远征缺少开局天赋快照。");
  // Read the old same-edition Journey through its original rank contract. Only the
  // new authoritative prefix opens this menu; old raw ranks are not reinterpreted.
  if(enabled&&inPrivateChapter(s,"forest")&&chapterRewrite(s)&&(j.rerolled.some(i=>s.phase!=="upgrade"||!s.choices[i])||
      j.changed.some(i=>!j.offers[i])))throw Error("森林重抽位置无效。");
}

export type ChapterRerollKind="draw"|"forge";
export type ChapterRerollQuote=Readonly<{runId:string; kind:ChapterRerollKind; index:number; token:string}>;
export function chapterRerollQuotes(s:Run,kind:ChapterRerollKind) {
  const j=s.journey, g=forestGrowth(s), runId=s.recordId;
  if(!runId||!j||!chapterRewrite(s)||!g||!inPrivateChapter(s,"forest"))return [];
  const draw=kind==="draw";
  if(draw?(s.phase!=="upgrade"||!g.offers):s.phase!=="playing")return [];
  const rows=draw?s.choices:j.offers.map(o=>o.id), used=draw?j.rerolled:j.changed;
  const group=draw?[g.offers?.source,g.offers?.polarity,g.chosenInDraw]:j.rolls;
  const snapshot=draw?rows:j.offers.map(o=>[o.id,o.layers]);
  const token=JSON.stringify([s.time,s.rng,s.wave?.number,group,snapshot,used]);
  const available=eligibleForest(s,draw?g.offers!.polarity:"forge",
    draw?[...rows,...g.chosenInDraw]:rows).length>0;
  return rows.map((_,index)=>({quote:{runId,kind,index,token},used:used.includes(index),available}));
}
/** Mutates only the validated clone in the save transaction; never spends gold or dust. */
export function rerollChapterOption(s:Run,quote:ChapterRerollQuote){
  if(quote.kind!=="draw"&&quote.kind!=="forge")return false;
  const actual=chapterRerollQuotes(s,quote.kind).find(x=>x.quote.index===quote.index);
  return !!actual&&!actual.used&&actual.available&&actual.quote.runId===quote.runId&&actual.quote.token===quote.token&&
    (quote.kind==="draw"?redrawForest(s,quote.index):rerollForestBody(s,quote.index));
}


/** A same-version checkpoint cannot forget a spent position in the same active group. */
export function keepsChapterRerolls(a:Run,b:Run){
  if(!inPrivateChapter(a,"forest")||!a.journey||!chapterRewrite(a)||!b.journey)return true;
  const j=a.journey,k=b.journey;
  if(j.rolls===k.rolls&&a.wave?.number===b.wave?.number&&j.changed.some(i=>
    !k.changed.includes(i)||j.offers[i].id!==k.offers[i]?.id||j.offers[i].layers!==k.offers[i]?.layers))return false;
  if(a.phase!=="upgrade"||b.phase!=="upgrade"||a.time!==b.time||!j.rerolled.length)return true;
  const identity=(s:Run)=>{
    const g=forestGrowth(s);
    return JSON.stringify([g?.offers,g?.chosenInDraw,g?.pendingBosses,g?.pendingLevels,s.deck?.pending,s.build?.draws]);
  };
  return identity(a)!==identity(b)||j.rerolled.every(i=>k.rerolled.includes(i)&&a.choices[i]===b.choices[i]);
}
