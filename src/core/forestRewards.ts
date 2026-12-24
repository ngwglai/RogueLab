import {chapterBalance1224,chapterForgeFee,CHAPTER_FORGE_1224} from "./chapterBalance1224";
import { startForestImpactClock } from "./forestImpactClocks";
import type { Run,WeaponId } from "./types";
import { forestCharacter } from "../data/characters";
import { initializeMirrorCard } from "./forestMirrorCard";
import { initializeOverflowShield, initializeOneLifeShield } from "./forestShieldCards";
import { initializeForestAttackCard } from "./forestAttackCards";
import { initializeForestStatusCard } from "./forestStatusCards";
import { initializeForestMobilityCard } from "./forestMobilityCards";
import { initializeForestCooldownCard } from "./forestCooldownCards";
import { initializeForestSustainCard } from "./forestSustainCards";
import { random } from "./math";
import { ensureDeck } from "./deckState";
import { FOREST_CARDS, FOREST_WEAPONS, negativeCards, type UniversalWeaponId } from "../data/cards/starlight";
import { eligibleForest } from "./forestCards";
import { forestGrowth, activeUniversalWeapons, universalCapacity, type UniversalTier } from "./forestGrowthState";
import { applyGrowthHeal, reconcileForestMaxHpAward, syncForestGrowth } from "./forestGrowth";
export type ForestMarketWeapon=UniversalWeaponId|WeaponId;
export const addForestGold=(s:Run,n:number)=>{
  if(s.journey&&Number.isSafeInteger(n)&&n>=0)s.journey.gold=Math.min(1e12,s.journey.gold+n);
};
const shopRank=(s:Run,k:"discount"|"smith")=>s.journey?.ranks[k]||0;
export function forestForgePrice(s:Run,rolls=s.journey?.rolls||0){
  if(chapterBalance1224(s))return chapterForgeFee(rolls,shopRank(s,"discount"));
  return Math.ceil(Math.min(s.mode==="standard"?420:220,70+13*rolls)*(100-3*shopRank(s,"discount"))/100);
}
const pick=<T>(s:Run,items:readonly T[]):T|undefined=>items.length?items[Math.floor(random(s)*items.length)]:undefined;
export function receiveForgeLayers(s:Run,id:string,layers=1){
  if(!forestGrowth(s)||!Number.isSafeInteger(layers)||layers<1||!eligibleForest(s,"forge").some(c=>c.id===id))return false;
  const p=s.player,before=p.maxHp;
  p.upgrades[id]=Math.min(1e12,(p.upgrades[id]||0)+layers);
  reconcileForestMaxHpAward(s,before);
  if(id==="vitality")applyGrowthHeal(s,(chapterBalance1224(s)?CHAPTER_FORGE_1224.vitalityHeal:35)*layers);
  return true;
}
export function randomForgeLayers(s:Run,n:number) {
  const used=new Set<string>();
  for(let i=0;i<n;i++){
    const pool=eligibleForest(s,"forge"),item=pick(s,pool.filter(x=>!used.has(x.id)))??pick(s,pool);
    if(item){used.add(item.id);receiveForgeLayers(s,item.id);}
  }
}
function sample(s:Run,except:readonly string[]){
  const card=pick(s,eligibleForest(s,"forge",except));if(!card)return;
  const r=random(s);return {id:card.id,layers:r<.06?3:r<.29?2:1};
}
export function rollForestBody(s:Run){
  const j=s.journey!;
  j.changed=[];j.offers=[];
  for(let i=0;i<3;i++){const o=sample(s,j.offers.map(x=>x.id));if(o)j.offers.push(o);}
  if(j.ranks.fortune&&j.offers.length&&j.offers.every(x=>x.layers===1))j.offers[0].layers=2;
}
export function rerollForestBody(s:Run,i:number){
  const j=s.journey;
  if(!j?.ranks.rewrite||s.phase!=="playing"||!Number.isInteger(i)||!j.offers[i]||j.changed.includes(i))return false;
  const item=sample(s,j.offers.map(x=>x.id));if(!item)return false;
  j.offers[i]=item;j.changed.push(i);
  if(j.ranks.fortune&&j.offers.every(x=>x.layers===1))item.layers=2;
  return true;
}
export function forgeForest(s:Run,i:number){
  const j=s.journey,p=s.player,offer=j?.offers[i],cost=forestForgePrice(s);
  if(!forestGrowth(s)||!j||s.phase!=="playing"||!Number.isInteger(i)||!offer||j.gold<cost||!eligibleForest(s,"forge").some(x=>x.id===offer.id))return false;
  j.gold-=cost;j.rolls++;
  receiveForgeLayers(s,offer.id,offer.layers+Number(!!p.upgrades.lucky_forge&&random(s)<.20));
  if(p.upgrades.lucky_merchant&&random(s)<.15)addForestGold(s,cost);
  if(j.ranks.breath&&j.rolls%5===0)applyGrowthHeal(s,p.maxHp*.10);
  rollForestBody(s);return true;
}
export function equippedWeaponRank(s:Run,id:ForestMarketWeapon){
  const g=forestGrowth(s);
  if(!g)return s.player.weapons[id as WeaponId]||0;
  const exclusive=forestCharacter(s.character)?.weapon;
  return exclusive===id?s.player.weapons[exclusive]||1:Object.hasOwn(FOREST_WEAPONS,id)&&g.universals[id as UniversalWeaponId]?.enabled?g.universals[id as UniversalWeaponId]!.tier:0;
}
export const forestWeaponPrice=(s:Run,id:ForestMarketWeapon)=>{
  const tier=equippedWeaponRank(s,id);
  return tier===0||tier>=3?Infinity:Math.ceil((tier===1?180:280)*(100-3*shopRank(s,"smith"))/100);
};
export function buyForestWeapon(s:Run,id:ForestMarketWeapon) {
  const g=forestGrowth(s),j=s.journey,fee=forestWeaponPrice(s,id);
  if(!g||!j||s.phase!=="playing"||fee>j.gold)return false;
  const tier=equippedWeaponRank(s,id)+1 as UniversalTier;
  if(id===forestCharacter(s.character)?.weapon)ensureDeck(s).baseWeapons[id as WeaponId]=tier;
  else {const w=g.universals[id as UniversalWeaponId];if(!w?.enabled)return false;w.tier=tier;}
  j.gold-=fee;
  if(tier===3&&j.ranks.salvage)addForestGold(s,45);
  syncForestGrowth(s);return true;
}
// Shared ownership-removal hook: scheduled and flying effects cease, settled hits remain historical.
export function clearUniversalInFlight(s:Run,id:UniversalWeaponId){
  const r=forestGrowth(s)?.universalRuntime;
  if(!r)return;
  delete r.clocks[id];
  r.effects=r.effects.filter(f=>f.weapon!==id);
}
export function setUniversalActive(s:Run,id:UniversalWeaponId,enabled:boolean){
  const g=forestGrowth(s),w=g?.universals[id];
  if(!g||!w||w.enabled===enabled||enabled&&activeUniversalWeapons(s).length>=universalCapacity(s))return false;
  w.enabled=enabled;
  if(!enabled)clearUniversalInFlight(s,id);
  syncForestGrowth(s);return true;
}
export function addForestNegative(s:Run,id:string){
  if(!forestGrowth(s)||!negativeCards.some(c=>c.id===id))return false;
  const p=s.player;
  p.upgrades[id]=Math.min(1e12,(p.upgrades[id]||0)+1);
  if(p.upgrades.silver_lining)addForestGold(s,100);
  if(p.upgrades.fate_favor)randomForgeLayers(s,1);
  syncForestGrowth(s);
  return true;
}
function cleanseOne(s:Run){
  const p=s.player,id=pick(s,negativeCards.filter(x=>p.upgrades[x.id]>0))?.id;
  if(!id)return false;
  const before=p.maxHp;
  if(--p.upgrades[id]===0)delete p.upgrades[id];
  reconcileForestMaxHpAward(s,before);return true;
}
export function grantForestCard(s:Run,id:string,polarity:"positive"|"negative"){
  const g=forestGrowth(s);
  if(!g||!eligibleForest(s,polarity).some(x=>x.id===id))return false;
  if(id==="one_life"&&(!Number.isFinite(s.player.maxHp)||s.player.maxHp<=0||s.player.hp<=0))return false;
  const c=FOREST_CARDS.get(id)!,p=s.player,before=p.maxHp;
  if(c.category==="negative")return addForestNegative(s,id);
  if(c.category==="instant"){
    switch(id){
      case "silver_chest":randomForgeLayers(s,2);break;
      case "gold_chest":randomForgeLayers(s,3);break;
      case "forbidden_book":{
        randomForgeLayers(s,3);
        const hex=pick(s,["wither","lead_foot","fragile","silence"]);if(hex)addForestNegative(s,hex);break;
      }
      case "cleanse_light":if(!cleanseOne(s)){applyGrowthHeal(s,p.maxHp*.20);p.shield+=20;}break;
      case "star_baptism":cleanseOne(s);randomForgeLayers(s,1);break;
      default:return false;
    }
    return true; // nested true reward boundaries already reconcile; never apply the effect twice.
  }else if(id==="windfall")addForestGold(s,300);
  else if(c.universal){g.universals[c.universal]={tier:1,enabled:true};p.upgrades[id]=1;}
  else p.upgrades[id]=Math.min(1e12,(p.upgrades[id]||0)+1);
  startForestImpactClock(s,id);
  initializeForestCooldownCard(s, id);
  initializeForestSustainCard(s, id);
  initializeForestMobilityCard(s, id);
  initializeForestStatusCard(s, id);
  initializeForestAttackCard(s,id);
  initializeOverflowShield(s,id);
  initializeOneLifeShield(s,id,before);
  initializeMirrorCard(s,id);
  reconcileForestMaxHpAward(s,before);return true;
}
