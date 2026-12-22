import { LIMITS } from "../data/content";
import { FOREST_MEILU_ID } from "../data/characters";
import { FOREST_SKILLS, forestSkill } from "../data/forestSkills";
import { forestCombat } from "./forestCombatState";
import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET, supportsForestCardTimeline } from "./rulesets";
import type { Run } from "./types";

export const FOREST_COOLDOWN_CARD_RULES = Object.freeze({
  manaEvery: 10, manaRefund: 0.5,
  echoChance: 0.30,
  overtureEvery: 5, overtureRemainingFactor: 0.80,
  hunterPerBoss: 0.08, hunterMaxBosses: 5, tabooCooldown: 1.50,
});
const keys = {
  mana_return: "manaKills",
  echo_q: "echoCasts",
  final_overture: "overtureCasts",
  ultimate_hunter: "hunterBosses",
} as const;
type TrackedCard = keyof typeof keys;
export interface ForestCooldownCardState {
  schema: 1;
  manaKills?: number;
  echoCasts?: number;
  overtureCasts?: number;
  hunterBosses?: number;
}
export type ForestTabooChant = {stage:"first";started:number}|{stage:"ready"}|
  {stage:"second";started:number;normal:number};
const owner = (s: Run) => s.ruleset === FOREST_SAMPLE_RULESET ? s.journey?.growth : undefined;
const keyFor = (id: string) => Object.hasOwn(keys, id) ? keys[id as TrackedCard] : undefined;

/** Called by the true grant transaction, never by loading or reading stats. */
export function initializeForestCooldownCard(s: Run, id: string) {
  const k = keyFor(id), g = owner(s);
  if (k && g && s.player.upgrades[id] === 1) (g.cooldownCards ??= { schema: 1 })[k] ??= 0;
}

function held(s: Run, id: TrackedCard) {
  const step = owner(s)?.cooldownCards;
  return step && s.player.upgrades[id] === 1 && Object.hasOwn(step, keys[id])
    ? step : undefined;
}
/** Game PRNG lane, derived from this acquisition's confirmed Q count. No wave/draw RNG. */
function echoRoll(seed: number, ordinal: number) {
  let h = (seed ^ Math.imul(ordinal | 0, 0x9e3779b9) ^
    Math.imul(Math.floor(ordinal / 0x100000000), 0x27d4eb2f) ^ 0x615d2b18) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}
/** Only called by a confirmed manual Q, after the actual cast wrote normal cooldown. */
export function forestCooldownAfterQ(s: Run) {
  const p = s.player, r = FOREST_COOLDOWN_CARD_RULES;
  const echo = held(s, "echo_q");
  if (echo && echo.echoCasts! < 1e12) {
    ++echo.echoCasts!;
    if (echoRoll(s.seed, echo.echoCasts!) < r.echoChance) p.cooldowns[0] = 0;
  }
  const overture = held(s, "final_overture");
  if (overture && ++overture.overtureCasts! === r.overtureEvery) {
    overture.overtureCasts = 0;
    p.cooldowns[2] = Math.max(0, p.cooldowns[2] * r.overtureRemainingFactor);
  }
}
/** True non-card kill callback already excludes rewardless summons and attackable props. */
export function forestCooldownAfterKill(s: Run) {
  const step = held(s, "mana_return"), r = FOREST_COOLDOWN_CARD_RULES;
  if (!step || ++step.manaKills! < r.manaEvery) return;
  step.manaKills = 0;
  for (const slot of [0, 1])
    s.player.cooldowns[slot] = Math.max(0, s.player.cooldowns[slot] - r.manaRefund);
}
/** Only after a new rewarded boss ordinal, with real attack/skill death provenance. */
export function creditForestCooldownBoss(s: Run) {
  const step = held(s, "ultimate_hunter"), limit = FOREST_COOLDOWN_CARD_RULES.hunterMaxBosses;
  if (step && step.hunterBosses! < limit) ++step.hunterBosses!;
}
export function forestRBaseCooldownScale(s: Run) {
  const count = held(s, "ultimate_hunter")?.hunterBosses ?? 0;
  return 1 - FOREST_COOLDOWN_CARD_RULES.hunterPerBoss * count;
}
/**
 * Both E and R consume one normal cooldown second per effective engine second.
 * Q gets one additional second only for the part of the step during which both remain cooling.
 * Keeps legacy arrays and every non-Q clock on the existing path.
 */
