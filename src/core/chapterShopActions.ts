import { forestCharacter } from "../data/characters";
import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";
import { isPrivateChapterRun } from "./chapterRules";
import { LIMITS } from "../data/content";
import { FOREST_IMPLEMENTED_WEAPONS, eligibleForest } from "./forestCards";
import { activeUniversalWeapons, forestGrowth, universalCapacity } from "./forestGrowthState";
import { buyForestWeapon, equippedWeaponRank, forestForgePrice, forestWeaponPrice, forgeForest, setUniversalActive, type ForestMarketWeapon } from "./forestRewards";
import type {Run} from "./types";

export type ChapterToggleWeapon = Readonly<{kind:"weapon";runId:string;id:UniversalWeaponId;tier:number;enabled:boolean}>;
export const CHAPTER_FORGE_BATCH_MAX=5;
export type ChapterForgeBatch=Readonly<{kind:"forge-batch";runId:string;serial:number;wave:number;gold:number;rng:number;offers:string}>;
export type ChapterForgeSingle=Readonly<{kind:"forge-single";runId:string;index:number;serial:number;wave:number;gold:number;rng:number;id:string;layers:number;cost:number}>;
export type ChapterWeaponUpgrade=Readonly<{kind:"weapon-upgrade";runId:string;id:ForestMarketWeapon;tier:1|2;cost:number;gold:number}>;
export type ChapterShopQuote=ChapterToggleWeapon|ChapterForgeBatch|ChapterForgeSingle|ChapterWeaponUpgrade;
const sameQuote=<T extends ChapterShopQuote>(a:T,b:T)=>Object.keys(a).length===Object.keys(b).length&&
  Object.entries(a).every(([key,v])=>Object.hasOwn(b,key)&&b[key as keyof T]===v);
export const canUseChapterShop=(s:Run)=>isPrivateChapterRun(s)&&s.phase==="playing"&&
  !!s.recordId&&!s.chapterFence&&!s.choices.length;
export function chapterWeaponToggles(s:Run){
  if(!canUseChapterShop(s))return [];
  const g=forestGrowth(s);
  if(!g)return [];
  const room=activeUniversalWeapons(s).length<universalCapacity(s);
  return [...FOREST_IMPLEMENTED_WEAPONS].flatMap(id=>{
    const w=g.universals[id],spec=FOREST_WEAPONS[id];
    if(!w||s.player.upgrades[spec.card]!==1)return [];
    const quote:ChapterToggleWeapon={kind:"weapon",runId:s.recordId!,id,tier:w.tier,enabled:!w.enabled};
    return [{quote,name:spec.name,ready:w.enabled||room}];
  });
}
function forgeLeftmostBest(s:Run){
  const j=s.journey!;
  return j.offers.reduce((best,card,index)=>best<0||card.layers>j.offers[best].layers?index:best,-1);
}
function affordableForgeIndex(s:Run){
  const j=s.journey!,i=forgeLeftmostBest(s),slot=j.offers[i];
  if(!slot||j.rolls>=Number.MAX_SAFE_INTEGER||
    j.gold<forestForgePrice(s)||(s.player.upgrades[slot.id]??0)>=LIMITS.number||
    !eligibleForest(s,"forge").some(c=>c.id===slot.id))return -1;
  return i;
}
export function chapterForgeBatchQuote(s:Run):{quote:ChapterForgeBatch;ready:boolean}|undefined{
  if(!canUseChapterShop(s)||!forestGrowth(s)||!s.journey||!s.wave||!s.journey.offers.length)return;
  const j=s.journey;
  return {ready:affordableForgeIndex(s)>=0,quote:{
    kind:"forge-batch",runId:s.recordId!,serial:j.rolls,wave:s.wave.number,gold:j.gold,rng:s.rng,
    offers:j.offers.map(x=>x.id+":"+x.layers).join(","),
  }};
}
/** These read current real offers without reserving gold, mutating RNG, or simulating a refund. */
export function chapterForgeSingleQuote(s:Run,index:number):{quote:ChapterForgeSingle;ready:boolean}|undefined{
  if(!canUseChapterShop(s)||!forestGrowth(s)||!s.journey||!s.wave||!Number.isSafeInteger(index)||index<0)return;
  const j=s.journey,row=j.offers[index];
  if(!row)return;
  const cost=forestForgePrice(s);
  return {ready:j.gold>=cost&&j.rolls<Number.MAX_SAFE_INTEGER&&
      (s.player.upgrades[row.id]??0)<LIMITS.number&&eligibleForest(s,"forge").some(c=>c.id===row.id),
    quote:{kind:"forge-single",runId:s.recordId!,index,serial:j.rolls,wave:s.wave.number,gold:j.gold,rng:s.rng,id:row.id,layers:row.layers,cost}};
}
export function chapterWeaponUpgradeQuote(s:Run,id:ForestMarketWeapon):{quote:ChapterWeaponUpgrade;ready:boolean}|undefined{
  if(!canUseChapterShop(s)||!forestGrowth(s)||!s.journey)return;
  if(id!==forestCharacter(s.character)?.weapon){
    const weapon=id as UniversalWeaponId;
    if(!FOREST_IMPLEMENTED_WEAPONS.has(weapon)||s.player.upgrades[FOREST_WEAPONS[weapon].card]!==1)return;
  }
  const tier=equippedWeaponRank(s,id),cost=forestWeaponPrice(s,id);
  if(tier!==1&&tier!==2||!Number.isFinite(cost))return;
  return {ready:s.journey.gold>=cost,quote:{kind:"weapon-upgrade",runId:s.recordId!,id,tier,cost,gold:s.journey.gold}};
}
export function applyChapterShopQuote(s:Run,q:ChapterShopQuote){
  if(!canUseChapterShop(s)||q.runId!==s.recordId)return false;
  if(q.kind==="forge-single"){
    const current=chapterForgeSingleQuote(s,q.index);
    return !!current?.ready&&sameQuote(current.quote,q)&&forgeForest(s,q.index);
  }
  if(q.kind==="weapon-upgrade"){
    const current=chapterWeaponUpgradeQuote(s,q.id);
    return !!current?.ready&&sameQuote(current.quote,q)&&buyForestWeapon(s,q.id);
  }
  if(q.kind==="forge-batch"){
    const current=chapterForgeBatchQuote(s);
    if(!current?.ready||!Object.entries(current.quote).every(([k,v])=>q[k as keyof ChapterForgeBatch]===v))return false;
    let completed=0;
    while(completed<CHAPTER_FORGE_BATCH_MAX){
      const i=affordableForgeIndex(s);
      if(i<0||!forgeForest(s,i))break;
      completed++;
    }
    return completed>0;
  }
  if(q.kind!=="weapon")return false;
  const current=chapterWeaponToggles(s).find(x=>x.quote.id===q.id);
  return !!current&&current.ready&&current.quote.enabled===q.enabled&&current.quote.tier===q.tier&&setUniversalActive(s,q.id,q.enabled);
}
