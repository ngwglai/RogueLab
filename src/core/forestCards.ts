import {MASTERY,MASTERY_PATHS} from "../data/cards/starlight";
import {naturalMasteryRun} from "./forestMasteryPrivate";
import {hasNaturalCutTarget} from "./forestStarCut";
import { FOREST_CARDS, forgeCards, negativeCards, type ForestCard, type UniversalWeaponId } from "../data/cards/starlight";
import { forestGrowth, activeUniversalWeapons, universalCapacity } from "./forestGrowthState";
import type { Run } from "./types";
import { forestImpactTrialEnabled, isForestImpactCard } from "./forestImpactCards";
import { supportsForestCardInRun } from "./rulesets";

const compatible=new Set([
  "life_harvest","immortal","after_e","steady_fight","strong_body",
  "long_dash","distant_pickup","star_dash","dodge_response","shadowstep","perfect_dodge",
  "mana_return","echo_q","extreme_focus","final_overture","ultimate_hunter","taboo_chant",
  "one_life","life_overflow","reflection","blood_hunt","blood_opportunity","debuff_resistance","talisman","focus_stars","triple_beat","barrage","annihilation","duet",
  "soul_return","death_refusal",
  "last_stars","final_verdict","close_combat","silver_chest","gold_chest","forbidden_book","cleanse_light","star_baptism",
  "golden_rule","lucky_forge","fate_favor","spell_crit","unhurt","boss_dominion","life_barrier","grit","low_hp_fury",
  "midas","lucky_merchant","collector","rack_expansion","delayed_gratification","fate_exchange","glass_cannon","heavy_armor",
  "storm_freq","bully","elite_hunter","healthy_power","lone_army","after_battle_rest","light_kit","hard_shield","emergency_exit",
  "windfall","loot_bonus","dual_arms","fully_armed","controlled_prey","healthy_regen","economy_wave","silver_lining",
]);
export const FOREST_IMPLEMENTED_WEAPONS:ReadonlySet<UniversalWeaponId>=new Set<UniversalWeaponId>(["orbGuard","orbitalSatellite","swordArray","meteorRain","smite","skyCurtain","ironHammer","windTome"]);
export const filterForestCard=(id:string)=>FOREST_CARDS.get(id);
export function implementedForestCard(id:string){
  const c=FOREST_CARDS.get(id);
  return !!c&&(c.category==="forge"||c.category==="negative"||compatible.has(id)||(isForestImpactCard(id)&&forestImpactTrialEnabled())||!!c.universal&&FOREST_IMPLEMENTED_WEAPONS.has(c.universal));
}
export function eligibleForest(s:Run,polarity:"positive"|"negative"|"forge",exclude:readonly string[]=[]):ForestCard[]{
  const g=forestGrowth(s);if(!g)return [];
  const all=polarity==="forge"?forgeCards:polarity==="negative"?negativeCards:FOREST_CARDS.values();
  const ignore=new Set(exclude),u=s.player.upgrades,room=activeUniversalWeapons(s).length<universalCapacity(s);
  return Array.from(all).filter(c=>{
    const natural=naturalMasteryRun(s);
    const part=natural&&c.category==="mastery-part"&&!MASTERY_PATHS.some(k=>u[MASTERY[k].result]===1);
    const cut=natural&&c.id==="star_cut"&&!g.offers?.privateCutSpent&&hasNaturalCutTarget(s);
    if(ignore.has(c.id)||(!implementedForestCard(c.id)&&!part&&!cut)||!supportsForestCardInRun(s,c.id)||s.player.level<c.level||(c.maxStacks!==null&&(u[c.id]||0)>=c.maxStacks)||!c.requires.every(id=>!!u[id]))return false;
    if(polarity==="forge")return c.category==="forge";
    if(polarity==="negative")return c.category==="negative";
    return (c.category==="positive"||c.category==="instant"||c.category==="mastery-part")&&(!c.universal||(!g.universals[c.universal]&&room));
  });
}
