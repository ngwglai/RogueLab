import {chapterGuardBonus,chapterEndlessGain,chapterBalance1224,CHAPTER_FORGE_1224,chapterForgeLayers} from "./chapterBalance1224";
import { FOREST_ANNIHILATION_POINTS, hasForestAnnihilation } from "./forestAnnihilationCard";
import { creditOneLifeShield, creditOverflowShield, forestOneLifeBasis, trimOverflowShield } from "./forestShieldCards";
import { forestFocusBonus } from "./forestFocusCard";
import { ENEMIES } from "../data/content";
import { isPrivateChapterRun } from "./chapterRules";
import { studyMultiplier } from "./chapterExperience";
import { forestCharacter } from "../data/characters";
import { feiyeFearUntil } from "./forestFeiyeState";
import { forestCooldownAfterQ, forestTabooAfterRStart } from "./forestCooldownCards";
import { armForestHunt, canSpendForestHunt, forestBloodOpportunity } from "./forestSustainCards";
import { FOREST_CARDS, FOREST_WEAPONS, MASTERY, type UniversalWeaponId } from "../data/cards/starlight";
import type { Enemy,Run,Vec } from "./types";
import { ensureDeck } from "./deckState";
import { forestGrowth, activeUniversalWeapons, universalCapacity } from "./forestGrowthState";
type HitKind="attack"|"skill"|"card";
export const FOREST_GROWTH_TUNING={
  levelPower:3,forgePower:8, goldPower:4,goldPowerSteps:20,midasCoinsPerLevel:3,damageOverflow:.04,closeDistance:155,strikeHealing:.3,repulseAfterHpLoss:40,
} as const;
const soft=(n:number,k:number)=>n<=k?n:k+k*Math.log1p((n-k)/k);
const layer=(s:Run,id:string)=>s.player.upgrades[id]||0;
const rank=(s:Run,id:string)=>(s.journey?.ranks as Record<string,number>|undefined)?.[id]||0;
const bossMemo=new WeakMap<Run,{array:Enemy[];length:number;time:number;refs:Enemy[]}>();
function liveBosses(s:Run) {
  let cached=bossMemo.get(s);
  if(!cached||cached.array!==s.enemies||cached.length!==s.enemies.length||cached.time!==s.time) {
    cached={array:s.enemies,length:s.enemies.length,time:s.time,refs:s.enemies.filter(e=>ENEMIES[e.kind]?.boss)};
    bossMemo.set(s,cached);
  }
  return cached.refs.reduce((q,e)=>q+Number(e.hp>0&&!!ENEMIES[e.kind]?.boss),0);
}
function negativePercent(n:number,p:number){
  const rest=1-3*p;
  return n<=3?1-p*n:rest/(1+(n-3)*p/rest);
}
function mastery(s:Run){
  const u=(id:string)=>layer(s,id)>0;
  const values={power:1,frequency:1,speed:1,attackRadius:1,haste:0};
  for(const side of ["warrior","mage"] as const){
    if(u(MASTERY[side].result)) {
      values.power*=1.20;values.frequency*=side==="warrior"?1.30:1.15;values.speed*=side==="warrior"?1.30:1.15;
      values.attackRadius*=side==="mage"?1.30:1.15;values.haste+=side==="mage"?.30:.15;
      continue;
    }
    const pts=MASTERY[side].parts;
    if(u(pts[0]))values.power*=.85;
    if(u(pts[1]))values.frequency*=side==="warrior"?1.18:.85;
    if(u(pts[2]))values.speed*=side==="warrior"?1.18:.85;
    if(u(pts[3]))values.attackRadius*=side==="mage"?1.18:.85;
    if(u(pts[4]))values.haste+=side==="mage"?.18:-.15;
  }
  return values;
}
export function growthStats(s:Run){
  const g=forestGrowth(s);
  if(!g)return;
  const b=forestCharacter(s.character);
  if(!b)return;
  const p=s.player,u=(id:string)=>layer(s,id), m=mastery(s);
  const tuned=chapterBalance1224(s), f=CHAPTER_FORGE_1224;
  const forge=(id:keyof typeof f,old:number)=>tuned?f[id]*chapterForgeLayers(u(id)):old*u(id);
  const HP0=soft(b.hp+6*rank(s,"body")+forge("vitality",40),2000), heavy=!!u("heavy_armor"), glass=!!u("glass_cannon");
  const maxHp=forestOneLifeBasis(s)!==undefined?1:
    Math.max(Number.EPSILON,Math.min(1e6,HP0*negativePercent(u("wither"),.12)*(heavy?2:1)*(glass?.5:1)));
  const ratio=Math.min(1,p.hp/maxHp), shield=p.shield>0;
  const weaponCount=activeUniversalWeapons(s).length,capacity=universalCapacity(s);
  const equipped=u("dual_arms")?activeUniversalWeapons(s).map(x=>FOREST_WEAPONS[x.id].damageType):[];
  const kindBonus=equipped.includes("attack")&&equipped.includes("skill")?1.15:1;
  const bosses=u("boss_dominion")?Math.min(3,liveBosses(s)):0;
  const red=forge("reduction",.10);
  const critOver=soft(forge("crit_damage",.30),2);
  const critBase=2+rank(s,"precision")*.08;
  const normalCritMultiplier=Math.min(6,critBase+critOver);
  // Sharpening changes ordinary attacks, not the crit multiplier of a native skill.
  // Keep classic/isolated rank consumers and shared overflow calculation unchanged.
  const skillCritMultiplier=rank(s,"precision")&&isPrivateChapterRun(s)?
    Math.min(6,2+critOver):normalCritMultiplier;
  const overflow=Math.max(0,red-.60)/.10+Math.max(0,critBase+critOver-6);
  const collector=u("collector")?Array.from(FOREST_CARDS.values()).reduce((n,c)=>n+Number(!["forge","instant"].includes(c.category)&&u(c.id)>0),0):0;
  const allDamage=Math.min(1e6,(soft(1+forge("power",.20)+.03*rank(s,"power"),3)+Math.log1p(overflow)*FOREST_GROWTH_TUNING.damageOverflow)/(1+.06*u("dim_light"))*
    (1+bosses*.30)*(1+collector*.03)*kindBonus*
    (u("unhurt")?1+Math.min(10,Math.floor(Math.max(0,s.time-g.lastHurt)/5))*.15:1)*
    (u("steady_fight")&&s.time-g.lastDash>=3?1.15:1)*
    (u("lone_army")?1+Math.max(0,capacity-weaponCount)*.08:1)*
    (u("fully_armed")&&weaponCount===capacity?1.15:1));
  const rawPower=b.power+g.levels*FOREST_GROWTH_TUNING.levelPower+forge("aspect_power",FOREST_GROWTH_TUNING.forgePower)+
    (u("golden_rule")?Math.min(FOREST_GROWTH_TUNING.goldPowerSteps,Math.floor(s.journey!.gold/100))*FOREST_GROWTH_TUNING.goldPower:0);
  const power=rawPower*m.power*(glass?2:1)*(u("healthy_power")&&ratio>.8?1.15:1)/(1+.08*u("erosion"));
  const speed=Math.max(Number.EPSILON,(b.speed+5*rank(s,"speed")+forge("speed",22))*m.speed*negativePercent(u("lead_foot"),.08)*
    (heavy?.7:1)*(u("light_kit")&&!shield?1.15:1)*(u("emergency_exit")&&ratio<.3?1.3:1));
  const regen=soft(b.regen+.08*rank(s,"renew")+forge("regen",.65),10)/(1+.12*u("barren"))*(u("healthy_regen")&&ratio>.75?1.5:1)*
    (u("grit")?1+.2*Math.floor((1-ratio)*10):1);
  const regularFrequency=Math.min(u("storm_freq")?4:3,(1+.04*rank(s,"rapid")+forge("weapon_frequency",.12))*m.frequency*(u("storm_freq")?2:1));
  const attackRadiusMultiplier=(1+forge("attack_radius",.10))*m.attackRadius;
  const attackRange=attackRadiusMultiplier*b.attackRange;
  const critChance=b.reduction*0+.08+.01*rank(s,"crit")+forge("critical",.10);
  const reduction=Math.min(.9,b.reduction+Math.min(.60,red)+(heavy?.2:0)+bosses*.20+(u("hard_shield")&&shield?.1:0));
  const cooldownMultiplier=(1+.1*u("silence"))/(1+Math.max(-.30,forge("haste",.12)+.06*rank(s,"haste")+m.haste));
  const pickupRadius=100+forge("pickup",85)+60*Number(!!rank(s,"magnet"));
  return {
    power,rawPower,maxHp,hp:maxHp,speed,regen,pickupRadius,magnet:pickupRadius,
    reduction,critChance,normalCritMultiplier,skillCritMultiplier,canSkillCrit:!!u("spell_crit"),
    attackMultiplier:u("storm_freq")?.60:1,skillMultiplier:1+.05*rank(s,"draw"),allDamage,
    attackRange,attackRadius:attackRange,rangeMultiplier:attackRadiusMultiplier,attackRadiusMultiplier,
    attackFrequency:b.attackFrequency*regularFrequency,weaponFrequency:regularFrequency,cooldownMultiplier,
    experienceMultiplier:(1+soft(forge("experience",.16),2))*studyMultiplier(s)/(1+.08*u("perplexity")),
    incomingMultiplier:1+.15*u("fragile"),
    endlessMultiplier:s.mode==="endless"?(tuned?chapterEndlessGain(s.journey!.rolls):1+(s.journey!.rolls/25)**2):1,
    universalCapacity:capacity,
  };
}
export function conditionalDamageMultiplier(s:Run,e:Enemy,type:HitKind,origin?:Vec,direct=false,solo=false){
  if(!forestGrowth(s)||type==="card")return 1;
  const u=(id:string)=>layer(s,id), eHp=e.hp/Math.max(1,e.maxHp), boss=!!ENEMIES[e.kind]?.boss;
  let bonus=(boss?soft(chapterBalance1224(s)?CHAPTER_FORGE_1224.boss_damage*chapterForgeLayers(u("boss_damage")):.25*u("boss_damage"),2):e.elite?u("elite_hunter")*.50:u("bully")*.20);
  if(boss&&chapterBalance1224(s))bonus+=chapterGuardBonus(u("vitality"),u("regen"));
  if(direct&&!e.forestTarget){
    bonus+=forestFocusBonus(s,e.id);
    if(type==="attack"&&solo&&hasForestAnnihilation(s))bonus+=FOREST_ANNIHILATION_POINTS;
  }
  if(u("last_stars")&&eHp<.25)bonus+=.40;
  if(u("final_verdict")&&eHp<.50)bonus+=.60*(1-Math.max(0,eHp)*2);
  if(u("low_hp_fury"))bonus+=1-Math.min(1,s.player.hp/Math.max(Number.EPSILON,s.player.maxHp));
  if(u("controlled_prey")&&(e.slow>0||e.freeze>0||feiyeFearUntil(s,e.id)>s.time))bonus+=.30;
  if(type==="attack"&&u("close_combat"))bonus+=Math.max(0,1-Math.hypot(e.x-s.player.x,e.y-s.player.y)/FOREST_GROWTH_TUNING.closeDistance);
  return 1+bonus;
}
export function syncForestGrowth(s:Run){
  const n=growthStats(s);
  if(!n)return false;
  const p=s.player,d=ensureDeck(s);
  p.maxHp=n.maxHp;
  p.hp=Math.min(p.maxHp,p.hp);
  trimOverflowShield(s);
  p.speed=n.speed;p.crit=n.critChance;p.regen=n.regen;p.magnet=n.pickupRadius;p.attack=n.allDamage;p.cooldown=n.cooldownMultiplier;
  p.weapons={};
  const exclusive=forestCharacter(s.character)!.weapon;
  p.weapons[exclusive]=Math.min(3,d.baseWeapons[exclusive]||1);
  d.revision=(d.revision+1)%1e12;
  return true;
}
export function applyGrowthHeal(s:Run,value:number){
  if(!Number.isFinite(value)||value<=0||s.player.hp<=0)return 0;
  if(creditOneLifeShield(s,value)!==undefined)return 0;
  const p=s.player, got=Math.min(value,Math.max(0,p.maxHp-p.hp));p.hp+=got;s.stats.healed=Math.min(1e12,s.stats.healed+got);
  creditOverflowShield(s,value-got);
  return got;
}
// A real grant or removal owns this notification. Plain recalculation / storage validation is not a treatment event.
export function reconcileForestMaxHpAward(s:Run,before:number){
  syncForestGrowth(s);
  const delta=s.player.maxHp-before;
  if(forestGrowth(s)&&s.player.upgrades.strong_body&&Number.isFinite(delta)&&delta>0)
    applyGrowthHeal(s,delta*.50);
}
export const growthCooldownMultiplier=(s:Run)=>growthStats(s)?.cooldownMultiplier??1;
export const growthIncomingMultiplier=(s:Run)=>growthStats(s)?.incomingMultiplier??1;
export const growthEndlessMultiplier=(s:Run)=>growthStats(s)?.endlessMultiplier??1;
export const weaponGrowthFrequency=(s:Run,_weapon?:UniversalWeaponId)=>growthStats(s)?.weaponFrequency??1;
export const growthDamageLimit=(s:Run,amount:number)=>forestGrowth(s)&&layer(s,"immortal")?Math.min(amount,(forestOneLifeBasis(s)??s.player.maxHp)*.2):amount;
export function growthForcedCrit(s:Run,kind:HitKind,action?:number) {
  return kind==="attack"&&canSpendForestHunt(s, action);
}
export type GrowthHit={kind:HitKind;attackId?:number;targetId:number;actualDamage:number;critical:boolean;killed?:boolean;direct?:boolean;rewardBearing?:boolean};
export function onGrowthHit(s:Run,e:GrowthHit){
  if(e.killed&&e.kind==="attack"&&e.critical&&e.direct&&e.rewardBearing&&e.actualDamage>0)
    armForestHunt(s, e.attackId);
}
export function onGrowthCast(s:Run,e:{slot:number;id?:number}){
  const g=forestGrowth(s);
  if(!g)return;
  if(e.slot===0){
    g.qCasts=Math.min(1e12,g.qCasts+1);
    forestCooldownAfterQ(s);
  }
  if(e.slot===1&&layer(s,"after_e"))applyGrowthHeal(s,s.player.maxHp*.05);
  if(e.slot===2)forestTabooAfterRStart(s);
}
export function onGrowthHpLoss(s:Run,loss:number) {
  const g=forestGrowth(s);
  if(g&&loss>0){
    g.lastHurt=s.time;
    const recovery=forestBloodOpportunity(s, loss);
    if(recovery>0)applyGrowthHeal(s,recovery);
  }
}
export function onGrowthDash(s:Run){const g=forestGrowth(s);if(g)g.lastDash=s.time;}
