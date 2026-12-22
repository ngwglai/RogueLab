import type { Run } from "./types";
import { FOREST_SAMPLE_RULESET, supportsForestCardTimeline } from "./rulesets";
import { resetForestTabooChant } from "./forestCooldownCards";
import { forestCombat } from "./forestCombatState";

export const FOREST_DEATH_REFUSAL_CHANCE = 0.35;

function held(s: Run, id: "soul_return" | "death_refusal") {
  return s.ruleset === FOREST_SAMPLE_RULESET && !!s.journey?.growth && supportsForestCardTimeline(s,id) &&
    s.player?.upgrades?.[id] === 1;
}
export function hasForestSoulReturn(s: Run) { return held(s, "soul_return"); }
/** Exact game roll for a new true death, independent of loot/draw RNG and save loads. */
export function forestDeathRefusesSpark(s: Run, ordinal: number) {
  if (!held(s,"death_refusal") || !Number.isSafeInteger(ordinal) || ordinal <= 0) return false;
  let h = (s.seed ^ Math.imul(ordinal | 0, 0x5d360e21) ^
    Math.imul(Math.floor(ordinal / 0x100000000), 0x7fd91eed) ^ 0xcaed492b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000 < FOREST_DEATH_REFUSAL_CHANCE;
}
/** Pending or in-progress exact death, never a reusable free charge. */
export function hasForestFreeRevivalReceipt(s: Run) {
  const r = s.revival;
  return !!r && (s.phase === "dying" || s.phase === "reviving") &&
    r.freeForDeath !== undefined && Number.isSafeInteger(r.freeForDeath) &&
    r.freeForDeath === r.deaths && forestDeathRefusesSpark(s, r.freeForDeath);
}
export function validForestFreeRevival(s: Run) {
  const r = s.revival;
  const inDefeat = s.phase === "dying" || s.phase === "revive" || s.phase === "reviving";
  return r?.freeForDeath !== undefined
    ? hasForestFreeRevivalReceipt(s)
    : !(r && inDefeat && forestDeathRefusesSpark(s,r.deaths));
}
/** Only at the already committed end of one real revival. */
export function applyForestSoulCooldownReset(s: Run) {
  if (!hasForestSoulReturn(s)) return;
  s.player.cooldowns = [0,0,0];
  resetForestTabooChant(s);
  // A prior, interrupted ultimate cannot block recasting with the new zero
  // cooldown. Already-launched projectiles stay with the original cast.
  const f = forestCombat(s);
  if (f) {
    f.volleyAt = 0;
    if (f.volleyUntil !== undefined) f.volleyUntil = 0;
    f.stormNext = f.stormUntil = 0;
    // Cancel only the interrupted ultimate. A Luna Q charge, a planted pit,
    // or a projectile issued before the death retains its original ownership.
    if (f.luna) delete f.luna.r;
    if (f.feiye) {
      f.feiye.frenzyUntil = 0;
      f.feiye.extra = 0;
    }
    if (f.meilu) f.meilu.rUntil = 0;
  }
}
