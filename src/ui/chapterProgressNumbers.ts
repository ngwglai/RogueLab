import { growthStats } from "../core/forestGrowth";
import { receiveForgeLayers, type ForestMarketWeapon } from "../core/forestRewards";
import type { Run } from "../core/types";
import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";
import { forestSkill } from "../data/forestSkills";

const fmt=new Intl.NumberFormat("zh-CN",{maximumFractionDigits:2});
const n=(v:number)=>fmt.format(v);
type Projection=Readonly<{current:string;next:string}>;
const statFor={
  haste:["主动技能冷却系数","cooldownMultiplier",true],
  vitality:["最大生命","maxHp",false],
  speed:["移动速度","speed",false],
  critical:["普攻暴击率","critChance",true],
  regen:["每秒生命回复","regen",false],
  pickup:["拾取半径","pickupRadius",false],
  aspect_power:["无相之力","power",false],
  power:["全伤害倍率","allDamage",true],
  attack_radius:["攻击距离","attackRange",false],
  weapon_frequency:["职业攻频","attackFrequency",false],
  reduction:["常驻减伤","reduction",true],
  experience:["经验倍率","experienceMultiplier",true],
  crit_damage:["普攻暴击倍率","normalCritMultiplier",true],
} as const;

/** Deterministic guaranteed layers only. No spending, no RNG tick, no predicting a bonus layer/refund. */
export function chapterForgeProjection(s:Run,index:number,cost:number):Projection|undefined{
  const offer=s.journey?.offers[index];
  if(!offer||!Number.isSafeInteger(cost)||cost<0)return;
  const held=s.player.upgrades[offer.id]??0;
  const fallback={current:"当前 "+held+" 层",next:"获得后至少 "+(held+offer.layers)+" 层"};
  if(!Object.hasOwn(statFor,offer.id))return fallback;
  const before=growthStats(s);
  if(!before)return fallback;
  const r=structuredClone(s);
  // Market's own formula for a guaranteed grant; keep uncertainty from Lucky
  // Merchant independent, including the possible change to Golden Rule.
  r.journey!.gold=Math.max(0,r.journey!.gold-cost);
  if(!receiveForgeLayers(r,offer.id,offer.layers))return fallback;
  const after=growthStats(r);
  if(!after)return fallback;
  const [label,use,percent]=statFor[offer.id as keyof typeof statFor];
  const formatted=(v:number)=>n(v*(percent?100:1))+(percent?"%":"");
  return {current:"当前 "+held+" 层 · "+label+" "+formatted(before[use]),
    next:"保底 "+(held+offer.layers)+" 层 · "+label+" "+formatted(after[use])+
      (s.player.upgrades.lucky_forge||s.player.upgrades.lucky_merchant?"（不含随机加层或返金）":"")};
}
export function chapterWeaponProjection(id:ForestMarketWeapon,tier:1|2|3):Projection{
  const universal=Object.hasOwn(FOREST_WEAPONS,id)?FOREST_WEAPONS[id as UniversalWeaponId]:undefined;
  // Current combat's per-tier factor (exclusive/standalone modes both use
  // +0.1 per tier). The UI does not pretend conditional effective DPS is fixed.
  const multiplier=(rank:number)=>n((universal?.coefficient??1)*(1+.10*(rank-1))*100)+"%";
  const label=universal?"基础倍率（无相之力）":"普攻武器倍率（强化前的武器部分）";
  return {current:"当前 "+tier+" 阶 · "+label+" "+multiplier(tier),
    next:tier===3?"已达最高阶":"升至 "+(tier+1)+" 阶 · "+label+" "+multiplier(tier+1)};
}
const stats=[
  ["基础值","base",false],["无相倍率","power",true],["护盾","shield",false],["回复","heal",false],
  ["冷却","cooldown"," 秒"],["持续","duration"," 秒"],["蓄力","charge"," 秒"],
  ["减伤","reduction",true],["强化","amplify",true],["范围","radius",false],
] as const;
export function chapterSkillProjection(s:Run,slot:0|1|2):Projection|undefined{
  const skill=forestSkill(s,slot),id=s.player.skills[slot];
  if(!skill)return;
  const next=forestSkill({...s,player:{...s.player,skillLevels:{...s.player.skillLevels,[id]:skill.level+1}}},slot);
  const asText=(item:NonNullable<typeof skill>,other:NonNullable<typeof skill>)=>stats.flatMap(([label,key,style])=>{
    const a=item[key];if(a===undefined||a===other[key])return [];
    return [label+" "+n(a*(style===true?100:1))+(style===true?"%":style||"")];
  }).join(" · ");
  return {current:"当前 "+skill.level+" 级"+(next&&asText(skill,next)?" · "+asText(skill,next):""),
    next:next&&next.level>skill.level?"升至 "+next.level+" 级"+(asText(next,skill)?" · "+asText(next,skill):""):"已达最高等级"};
}
