import type {ForestGrowthState} from "./forestGrowthState";
import {FOREST_SAMPLE_RULESET,supportsForestCardInRun} from "./rulesets";
import type {Run} from "./types";

const g=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const owns=(s:Run,id:string)=>!!g(s)&&supportsForestCardInRun(s,id)
  &&s.player.upgrades[id]===1;
const overflowOf=(s:Run)=>owns(s,"life_overflow")?g(s)?.overflowShield:undefined;
export interface ForestOneLifeShield {basis:number;balance:number}
const lockOf=(s:Run)=>owns(s,"one_life")?g(s)?.oneLifeShield:undefined;
const oneLifeCap=(basis:number)=>3*basis;
export const forestOneLifeBasis=(s:Run)=>lockOf(s)?.basis;
export function initializeOneLifeShield(s:Run,id:string,basis:number){
  const owner=g(s);
  if(id!=="one_life"||!owns(s,id)||!owner||owner.oneLifeShield)return;
  owner.oneLifeShield={basis,balance:oneLifeCap(basis)};
  s.player.shield+=owner.oneLifeShield.balance;
  s.player.hp=1;
}
/** A real heal goes exclusively into the owned shield, not HP or rehealed overflow. */
export function creditOneLifeShield(s:Run,healing:number){
  const own=lockOf(s);
  if(!own)return undefined;
  if(!Number.isFinite(healing)||healing<=0||s.player.hp<=0)return 0;
  const granted=Math.min(Math.max(0,oneLifeCap(own.basis)-own.balance),healing);
  own.balance+=granted;
  s.player.shield+=granted;
  return granted;
}
/** Only the existing committed revival boundary calls this (ordinary 50%, soul-return 100%). */
export function reviveForestOneLifeShield(s:Run,fraction:number){
  const own=lockOf(s);
  if(!own)return;
  const restored=oneLifeCap(own.basis)*fraction;
  s.player.shield=Math.max(0,s.player.shield-own.balance)+restored;
  own.balance=restored;
  s.player.hp=1;
}
/** The visible total includes all shield types, but a consumer must settle its actual owner. */
export function finiteOwnedShield(s:Run){
  return Math.min(s.player.shield,Math.max(0,(overflowOf(s)??0)+(lockOf(s)?.balance??0)));
}
export function initializeOverflowShield(s:Run,id:string){
  if(id==="life_overflow"&&owns(s,id))g(s)!.overflowShield??=0;
}
export function creditOverflowShield(s:Run,healingRemainder:number){
  const have=overflowOf(s),p=s.player;
  if(have===undefined||lockOf(s)||!Number.isFinite(healingRemainder)||healingRemainder<=0||p.hp<=0)return 0;
  const granted=Math.min(Math.max(0,p.maxHp-have),healingRemainder);
  g(s)!.overflowShield=have+granted;
  p.shield+=granted;
  return granted;
}
/** Losing max HP may shrink this card, never someone else's shield. */
export function trimOverflowShield(s:Run){
  const have=overflowOf(s),p=s.player;
  if(have!==undefined&&have>p.maxHp){
    g(s)!.overflowShield=p.maxHp;
    p.shield=Math.max(0,p.shield-(have-p.maxHp));
  }
}
/** The approved Cut uses a clone. Remove only the proven, still unspent owner reserve. */
export function relinquishForestShield(s:Run,id:"life_overflow"|"one_life"){
  const owner=g(s);
  if(!owner||!owns(s,id)||!validForestShieldCards(s,owner))return false;
  const key=id==="life_overflow"?"overflowShield":"oneLifeShield";
  const balance=id==="life_overflow"?overflowOf(s):lockOf(s)?.balance;
  if(balance===undefined||balance>s.player.shield)return false;
  s.player.shield-=balance;
  delete owner[key];
  return true;
}
export function spendForestShields(s:Run,received:number){
  const overflow=overflowOf(s),oneLife=lockOf(s);
  if(overflow===undefined&&!oneLife)return undefined;
  const p=s.player,f=s.forestedCombat,exclusive=finiteOwnedShield(s);
  const taken=Math.min(p.shield,received);
  const other=Math.max(0,p.shield-exclusive);
  const guard=Math.min(Math.max(0,f?.guardRemaining??0),other,taken);
  if(f)f.guardRemaining=Math.max(0,f.guardRemaining-guard); // E has always absorbed first
  const reservedDue=Math.max(0,taken-other);
  const overflowPaid=Math.min(overflow??0,reservedDue);
  if(overflow!==undefined)g(s)!.overflowShield=Math.max(0,overflow-overflowPaid);
  if(oneLife)oneLife.balance=Math.max(0,oneLife.balance-Math.max(0,reservedDue-overflowPaid));
  p.shield-=taken;
  return received-taken;
}
export function validForestShieldCards(s:Run,owner:ForestGrowthState){
  const have=owner.overflowShield,own=owner.oneLifeShield,p=s.player,guard=s.forestedCombat?.guardRemaining??0;
  if(owns(s,"life_overflow") ?
    typeof have!=="number"||!Number.isFinite(have)||have<0||have>p.maxHp+1e-7
    : have!==undefined)return false;
  if(owns(s,"one_life") ?
    !own||typeof own!=="object"||Array.isArray(own)||Object.keys(own).length!==2||
    !Number.isFinite(own.basis)||own.basis<=0||own.basis>1e6||!Number.isFinite(own.balance)||
    own.balance<0||own.balance>oneLifeCap(own.basis)+1e-7||p.maxHp!==1||
    !(["dying","revive","reviving","dead"].includes(s.phase)?p.hp===0:p.hp>0&&p.hp<=1)
    : own!==undefined)return false;
  // No overlap or double claiming a single balance as both E and a card.
  return have===undefined&&own===undefined||(have??0)+(own?.balance??0)+guard<=p.shield+1e-7;
}
