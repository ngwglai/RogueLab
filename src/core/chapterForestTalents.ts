import { blank, cost, paths, prerequisite, talents, train, type Ranks } from "./campaign";
import { isPrivateChapterRun } from "./chapterRules";
import { eligibleForest } from "./forestCards";
import { forestGrowth } from "./forestGrowthState";
import { redrawForest } from "./forestProgression";
import { rerollForestBody } from "./forestRewards";
import type { Run } from "./types";

/** Only connected tracks; Campaign owns every prerequisite, price and cap. */
const expedition=paths.远征, armament=paths.武装, guardian=paths.守护;
export const CHAPTER_TALENT_ROUTE=[...expedition.trunk,...expedition.right] as const;
export const CHAPTER_EXPEDITION_TALENTS=[...expedition.trunk,...expedition.left,...expedition.right] as const;
export const CHAPTER_ARMAMENT_TALENTS=[...armament.trunk,...armament.left,...armament.right] as const;
// The three later Guardian right-hand layers are not designed or trainable.
export const CHAPTER_GUARDIAN_TALENTS=[...guardian.trunk,...guardian.left,"arsenalSlots"] as const;
const chapterTracks={
  expedition:{path:expedition,keys:CHAPTER_EXPEDITION_TALENTS},
  armament:{path:armament,keys:CHAPTER_ARMAMENT_TALENTS},
  guardian:{path:guardian,keys:CHAPTER_GUARDIAN_TALENTS},
} as const;
const chapterTalents=[...CHAPTER_EXPEDITION_TALENTS,...CHAPTER_ARMAMENT_TALENTS,...CHAPTER_GUARDIAN_TALENTS] as const;
export type ChapterForestTalent = typeof chapterTalents[number];
export type ChapterTalentRanks = Partial<Record<ChapterForestTalent, number>>;
export type ChapterForestTrack=keyof typeof chapterTracks;
const routeNode=(key:unknown):key is ChapterForestTalent=>chapterTalents.some(k=>k===key);
export const CHAPTER_REWRITE_COST = CHAPTER_TALENT_ROUTE.reduce((n,k)=>n+cost(k,{}),0);

export function readChapterTalentRanks(raw:unknown):ChapterTalentRanks {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("森林星轨记录无效。");
  const values=Object.entries(raw);
  const ranks:ChapterTalentRanks={};
  for(const [key,value] of values){
    if(!routeNode(key)||typeof value!=="number"||!Number.isSafeInteger(value)||value<1||value>talents[key][1])
      throw Error("森林星轨等级无效。");
    ranks[key]=value;
  }
  for(const key of chapterTalents){
    const prev=prerequisite(key);
    if(ranks[key]&&prev&&(!routeNode(prev)||!ranks[prev]))throw Error("森林星轨先修记录无效。");
  }
  return Object.fromEntries(chapterTalents.flatMap(key=>ranks[key]?[[key,ranks[key]]]:[]));
}
export function chapterTalentSpend(ranks:ChapterTalentRanks){
  return chapterTalents.reduce((total,key)=>{
    const owned=ranks[key]??0;
    if(!Number.isSafeInteger(owned)||owned<0||owned>talents[key][1])throw Error("森林星轨等级无效。");
    for(let rank=0;rank<owned;rank++)total+=cost(key,{[key]:rank});
    return total;
  },0);
}
const maxSpend=(keys:readonly ChapterForestTalent[])=>chapterTalentSpend(
  Object.fromEntries(keys.map(key=>[key,talents[key][1]])));
