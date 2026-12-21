import { forestCharacter } from "../data/characters";
import { forestCombat, type ForestDamageType } from "./forestCombatState";
import type { Enemy, Run, Vec } from "./types";
export interface ForestNumbers {
  power: number;
  allDamage: number;
  attackDamageMultiplier: number;
  skillDamageMultiplier: number;
  attackRangeMultiplier: number;
  attackFrequencyMultiplier: number;
  skillHaste: number;
  speed: number;
  regen: number;
  pickupRadius: number;
  critChance: number;
  reduction: number;
  normalCritMultiplier: number;
  skillCritMultiplier: number;
  canSkillCrit: boolean;
  cooldownMultiplier?: number;
  incomingMultiplier?: number;
  incomingFrailMultiplier?: number;
  endlessMultiplier?: number;
}
export type ForestAction = { kind: ForestDamageType; attackId: number };
export interface ForestHit {
  kind: ForestDamageType;
  attackId?: number;
  targetId: number;
  actualDamage: number;
  critical: boolean;
  killed: boolean;
  direct: boolean;
  rewardBearing?: boolean;
  raw: number;
  source: string;
  skillSlot?: 0 | 1 | 2;
}
export interface ForestGrowthHooks {
  read(s: Run): ForestNumbers;
  conditional?(
    s: Run,
    c: {
      kind: ForestDamageType;
      targetBoss: boolean;
      targetElite: boolean;
      hpRatio: number;
      targetId: number;
      controlled: boolean;
      direct: boolean;
      distance: number;
      solo: boolean;
    },
    enemy: Enemy,
    origin?: Vec,
  ): number;
  startAttack?(
    s: Run,
    c: ForestAction,
  ): { damageMultiplier: number; duplicate: boolean; starfall: boolean; duetOrdinal?:number };
  onCast?(s: Run, c: { slot: 0 | 1 | 2; id?: number }): void;
  /** Actual non-card direct contact with real HP or enemy shield settlement. */
  onDirectContact?(s: Run,target: Enemy):void;
  onHit?(
    s: Run,
    c: ForestHit,
  ): { criticalWave: number; starfall: number; pull: boolean };
  forcedCrit?(s: Run, k: ForestDamageType, attackId?: number): boolean;
  spendForcedCrit?(s: Run, attackId?: number): void;
  onKill?(
    s: Run,
    c: {
      kind: ForestDamageType;
      critical: boolean;
      boss: boolean;
      elite: boolean;
    },
  ): void;
  weaponFrequency?(s: Run, k: ForestDamageType, other: number): number;
  heal?(s: Run, amount: number): number;
  absorb?(s: Run, amount: number): number | undefined;
  limit?(s: Run): number;
  postHpLoss?(s: Run, amount: number): boolean;
  rCooldownScale?(s: Run): number;
  finishR?(s: Run, remaining: number): number;
}
export function baselineForestNumbers(s: Run): ForestNumbers {
  const d = forestCharacter(s.character),
    p = s.player;
  return {
    power: d?.power ?? 1,
    allDamage: p.attack,
    attackDamageMultiplier: 1,
    skillDamageMultiplier: 1,
    attackRangeMultiplier: 1,
    attackFrequencyMultiplier: 1,
    skillHaste: Math.max(-0.9, 1 / p.cooldown - 1),
    speed: p.speed,
    regen: p.regen,
    pickupRadius: p.magnet,
    critChance: p.crit,
    reduction: d?.reduction ?? 0,
    normalCritMultiplier: 2,
    skillCritMultiplier: p.upgrades.spell_crit ? 2 : 1,
    canSkillCrit: !!p.upgrades.spell_crit,
  };
}
export function typedForestDamage(
  raw: number,
  kind: ForestDamageType,
  m: ForestNumbers,
  crit: boolean,
  target: number,
  condition: number,
  env: number,
  charged = false,
) {
  const b =
    kind === "attack"
      ? Math.min(6, m.normalCritMultiplier + (charged ? 0.25 : 0))
      : m.skillCritMultiplier;
  const c =
    crit && kind !== "card" ? 1 + (b - 1) * Math.max(1, m.critChance) : 1;
  const flavor =
    kind === "attack" ? m.attackDamageMultiplier : m.skillDamageMultiplier;
  const result =
    raw *
    target *
    (kind === "card"
      ? 1
      : m.allDamage *
        flavor *
        condition *
        c *
        env *
        (m.endlessMultiplier ?? 1));
  return Number.isNaN(result) ? 0 : Math.min(1e12, Math.max(0, result));
}
export function forestAttackRadius(
  _s: Run,
  length: number,
  growth?: ForestNumbers,
) {
  return Math.min(
    3600 * Math.SQRT2,
    length * (growth?.attackRangeMultiplier ?? 1),
  );
}
export function forestCooldown(
  base: number,
  temp: number,
  growth?: ForestNumbers,
) {
  return (
    base *
    temp *
    (growth?.cooldownMultiplier ??
      1 / (1 + Math.max(-0.9, growth?.skillHaste ?? 0)))
  );
}
export function forestDefense(s: Run, m: ForestNumbers, storm: number) {
  return Math.max(
    0,
    Math.min(
      0.9,
      m.reduction + ((forestCombat(s)?.stormUntil ?? 0) > s.time ? storm : 0),
    ),
  );
}