export function tickForestCooldownCards(s: Run, dt: number) {
  const p = s.player;
  if (!owner(s) || s.player.upgrades.extreme_focus !== 1) {
    p.cooldowns = p.cooldowns.map((cd) => Math.max(0, cd - dt));
    return;
  }
  const overlap = Math.max(0, Math.min(dt, p.cooldowns[1], p.cooldowns[2]));
  p.cooldowns = p.cooldowns.map((cd, i) => Math.max(0, cd - (i === 0 ? dt + overlap : dt)));
}
export function validateForestCooldownCards(s: Run, g: ForestGrowthState) {
  const required = Object.entries(keys).filter(([id]) => s.player.upgrades[id] === 1).map(([, k]) => k);
  const state = g.cooldownCards;
  if (required.length === 0) return state === undefined;
  if (!state || typeof state !== "object" || Array.isArray(state) || state.schema !== 1 ||
      Object.keys(state).length !== required.length + 1 ||
      !Object.hasOwn(state, "schema") || !required.every((k) => Object.hasOwn(state, k))) return false;
  const cap = {
    manaKills: Math.min(FOREST_COOLDOWN_CARD_RULES.manaEvery - 1, s.stats.kills),
    overtureCasts: Math.min(FOREST_COOLDOWN_CARD_RULES.overtureEvery - 1, g.qCasts),
    echoCasts: g.qCasts,
    hunterBosses: Math.min(FOREST_COOLDOWN_CARD_RULES.hunterMaxBosses, s.stats.bosses),
  };
  return required.every((k) => Number.isSafeInteger(state[k]) && state[k]! >= 0 && state[k]! <= cap[k]);
}

const ownsTaboo=(s:Run)=>!!owner(s)&&supportsForestCardTimeline(s,"taboo_chant")&&s.player.upgrades.taboo_chant===1;
export const forestTabooStage=(s:Run)=>ownsTaboo(s)?owner(s)?.tabooChant?.stage:undefined;
export const forestRRecastLocked=(s:Run)=>{
  const stage=forestTabooStage(s);
  return stage==="first"||stage==="second";
};
/** Called exactly once after the role's real manual R cast spends its ordinary cooldown. */
export function forestTabooAfterRStart(s:Run) {
  const g=owner(s),p=s.player;
  if(!g||!ownsTaboo(s)||!Number.isFinite(p.cooldowns[2])||p.cooldowns[2]<=0)return;
  if(g.tabooChant===undefined)g.tabooChant={stage:"first",started:s.time};
  else if(g.tabooChant.stage==="ready")
    g.tabooChant={stage:"second",started:s.time,normal:Math.min(LIMITS.number,p.cooldowns[2])};
  else return;
  // Neither active animation is a cooldown interval or an early recast opportunity.
  p.cooldowns[2]=0;
}
/** Native completion leases; the timestamp is codec evidence, never a scheduler. */
function ultimateDeadline(s: Run) {
  const f=forestCombat(s);
  return f?.luna?.r?.at || f?.feiye?.frenzyUntil || f?.meilu?.rUntil ||
    f?.volleyUntil || f?.stormUntil || 0;
}
/** Called after the role has finished its committed native action and cleared its lease. */
export function forestTabooAfterRFinish(s:Run,normal:number) {
  const g=owner(s),v=g?.tabooChant;
  if(!g||!ownsTaboo(s)||!v||ultimateDeadline(s))return normal;
  if(v.stage==="first"){
    g.tabooChant={stage:"ready"};
    return 0;
  }
  if(v.stage==="second"){
    delete g.tabooChant;
    return Math.min(LIMITS.number,v.normal*FOREST_COOLDOWN_CARD_RULES.tabooCooldown);
  }
  return normal;
}
export function resetForestTabooChant(s:Run) {
  const g=owner(s);
  if(g)delete g.tabooChant;
}
export function validateForestTabooChant(s:Run,g:ForestGrowthState) {
  const v=g.tabooChant,f=forestCombat(s);
  if(!ownsTaboo(s))return v===undefined;
  const ends=ultimateDeadline(s);
  // Legally acquiring the card during an already running pre-card R doesn't rewrite that cast.
  if(v===undefined)return !ends||s.player.cooldowns[2]>0;
  if(!v||typeof v!=="object"||Array.isArray(v)||s.player.cooldowns[2]!==0)return false;
  if(v.stage==="ready")return !ends&&Object.keys(v).length===1;
  if(v.stage!=="first"&&v.stage!=="second")return false;
  const skill=forestSkill(s,2);
  // MeiLu can purchase another rank while an old conversion still owns its original deadline.
  const spans=f?.luna ? [skill?.charge] :
    f?.meilu ? (FOREST_SKILLS[FOREST_MEILU_ID][2].duration) : [skill?.duration];
  return ends>0&&Number.isFinite(v.started)&&v.started>=0&&v.started<=s.time&&
    (!f?.luna?.r||f.luna.r.from===v.started)&&
    spans.some(span=>span!==undefined&&span>0&&Math.abs(ends-v.started-span)<1e-7)&&
    (v.stage==="first"?Object.keys(v).length===2:
      Object.keys(v).length===3&&Number.isFinite(v.normal)&&v.normal>0&&v.normal<=LIMITS.number);
}
