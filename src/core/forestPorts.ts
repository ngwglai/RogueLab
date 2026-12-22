// This port connects the optional forest growth owner to the typed battle transactions;
// neither owner imports World, and ordinary encounters never receive this port.
import { forestImpactOnHit, forestRepulseAfterHpLoss } from "./forestImpactCards";
import { spendForestShields } from "./forestShieldCards";
import { settleForestOrdinaryAttack } from "./forestAttackCards";
import { confirmForestFocusContact } from "./forestFocusCard";
import { baselineForestNumbers, type ForestGrowthHooks } from "./forestCombatGrowth";
import { forestGrowth } from "./forestGrowthState";
import { forestCooldownAfterKill, forestRBaseCooldownScale, forestTabooAfterRFinish } from "./forestCooldownCards";
import { spendForestHunt } from "./forestSustainCards";
import {
  applyGrowthHeal,
  conditionalDamageMultiplier,
  growthDamageLimit,
  growthForcedCrit,
  growthStats,
  onGrowthCast,
  onGrowthHit,
  onGrowthHpLoss,
} from "./forestGrowth";

export const playableForestGrowth: ForestGrowthHooks = {
  read(s) {
    const n = growthStats(s);
    if (!n) return baselineForestNumbers(s);
    return {
      power: n.power,
      allDamage: n.allDamage,
      attackDamageMultiplier: n.attackMultiplier,
      skillDamageMultiplier: n.skillMultiplier,
      attackRangeMultiplier: n.attackRadiusMultiplier,
      attackFrequencyMultiplier: n.weaponFrequency,
      skillHaste: 1 / n.cooldownMultiplier - 1,
      cooldownMultiplier: n.cooldownMultiplier,
      speed: n.speed,
      regen: n.regen,
      pickupRadius: n.pickupRadius,
      critChance: n.critChance,
      reduction: n.reduction,
      normalCritMultiplier: n.normalCritMultiplier,
      skillCritMultiplier: n.skillCritMultiplier,
      canSkillCrit: n.canSkillCrit,
      incomingMultiplier: n.incomingMultiplier,
      incomingFrailMultiplier: n.incomingMultiplier,
      endlessMultiplier: n.endlessMultiplier,
    };
  },
  conditional(s, hit, enemy, origin) {
    return conditionalDamageMultiplier(s, enemy, hit.kind, origin,hit.direct,hit.solo);
  },
  onHit(s, hit) {
    onGrowthHit(s, hit);
    return forestImpactOnHit(s,hit,()=>growthStats(s)?.power??0);
  },
  startAttack(s, action) {
    const result=settleForestOrdinaryAttack(s,action);
    return {damageMultiplier:result.factor,duplicate:result.duetOrdinal!==undefined,starfall:false,duetOrdinal:result.duetOrdinal};
  },
  onCast: onGrowthCast,
  onDirectContact: confirmForestFocusContact,
  onKill(s, outcome) {
    const g = forestGrowth(s);
    if (!g) return;
    if (outcome.kind === "card") return;
    if (s.player.upgrades.life_harvest) applyGrowthHeal(s, 0.3);
    forestCooldownAfterKill(s);
  },
  rCooldownScale: forestRBaseCooldownScale,
  finishR: forestTabooAfterRFinish,
  forcedCrit: growthForcedCrit,
  spendForcedCrit: spendForestHunt,
  heal: applyGrowthHeal,
  absorb: spendForestShields,
  limit: (s) => growthDamageLimit(s, Infinity),
  postHpLoss(s, amount) {
    const repulse=forestRepulseAfterHpLoss(s,amount);
    onGrowthHpLoss(s, amount);
    return repulse;
  },
};