export const CHAPTER_TALENT_MAX_SPEND=maxSpend(CHAPTER_EXPEDITION_TALENTS);
export const CHAPTER_ARMAMENT_MAX_SPEND=maxSpend(CHAPTER_ARMAMENT_TALENTS);
export const CHAPTER_GUARDIAN_MAX_SPEND=maxSpend(CHAPTER_GUARDIAN_TALENTS);
export const CHAPTER_CONSTELLATION_MAX_SPEND=maxSpend(chapterTalents);
export function chapterTalentPath(ranks:ChapterTalentRanks,earned:number,track:ChapterForestTrack="expedition"){
  const balance=earned-chapterTalentSpend(ranks);
  const {path,keys}=chapterTracks[track];
  return keys.map(key=>{
    const [name,max,description]=talents[key], previous=prerequisite(key), rank=ranks[key]??0;
    const branch=path.left.some(k=>k===key)?"左支":path.right.some(k=>k===key)?"右支":"主干";
    const effect=key==="draw"?"技能伤害 +5%（普攻型技能不计）":
      key==="interest"?"换波按金币余额给 5%（向下取整），最多 40 金":
      key==="trophy"?"击败合格首领额外 +50 金，不受狩猎赏金加成":
      key==="power"?"全伤害系数 +0.03（不含卡牌伤害）":
      key==="smith"?"已装备武器强化费用 −3%，向上取整":
      key==="arsenal"?"开局职业武器升至二阶":
      key==="salvage"?"每件武器付足三阶费用后返还 45 金":
      key==="precision"?"普攻暴击倍率 +0.08（不计入法术暴击倍率）":
      key==="shield"?"换波时补充 4 点护盾，最多补到 40；不削减已有护盾":
      key==="breath"?"每成功付费锻体 5 次，恢复 10% 最大生命（免费发牌不计）":
      key==="arsenalSlots"?"下局通用武器容量 +1，可叠加扩展挂架，不占职业武器栏":description;
    const fee=rank>=max?0:cost(key,ranks);
    const state=rank>=max?"learned":previous&&(!routeNode(previous)||!ranks[previous])?"locked":balance<fee?"unfunded":"ready";
    return {key,name,branch,effect,rank,max,fee,state,...(previous?{previous:talents[previous][0]}:{})} as const;
  });
}
export function trainChapterTalent(ranks:ChapterTalentRanks,earned:number,key:unknown):ChapterTalentRanks {
  const checked=readChapterTalentRanks(ranks);
  const track=(Object.keys(chapterTracks) as ChapterForestTrack[]).find(name=>chapterTracks[name].keys.some(x=>x===key));
  const match=track&&chapterTalentPath(checked,earned,track).find(x=>x.key===key);
  if(!match||match.state!=="ready")throw Error("天赋已满级、未解锁或星尘不足。");
  const p={...blank(),ranks:checked,dust:earned-chapterTalentSpend(checked)};
  if(!train(p,match.key))throw Error("森林星轨事务被拒绝。");
  return readChapterTalentRanks(p.ranks);
}
export function sameChapterTalentRanks(a:Ranks,b:Ranks) {
  return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k as keyof Ranks]===v);
}
const chapterRewrite=(s:Run)=>CHAPTER_TALENT_ROUTE.every(k=>(s.journey?.ranks[k]??0)>=1);
export function validateChapterTalentSnapshot(s:Run,enabled:boolean){
  const j=s.journey;
  if(!j)throw Error("四关远征缺少开局天赋快照。");
  // Read the old same-edition Journey through its original rank contract. Only the
  // new authoritative prefix opens this menu; old raw ranks are not reinterpreted.
  if(!enabled||!isPrivateChapterRun(s))return;
  const opening=forestGrowth(s)?.offers;
  if(opening?.source==="talent"&&
    (j.ranks.omen!==1||s.time!==0||s.wave?.number!==1||s.player.level!==1||opening.polarity!=="positive"||opening.picks!==1))
    throw Error("星兆开局抽选无效。");
  if(chapterRewrite(s)&&(j.rerolled.some(i=>s.phase!=="upgrade"||!s.choices[i])||
      j.changed.some(i=>!j.offers[i])))throw Error("重抽位置无效。");
}

export type ChapterRerollKind="draw"|"forge";
export type ChapterRerollQuote=Readonly<{runId:string; kind:ChapterRerollKind; index:number; token:string}>;
export function chapterRerollQuotes(s:Run,kind:ChapterRerollKind) {
  const j=s.journey, g=forestGrowth(s), runId=s.recordId;
  if(!runId||!j||!chapterRewrite(s)||!g||!isPrivateChapterRun(s)||s.chapterFence)return [];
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
  if(!isPrivateChapterRun(a)||!a.journey||!b.journey)return true;
  const j=a.journey,k=b.journey;
  // A stale, pre-choice proposal cannot reopen a used opening talent even at t=0.
  if(k.growth?.offers?.source==="talent"&&j.growth?.offers?.source!=="talent")return false;
  if(!chapterRewrite(a))return true;
  if(j.rolls===k.rolls&&a.wave?.number===b.wave?.number&&j.changed.some(i=>
    !k.changed.includes(i)||j.offers[i].id!==k.offers[i]?.id||j.offers[i].layers!==k.offers[i]?.layers))return false;
  if(a.phase!=="upgrade"||b.phase!=="upgrade"||a.time!==b.time||!j.rerolled.length)return true;
  const identity=(s:Run)=>{
    const g=forestGrowth(s);
    return JSON.stringify([g?.offers,g?.chosenInDraw,g?.pendingBosses,g?.pendingLevels,s.deck?.pending,s.build?.draws]);
  };
  return identity(a)!==identity(b)||j.rerolled.every(i=>k.rerolled.includes(i)&&a.choices[i]===b.choices[i]);
}


export function fullChapterRanks():ChapterTalentRanks {
  return Object.fromEntries(chapterTalents.map(key=>[key,talents[key][1]]));
}
