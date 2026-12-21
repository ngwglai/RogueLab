import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import type { Run } from "./types";

export const FOREST_SUSTAIN_RULES = Object.freeze({
  lossThreshold: 1,
  lossHealFraction: 0.5,
});

const growth = (s: Run) => s.ruleset === FOREST_SAMPLE_RULESET ? s.journey?.growth : undefined;
const legalAttack = (s: Run, value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value < s.nextId;

export function initializeForestSustainCard(s: Run, id: string) {
  const g = growth(s);
  if (g && id === "blood_opportunity" && s.player.upgrades[id] === 1)
    g.bloodLossRatio ??= 0;
}

export function canSpendForestHunt(s: Run, attack?: number) {
  const g = growth(s);
  return !!(s.player.upgrades.blood_hunt === 1 && g?.forcedCrit &&
    legalAttack(s, attack) && legalAttack(s,g.huntFromAttack) &&
    g.huntFromAttack !== attack);
}

/** A positive eligible contact spends the charge, including a hit absorbed by shield. */
export function spendForestHunt(s: Run, attack?: number) {
  const g = growth(s);
  if (!g || !canSpendForestHunt(s, attack)) return;
  g.forcedCrit = false;
  delete g.huntFromAttack;
}
/** A real critical attack kill can arm one charge, never its own multi-hit action. */
export function armForestHunt(s: Run, attack?: number) {
  const g = growth(s);
  if (!g || s.player.upgrades.blood_hunt !== 1 || g.forcedCrit || !legalAttack(s,attack)) return;
  g.forcedCrit = true;
  g.huntFromAttack = attack;
}
/** The damage transaction has already excluded shield-only and lethal damage. */
export function forestBloodOpportunity(s: Run, paidHp: number) {
  const g = growth(s), p = s.player;
  if (!g || g.bloodLossRatio === undefined || p.upgrades.blood_opportunity !== 1 ||
      p.hp <= 0 || !Number.isFinite(paidHp) || paidHp <= 0) return 0;
  const sum = g.bloodLossRatio + paidHp / p.maxHp;
  if (sum + 1e-12 < FOREST_SUSTAIN_RULES.lossThreshold) {
    g.bloodLossRatio = sum;
    return 0;
  }
  g.bloodLossRatio = Math.max(0, sum - FOREST_SUSTAIN_RULES.lossThreshold);
  return p.maxHp * FOREST_SUSTAIN_RULES.lossHealFraction;
}

export function validForestSustainCards(s: Run, g: ForestGrowthState) {
  const ratio = g.bloodLossRatio;
  if (s.player.upgrades.blood_opportunity === 1
    ? typeof ratio !== "number" || !Number.isFinite(ratio) || ratio < 0 || ratio >= 1
    : ratio !== undefined) return false;
  if (!g.forcedCrit) return g.huntFromAttack === undefined;
  return s.player.upgrades.blood_hunt === 1 && legalAttack(s,g.huntFromAttack);
}
