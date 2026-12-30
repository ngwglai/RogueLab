import type {Run} from "./types";
/** Local four-chapter balance candidate. All legacy/QA rules remain unchanged. */
export const chapterBalance1224=(s:Pick<Run,"chapterEdition">)=>s.chapterEdition==="chapters-complete-v1";
export const CHAPTER_FORGE_1224={
  vitality:32,vitalityHeal:28,speed:16,critical:.075,regen:.52,pickup:65,aspect_power:6,power:.15,
  attack_radius:.075,weapon_frequency:.09,reduction:.08,experience:.12,crit_damage:.21,boss_damage:.18,haste:.09
} as const;
export const chapterForgeCurve=(rolls:number)=>70+13*rolls+1.35*Math.max(0,rolls-8)**2;
export const chapterForgeLayers=(n:number)=>n<=5?n:5+5*Math.log1p((n-5)/5);
export function chapterForgeFee(rolls:number,discount:number){
 return Math.min(1e12,Math.ceil(chapterForgeCurve(rolls)*(100-3*discount)/100));
}
const F=CHAPTER_FORGE_1224;
const pct=(n:number)=>Number((100*n).toFixed(3))+"%";
const desc:Record<string,string>={
 haste:"技能急速 +"+pct(F.haste)+"，冷却时间除以（1+总急速）。",
 vitality:"最大生命 +"+F.vitality+"，每层立即回复 "+F.vitalityHeal+" 生命；基础总值超过2000后仍递减。与回复合计每有效层对首领普攻和技能增伤2%，最多18%。",
 speed:"移动速度 +"+F.speed+"，兼有闪避冷却收益（单层收益降低）。",
 critical:"暴击率 +"+pct(F.critical)+"，超过100%仍增加暴击额外伤害。",
 regen:"每秒生命回复 +"+F.regen+"，基础每秒回复超过10后仍递减。与生命合计每有效层对首领普攻和技能增伤2%，最多18%。",
 pickup:"拾取半径 +"+F.pickup+"。",
 aspect_power:"无相之力 +"+F.aspect_power+"。",
 power:"全伤害系数 +"+pct(F.power)+"，基础伤害系数超过3后仍递减。",
 attack_radius:"攻击半径系数 +"+pct(F.attack_radius)+"，仅影响适用技能。",
 weapon_frequency:"武器攻击频率 +"+pct(F.weapon_frequency)+"，常规攻频上限仍为3倍。",
 reduction:"减伤 +"+pct(F.reduction)+"，本项最多提供60%，溢出仍转化为全伤害。",
 experience:"经验获取 +"+pct(F.experience)+"，同类加成超过200%后仍递减。",
 crit_damage:"普攻暴击倍率 +"+F.crit_damage+"，额外倍率超过2后仍递减，基础暴击上限6倍。",
 boss_damage:"对首领条件增伤区 +"+pct(F.boss_damage)+"，同类加成超过200%后仍递减。",
};
export function chapterForgeDescription(id:string){
 return desc[id]===undefined?undefined:("前5层每层基础贡献："+desc[id]+" 第6层起，同一属性收益逐步对数递减。");
}

// A bounded boss-only outlet for defensive builds. No effect on ordinary enemies or card hits.
export function chapterGuardBonus(vitality:number,regen:number){
  return Math.min(.18,.02*(chapterForgeLayers(vitality)+chapterForgeLayers(regen)));
}
// Keep the existing first 100 purchases. Compress only the late endless tail.
export function chapterEndlessGain(rolls:number){
  const x=Math.log1p(rolls/25), knee=Math.log(5);
  return 1+(rolls<=100?x:knee+Math.log1p(x-knee));
}
