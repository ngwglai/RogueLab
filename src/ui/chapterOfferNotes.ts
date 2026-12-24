import {chapterBalance1224,chapterForgeDescription} from "../core/chapterBalance1224";
import { FOREST_IMPACT_CLOCKS } from "../core/forestImpactClocks";
import { FOREST_IMPACT_TRIAL } from "../core/forestImpactCards";
import {FOREST_ANNIHILATION_POINTS} from "../core/forestAnnihilationCard";
import {FOREST_ATTACK_CARD_RULES} from "../core/forestAttackCards";
import {FOREST_IMPLEMENTED_WEAPONS, implementedForestCard} from "../core/forestCards";
import {forestGrowth} from "../core/forestGrowthState";
import {FOREST_MIRROR_RULES} from "../core/forestMirrorCard";
import {supportsForestCardInRun} from "../core/rulesets";
import type {Run} from "../core/types";
import {FOREST_CARDS, FOREST_WEAPONS, type UniversalWeaponId} from "../data/cards/starlight";
import {UPGRADES} from "../data/content";

// Read-only chapter copy. Descriptions neither populate offers nor decide whether a click succeeds.
const percent=(ratio:number)=>String(Math.round(ratio*100))+"%";
const specific:Readonly<Record<string,string>>={
  time_walker:"自然结束位移时，附近普通怪的行动减慢 "+percent(FOREST_IMPACT_CLOCKS.walkerSlow)+"，持续 "+FOREST_IMPACT_CLOCKS.walkerDuration+" 秒。试行半径 "+FOREST_IMPACT_CLOCKS.walkerRadius+"；首领不吃此项。",
  time_stop:"每 "+FOREST_IMPACT_CLOCKS.stopPeriod+" 秒暂停普通怪及其弹幕 "+FOREST_IMPACT_CLOCKS.stopDuration+" 秒。首领走位只试行减速 "+percent(FOREST_IMPACT_CLOCKS.bossSlow)+"；不改变已锁定招式，玩家、波次和界面照常。",
  starfall:"普攻动作有"+percent(FOREST_IMPACT_TRIAL.starfallChance)+"概率在首个实际受伤敌人处坠击，伤害等于无相之力，算卡牌伤害，不再触发牌。「试行」半径 "+FOREST_IMPACT_TRIAL.starfallRadius+"。",
  repulsion:"冷却结束后，累计实际扣除的生命达到「试行」 "+FOREST_IMPACT_TRIAL.repulseLoss+" 时推开普通敌人。护盾吸收不计，冷却 "+FOREST_IMPACT_TRIAL.repulseCooldown+" 秒。",
  critical_ripple:"普攻或可暴击技能实际扣除生命后，对原目标周围其他敌人造成该次扣血量的"+percent(FOREST_IMPACT_TRIAL.criticalRatio)+"，算卡牌伤害，不触发后续卡牌。「试行」半径 "+FOREST_IMPACT_TRIAL.rippleRadius+"。",
  starlight_pull:"第一次普攻或技能实际扣除生命的位置牵引普通怪。共用 "+FOREST_IMPACT_TRIAL.pullCooldown+" 秒冷却，不拉首领或精英。「试行」半径 "+FOREST_IMPACT_TRIAL.pullRadius+"。",
  life_overflow:"多余的治疗转成专用护盾，上限等于当前最大生命。孤注一掷生效时，治疗只补它的护盾。",
  reflection:"可伤到你的敌弹命中时，"+percent(FOREST_MIRROR_RULES.chance)+"概率免伤并反射，造成原弹幕伤害的"+percent(FOREST_MIRROR_RULES.multiplier)+"（卡牌伤害）。不反射地面或接触伤害。",
  one_life:"生命上限锁为1；获得按原最大生命计算的专用护盾，治疗只补这层盾，盾破仍可能死亡。",
  annihilation:"该次普攻只有一名可命中的战斗敌人时，对它的条件增伤加"+Math.round(FOREST_ANNIHILATION_POINTS*100)+"个百分点。遮挡照常，不转给其他目标。",
  duet:"每次符合条件的普攻有"+percent(FOREST_ATTACK_CARD_RULES.duetChance)+"概率追加一次回声，算卡牌伤害。不重复施法，也不再触发其他普攻牌。",
  // These two cards can enter the real roll today, but the chapter entry has no corresponding controls.
  delayed_gratification:"本入口尚不能放弃本组来换取下次双选。选这张牌目前不会多给一次选择。",
  fate_exchange:"本入口尚无付费取消负面抽取的操作。选这张牌不会自动取消或扣金。",
  life_harvest:"合格的普攻或技能击杀会回血；卡牌伤害的击杀不触发。",
  immortal:"限制单次承伤；与孤注一掷同持时，按锁到1点之前的生命上限计算。",
  healthy_power:"生命较高时提升无相之力；生命下降会失去加成。",
  controlled_prey:"对被减速、冻结或恐惧的敌人增伤；卡牌伤害不享受此加成。",
  blood_opportunity:"累计实际扣血达到门槛后回血；只扣护盾与直接致死不触发。",
  taboo_chant:"第一轮 R 结束后可再放一次，次轮结束后进入延长冷却。",
  golden_rule:"按当前持有金币增加无相之力；花费金币会重新计算加成。",
  midas:"每次升级额外获得金币，按新等级逐级计算。",
  erosion:"降低无相之力，可叠加，能被净化。",
};
const forgeNotes:Readonly<Record<string,string>>={
  haste:"缩短主动技能冷却；不是提高武器攻频。",
  vitality:"提高最大生命，获得时同时治疗。最大生命很高时，额外上限收益递减。",
  speed:"提高移动速度，并缩短闪避冷却；高层时闪避冷却收益递减。",
  critical:"提高暴击率，超过满暴后仍会额外提高暴击伤害。",
  regen:"提高每秒回血；高基础回复时收益递减。",
  pickup:"扩大拾取范围，可叠加。",
  aspect_power:"增加无相之力，按获得层数累加；影响伤害中依赖无相之力的部分。",
  power:"提高普攻和技能的伤害倍率；高基础倍率时收益递减。",
  attack_radius:"扩大受攻击半径属性影响的招式范围；并非所有技能都会变大。",
  weapon_frequency:"提高武器攻频，受常规攻频上限约束；不缩短主动技能冷却。",
  reduction:"提高减伤。此项达到上限后，溢出收益折为增伤。",
  experience:"增加经验获取；高额经验加成时收益递减。",
  crit_damage:"提高暴击伤害；高额时收益递减，超过有效上限的部分转为增伤。",
  boss_damage:"提高对首领的伤害；高额首领增伤时收益递减。",
};
const weaponBehavior:Readonly<Record<UniversalWeaponId,string>>={
  orbGuard:"环绕星体接触敌人时造成伤害，同一目标不是每帧连扣。",
  orbitalSatellite:"跟随卫星向敌人打出穿透激光，可沿线命中多名敌人，实体地形仍可截断。",
  swordArray:"在身边蓄起一轮飞剑，随后射向附近敌人。",
  meteorRain:"向周围密集敌群落下范围流星。",
  smite:"打击范围内当前生命最高的一名敌人。",
  skyCurtain:"光幕横向扫过一片区域，对扫过的敌人造成伤害。",
  ironHammer:"锤击前方一片区域，地形会限制命中。",
  windTome:"向目标方向放出旋风，沿途扫过的敌人受伤。",
};
function weaponDescription(id:UniversalWeaponId){
  return (FOREST_WEAPONS[id].damageType==="attack"?"普攻伤害":"技能伤害")+"。"+weaponBehavior[id];
}

