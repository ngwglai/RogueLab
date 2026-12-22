import {masteryQaMode} from "./privateMasteryMode";
import { validForestImpactCards, type ForestImpactState } from "./forestImpactCards";
import type { Run } from "./types";
import { validForestMirrorCard } from "./forestMirrorCard";
import { validForestShieldCards, type ForestOneLifeShield } from "./forestShieldCards";
import { validForestAttackCards, type ForestAttackCards } from "./forestAttackCards";
import { validForestFocus, type ForestFocusStreak } from "./forestFocusCard";
import { validForestStatusCards } from "./forestStatusCards";
import { validForestMobilityCards, type ForestMobilityState } from "./forestMobilityCards";
import { validForestSustainCards } from "./forestSustainCards";
import { validateForestCooldownCards, validateForestTabooChant, type ForestCooldownCardState, type ForestTabooChant } from "./forestCooldownCards";
import { FOREST_CARDS, FOREST_WEAPONS, universalIds, type UniversalWeaponId } from "../data/cards/starlight";
import { validUniversalRuntime, type UniversalRuntime } from "./forestUniversalState";

import { FOREST_SAMPLE_RULESET, supportsForestCardInRun } from "./rulesets";
export const FOREST_RULESET=FOREST_SAMPLE_RULESET;
export type ForestSource="drop"|"level"|"boss"|"talent";
export type UniversalTier=1|2|3;
export interface ForestOffer { source:ForestSource; polarity:"positive"|"negative";picks:1|2;privateCutSpent?:true; }
export interface ForestGrowthState{
  schema:1;
  levels:number;
  pendingLevels:number;
  pendingBosses:number;
  bossMask:number;
  lastBossOrdinal:number;
  deferred:boolean;
  offers?:ForestOffer;
  chosenInDraw:string[];
  privateCutCount?:number;
  universalRuntime?: UniversalRuntime;
  universals:Partial<Record<UniversalWeaponId,{tier:UniversalTier;enabled:boolean}>>;
  forcedCrit:boolean;
  huntFromAttack?: number;
  bloodLossRatio?: number;
  lastHurt:number;
  lastDash:number;
  qCasts:number;
  cooldownCards?: ForestCooldownCardState;
  tabooChant?: ForestTabooChant;
  talismanNextAt?: number;
  focusStreak?: ForestFocusStreak;
  attackCards?: ForestAttackCards;
  overflowShield?: number;
  mirrorContacts?: number;
  oneLifeShield?: ForestOneLifeShield;
  mobilityCards?: ForestMobilityState;
  impactCards?: ForestImpactState;
}
export const MIN_RNG=1e12;
/** Prevent a reissued same-version Save from replacing a newer private cut with a pre-cut frame. */
export const keepsPrivateStarCut=(a:Run,b:Run)=>
  !masteryQaMode()||
  (forestGrowth(b)?.privateCutCount??0)>=(forestGrowth(a)?.privateCutCount??0);
