import { confirmForestSoloHit, uniqueForestBattleTarget } from "./forestAnnihilationCard";
import { segmentCircleTime } from "./attackGeometry";
import { activeForestSolids } from "./forestGeometry";
import { forestBarrageExtraElapsed } from "./forestAttackCards";
import type { Combat } from "./combat";
import { FOREST_CHARACTERS, FOREST_MEILU_ID } from "../data/characters";
import { forestSkill, type ForestSkillSlot } from "../data/forestSkills";
import { forestAttackRadius, type ForestNumbers } from "./forestCombatGrowth";
import type { ForestEffect } from "./forestCombatState";
import { meiluState } from "./forestMeiluState";
import { random } from "./math";

const role = FOREST_CHARACTERS[FOREST_MEILU_ID],
  EPS = 1e-8;
// The handbook leaves this number undecided. It is reachable only with an explicit
// experimental advanced fixture; no player progression grants that flag here.
export const MEILU_EXPERIMENTAL_COUNTER_CHANCE = 0.2;
function cue(c: Combat, kind: "ring" | "bloom" | "ward", priority: number) {
  const at = c.s.time;
  if (c.meiluCue?.at !== at || c.meiluCue.priority <= priority)
    c.meiluCue = { at, kind, priority };
}
function effect(c: Combat, kind: string, radius: number, life: number) {
  const i = c.effects.length;
  c.effect(c.s.player, kind, radius);
  const row = c.effects[i] as ForestEffect | undefined;
  if (row) {
    row.forestShape = { shape: "circle", radius };
    row.life = row.maxLife = life;
  }
}
function ring(
  c: Combat,
  n: ForestNumbers,
  reason: "auto" | "counter" | "e",
  baseRadius: number,
  raw: number,
) {
  const s = c.s,
    p = s.player,
    r = forestAttackRadius(s, baseRadius, n);
  const skill = reason === "e",
    type = skill ? "skill" : "attack",
    shot = c.forestAttack(type);
  const credit = "meilu:" + reason,
    source = skill ? "ward" : "blade";
  // Retaliation can occur inside enemy AI, before the next spatial rebuild; exact
  // fresh bodies must be eligible. All regular rings use the shared spatial hash.
  const candidates = (
    reason === "counter" || r > 850 ? s.enemies : c.grid.nearby(p, r + 128)
  )
    .filter(
      (e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= r + e.r + EPS,
    )
    .sort((a, b) => a.id - b.id);
  // Preserve the stock through-wall ring; only the solitude award needs a
  // clear strike and no second combatant taking the same action.
  const solo=!skill&&uniqueForestBattleTarget(s,candidates,e=>
    !s.rocks.some(o=>segmentCircleTime(p,e,o,o.r+3)!==undefined)&&
    !activeForestSolids(s).some(o=>segmentCircleTime(p,e,o,o.r+3)!==undefined));
  const single=solo&&candidates.every(e=>e===solo||e.forestTarget)?solo:undefined;
  cue(c, skill ? "bloom" : "ring", skill ? 4 : reason === "counter" ? 2 : 1);
  effect(
    c,
    skill ? "meiluBloom" : reason === "counter" ? "meiluCounter" : "meiluRing",
    r,
    skill ? 0.5 : 0.32,
  );
  const hits = new Set<number>();
  for (const e of candidates) {
    if (hits.has(e.id)) continue;
    hits.add(e.id);
    c.damage(e, raw * shot.damageMultiplier, source, true, p, {
      damageType: type,
      attackId: shot.id,
      credit,
      ...(e===single?{soloApproval:confirmForestSoloHit(s,shot.id,e.id)}:{}),
      ...(skill ? { skillSlot: 1 as const } : {}),
    });
  }
  if (shot.duplicate && !skill)
    for (const e of candidates)
      if (hits.delete(e.id) && e.hp > 0)
        c.damage(e, raw, source, false, p, {
          damageType: "card",
          kind: "proc",
          attackId: shot.id,
          credit: shot.duetOrdinal===undefined?"double_music":"duet",
        });
}
const rawAttack = (c: Combat, n: ForestNumbers) =>
  n.power *
  [0, 1, 1.1, 1.2][Math.max(1, Math.min(3, c.s.player.weapons.blade ?? 1))];

export function startMeilu(c: Combat, slot: ForestSkillSlot, n: ForestNumbers) {
  const s = c.s,
    f = meiluState(s)!,
    d = forestSkill(s, slot)!;
  if (slot === 0) {
    f.qRank = d.level;
    f.qUntil = s.time + d.duration;
    cue(c, "ward", 3);
    effect(c, "meiluWard", 42, 0.38);
  } else if (slot === 1) {
    c.heal(d.heal);
    ring(c, n, "e", d.radius!, d.base + d.power * n.power);
  } else {
    f.rUntil = s.time + d.duration;
    cue(c, "ward", 3);
    effect(c, "meiluReverse", 52, 0.52);
  }
}
export function stepMeilu(
  c: Combat,
  dt: number,
  n: ForestNumbers,
  interval: number,
  finishR: () => void,
) {
  const s = c.s,
    f = meiluState(s)!,
    p = s.player;
  if (f.qUntil && s.time + EPS >= f.qUntil) f.qUntil = 0;
  if (f.rUntil && s.time + EPS >= f.rUntil) {
    f.rUntil = 0;
    finishR();
  }
  if (!p.weapons.blade) return;
  p.weaponTimers.blade -= dt + forestBarrageExtraElapsed(s,dt);
  if (p.weaponTimers.blade > EPS) return;
  const r = forestAttackRadius(s, role.attackRange, n);
  if (
    !(r > 850 ? s.enemies : c.grid.nearby(p, r + 128)).some(
      (e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= r + e.r + EPS,
    )
  ) {
    p.weaponTimers.blade = 0.08;
    return;
  }
  ring(c, n, "auto", role.attackRange, rawAttack(c, n));
  p.weaponTimers.blade += interval;
  c.sound("attack");
}
export function meiluConvert(c: Combat, amount: number) {
  const f = meiluState(c.s);
  if (!f || f.rUntil <= c.s.time + EPS) return false;
  // The caller already rejected invulnerability/nonplaying/nonfinite damage.
  // This never enters the ordinary hurt pipeline, so it neither strips a shield
  // nor adds hurt invulnerability, damage stats, a death pose or a counter.
  c.heal(amount);
  if (c.s.time >= c.meiluHealFxUntil) {
    c.meiluHealFxUntil = c.s.time + 0.16;
    effect(c, "meiluConvert", 43, 0.34);
    c.sound("cast-bloom");
  }
  return true;
}
export function meiluRetaliate(c: Combat) {
  if (
    !meiluState(c.s) ||
    !c.s.forestedCombat?.advanced ||
    random(c.s) >= MEILU_EXPERIMENTAL_COUNTER_CHANCE
  )
    return false;
  const n = c.forestNumbers();
  ring(c, n, "counter", role.attackRange, rawAttack(c, n));
  c.sound("attackStrong");
  return true;
}