export function chapterDrawNote(s:Run,id:string):string|undefined {
  if(s.phase!=="upgrade"||!s.choices.includes(id))return;
  if(!forestGrowth(s))return UPGRADES.find(c=>c.id===id)?.desc;
  const card=FOREST_CARDS.get(id);
  if(!card||!implementedForestCard(id)||!supportsForestCardInRun(s,id))return;
  if(card.universal)return weaponDescription(card.universal)+"占用1个通用武器栏。";
  // Most entries already have one authoritative in-game description (also used outside this entry).
  return specific[id]??card.desc.replace(/\s*本局常驻，不叠加。$/,"");
}
export function chapterForgeNote(s:Run,index:number):string|undefined {
  const offer=s.journey?.offers[index];
  if(!offer)return;
  if(!forestGrowth(s))return UPGRADES.find(c=>c.id===offer.id)?.desc;
  const card=FOREST_CARDS.get(offer.id);
  if(card?.category!=="forge")return;
  return chapterBalance1224(s)?chapterForgeDescription(card.id)??forgeNotes[card.id]:forgeNotes[card.id];
}
/** Called only for a real Chapter weapon quote, never to invent a purchase. */
export function chapterEquippedWeaponNote(id:UniversalWeaponId,hasNextTier:boolean):string|undefined {
  if(!FOREST_IMPLEMENTED_WEAPONS.has(id))return;
  return weaponDescription(id)+(hasNextTier?"升阶提高这把武器的基础伤害。":"");
}
export function appendChapterOfferNote(button:HTMLButtonElement,note:string|undefined,label=button.textContent?.trim()){
  if(!note||!button.id)return;
  const description=button.ownerDocument.createElement("span");
  description.className="chapter-offer-description";
  description.id=button.id+"-description";
  description.textContent=note;
  button.classList.add("chapter-offer-pick");
  if(label)button.setAttribute("aria-label",label);
  button.setAttribute("aria-describedby",description.id);
  button.append(description);
}