export const forestMarked=(s:Run):boolean=>(s as Run&{ruleset?:unknown}).ruleset===FOREST_RULESET;
export function forestGrowth(s:Run):ForestGrowthState|undefined {
  return forestMarked(s)?s.journey?.growth:undefined;
}
export function anotherForestId(s:Run){
  if(!Number.isSafeInteger(s.nextId)||s.nextId<1||s.nextId>=MIN_RNG) return;
  return s.nextId++;
}
export function initForestGrowth(s:Run):ForestGrowthState|undefined {
  if(!forestMarked(s)||!s.journey) return;
  return s.journey.growth??={
    schema:1,levels:Math.max(0,s.player.level-1),pendingLevels:0,pendingBosses:0,bossMask:0,lastBossOrdinal:0,deferred:false,
    chosenInDraw:[],universals:{},forcedCrit:false,lastHurt:0,lastDash:0,qCasts:0
  };
}
export type ActiveUniversal={id:UniversalWeaponId;tier:UniversalTier;enabled:true};
export function activeUniversalWeapons(s:Run):ActiveUniversal[]{
  const g=forestGrowth(s);
  return !g?[]:universalIds.flatMap(id=>{
    const w=g.universals[id];
    return w?.enabled?[{id,tier:w.tier,enabled:true as const}]:[];
  });
}
export function universalCapacity(s:Run){
  return 3+Number(!!s.journey?.ranks.arsenalSlots)+Number(!!s.player.upgrades.rack_expansion);
}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const int=(n:unknown,min=0,max=MIN_RNG)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const nonneg=(n:unknown,max=MIN_RNG)=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=max;
const slots=(value:unknown,n:number)=>Array.isArray(value)&&value.length<=n&&new Set(value).size===value.length&&value.every(v=>int(v,0,n-1));
export function validGrowthState(s:Run):boolean {
  const j=s.journey, g=forestGrowth(s);
  if(!forestMarked(s))return j?.growth===undefined;
  if(!j||!object(g)||g.schema!==1||!object(g.universals)||!Number.isSafeInteger(s.player?.level)
    ||g.levels!==s.player.level-1||!int(g.pendingLevels,0,Math.floor(s.player.level/4))
    ||!int(g.pendingBosses,0,s.bossIndex)||!int(g.lastBossOrdinal,0,s.bossIndex)||!int(g.bossMask,0,15)
    ||typeof g.deferred!=="boolean"||typeof g.forcedCrit!=="boolean"
    ||!nonneg(g.lastHurt,s.time)||!nonneg(g.lastDash,s.time)||!int(g.qCasts)
    ||!Array.isArray(g.chosenInDraw)||g.chosenInDraw.length>1||new Set(g.chosenInDraw).size!==g.chosenInDraw.length
    ||!g.chosenInDraw.every(x=>typeof x==="string"&&FOREST_CARDS.has(x)&&supportsForestCardInRun(s,x))
    ||!Array.isArray(s.choices)||s.choices.length>3||new Set(s.choices).size!==s.choices.length
    ||!Array.isArray(j.offers)||j.offers.length>3||new Set(j.offers.map(r=>r?.id)).size!==j.offers.length
    ||!j.offers.every(r=>object(r)&&int(r.layers,1,3)&&FOREST_CARDS.get(r.id)?.category==="forge")
    ||!slots(j.rerolled,3)||!slots(j.changed,3))return false;
  if(Object.hasOwn(g,"privateCutCount")&&(!masteryQaMode()||!int(g.privateCutCount,1)))return false;
  if(s.phase==="upgrade"){
    if(!object(g.offers)||!["drop","level","boss","talent"].includes(g.offers.source)
      ||!(g.offers.picks===1||g.offers.picks===2)||!["positive","negative"].includes(g.offers.polarity)
      ||(g.offers.polarity==="negative"&&(g.offers.picks!==1||g.offers.source!=="drop"))
      ||(Object.hasOwn(g.offers,"privateCutSpent")&&(!masteryQaMode()||
        g.offers.privateCutSpent!==true||g.offers.polarity!=="positive"||g.offers.picks!==2||
        g.chosenInDraw.length!==1||!g.privateCutCount||s.choices.includes(g.chosenInDraw[0])))
      ||g.chosenInDraw.length>=g.offers.picks||!s.choices.length
      ||!s.choices.every(x=>{
        const c=FOREST_CARDS.get(x);
        return !!c&&(g.offers!.polarity==="negative"?c.category==="negative":["positive","instant","mastery-part"].includes(c.category));
      })) return false;
  }else if(g.offers!==undefined||g.chosenInDraw.length||s.choices.length) return false;
  if(!Object.entries(g.universals).every(([id,w])=>{
    const spec=FOREST_WEAPONS[id as UniversalWeaponId];
    return Object.hasOwn(FOREST_WEAPONS,id)&&object(w)&&int(w.tier,1,3)&&typeof w.enabled==="boolean"&&s.player.upgrades[spec.card]===1;
  })||activeUniversalWeapons(s).length>universalCapacity(s)
    ||!universalIds.every(id=>Boolean(g.universals[id])===Boolean(s.player.upgrades[FOREST_WEAPONS[id].card])))return false;
  return validForestImpactCards(s,g) && validateForestCooldownCards(s, g) && validateForestTabooChant(s, g) && validForestSustainCards(s, g) && validForestMobilityCards(s, g) && validForestStatusCards(s, g) && validForestFocus(s, g) && validForestAttackCards(s, g) && validForestShieldCards(s, g) && validForestMirrorCard(s, g) &&
    (g.universalRuntime===undefined||validUniversalRuntime(s,g.universalRuntime));
}
