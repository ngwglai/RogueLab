import { confirmForestSoloHit, hasForestAnnihilation, uniqueForestBattleTarget } from "./forestAnnihilationCard";
import { forestBarrageExtraElapsed } from "./forestAttackCards";
import type { Combat } from "./combat";
import type { Enemy, Run, Vec } from "./types";
import { FOREST_CHARACTERS, FOREST_LUNA_ID } from "../data/characters";
import {
  FOREST_SKILLS,
  type ForestSkillSlot,
  forestSkill,
} from "../data/forestSkills";
import { LIMITS } from "../data/content";
import { activeForestSolids } from "./forestGeometry";
import {
  beamAxes,
  beamContains,
  beamLimit,
  fixedRangePoint,
  type Beam,
} from "./attackGeometry";
import { forestAttackRadius, type ForestNumbers } from "./forestCombatGrowth";
import { lunaState, LUNA_R_RANGE } from "./forestLunaState";
import type {
  ForestDamageType,
  ForestEffect,
  ForestShape,
} from "./forestCombatState";
const role = FOREST_CHARACTERS[FOREST_LUNA_ID];
const skills = FOREST_SKILLS[FOREST_LUNA_ID];
const xy = ({ x, y }: Vec) => ({ x, y });
const near = (c: Combat, p: Vec, radius: number) =>
  radius > 850 ? c.s.enemies : c.grid.nearby(p, radius + 128);
const EPS = 1e-8;
const level = (slot: ForestSkillSlot, s: Run) =>
  forestSkill(s, slot)?.level ?? 1;
function facing(
  origin: Vec & { dx: number; dy: number },
  aim: Vec,
  fallback?: number,
) {
  const x = aim.x - origin.x,
    y = aim.y - origin.y;
  return Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) > EPS
    ? Math.atan2(y, x)
    : (fallback ?? Math.atan2(origin.dy, origin.dx));
}

export function lunaBeamSize(s: Run, q: boolean, n: ForestNumbers) {
  return {
    length: forestAttackRadius(s, q ? skills[0].range : role.attackRange, n),
    width: forestAttackRadius(s, q ? skills[0].width : 36, n),
  };
}
export function lunaBeamAt(
  s: Run,
  angle: number,
  charged: boolean,
  n: ForestNumbers,
): Beam {
  const beam = { origin: xy(s.player), angle, ...lunaBeamSize(s, charged, n) };
  // Beam pierces enemies. Solid rock and mature destructible brambles truncate its visual
  // and damage strip together; a bramble itself remains an eligible contact at that edge.
  beam.length = beamLimit(beam, s.rocks);
  const brambles = activeForestSolids(s);
  if (brambles.length) beam.length = beamLimit(beam, brambles);
  return beam;
}
export const lunaRingAt = (s: Run, aim: Vec) =>
  fixedRangePoint(s.player, aim, LUNA_R_RANGE, LIMITS.world);
export const lunaRingRadius = (s: Run, n: ForestNumbers) =>
  forestAttackRadius(s, skills[2].radius, n);
export function lunaDamageAmp(s: Run, kind: ForestDamageType) {
  if (kind === "card") return 1;
  const luna = lunaState(s);
  return luna && s.time + EPS < luna.ampUntil
    ? 1 + skills[1].amplify[luna.ampRank - 1]
    : 1;
}
export function steerLunaCharge(s: Run, aim?: Vec) {
  const q = lunaState(s)?.q;
  if (q && aim) q.angle = facing(s.player, aim, q.angle);
}
export function lunaAimBeam(s: Run, aim: Vec, n: ForestNumbers) {
  const q = lunaState(s)?.q;
  return lunaBeamAt(s, facing(s.player, aim, q?.angle), true, n);
}
function effect(
  c: Combat,
  kind: string,
  origin: Vec,
  shape: ForestShape,
  life: number,
) {
  const index = c.effects.length;
  c.effect(origin, kind, shape.radius);
  const fx = c.effects[index] as ForestEffect | undefined;
  if (fx) {
    fx.forestShape = shape;
    fx.life = fx.maxLife = life;
  }
}
export function startLuna(
  c: Combat,
  slot: ForestSkillSlot,
  aim: Vec,
  n: ForestNumbers,
  frequency: number,
) {
  const s = c.s,
    f = lunaState(s)!;
  const l = level(slot, s);
  if (slot === 0) {
    f.q = {
      from: s.time,
      at: s.time + skills[0].charge[l - 1] / frequency,
      rank: l,
      angle: facing(s.player, aim),
    };
  } else if (slot === 1) {
    f.ampRank = l;
    f.ampUntil = s.time + skills[1].duration[0];
    effect(c, "lunaAmp", s.player, { shape: "circle", radius: 51 }, 0.4);
  } else {
    f.r = {
      from: s.time,
      at: s.time + skills[2].charge[0],
      rank: l,
      origin: xy(s.player),
      center: lunaRingAt(s, aim),
      radius: lunaRingRadius(s, n),
    };
  }
}
function focusTargets(c: Combat, beam: Beam) {
  const mid = {
    x: beam.origin.x + (Math.cos(beam.angle) * beam.length) / 2,
    y: beam.origin.y + (Math.sin(beam.angle) * beam.length) / 2,
  };
  const bound = Math.hypot(beam.length / 2, beam.width / 2);
  return near(c, mid, bound)
    .filter((e) => e.hp > 0 && beamContains(beam, e, e.r))
    .map((e) => ({ e, at: beamAxes(beam, e).along }))
    .sort((a, b) => a.at - b.at || a.e.id - b.e.id)
    .map((x) => x.e);
}
function releaseCue(c: Combat, angle: number, priority: number) {
  const at = c.s.time;
  if (c.lunaRelease?.at !== at || priority >= c.lunaRelease.priority)
    c.lunaRelease = { at, angle, priority };
}
function beamShot(
  c: Combat,
  n: ForestNumbers,
  qRank: number,
  theta: number,
  manual = false,
) {
  releaseCue(c, theta, manual ? 2 : 1);
  const beam = lunaBeamAt(c.s, theta, qRank > 0, n);
  const targets = focusTargets(c, beam);
  const power =
    n.power *
    [0, 1, 1.1, 1.2][Math.min(3, Math.max(1, c.s.player.weapons.ember ?? 1))];
  const raw = qRank
    ? skills[0].base[qRank - 1] + skills[0].power[0] * power
    : power;
  const shot = c.forestAttack("attack");
  const credit = qRank ? "luna:q" : "luna:auto";
  const shape = {
    shape: "beam" as const,
    radius: beam.length,
    angle: beam.angle,
    width: beam.width,
  };
  effect(
    c,
    qRank ? "lunaFocus" : "lunaBeam",
    beam.origin,
    shape,
    qRank ? 0.29 : 0.21,
  );
  let solo: Enemy|undefined;
  if(hasForestAnnihilation(c.s)){
    const range=forestAttackRadius(c.s,qRank?skills[0].range:role.attackRange,n);
    const direct=new Set(targets.map(e=>e.id));
    solo=uniqueForestBattleTarget(c.s,near(c,beam.origin,range),e=>
      direct.has(e.id)||beamContains(lunaBeamAt(c.s,facing(c.s.player,e),qRank>0,n),e,e.r));
  }
  const hits = new Set<number>();
  for (const enemy of targets) {
    if (hits.has(enemy.id)) continue;
    hits.add(enemy.id);
    c.damage(enemy, raw * shot.damageMultiplier, "ember", true, beam.origin, {
      damageType: "attack",
      attackId: shot.id,
      credit,
      ...(enemy===solo?{soloApproval:confirmForestSoloHit(c.s,shot.id,enemy.id)}:{}),
      ...(qRank ? { skillSlot: 0 as const } : {}),
    });
  }
  if (shot.duplicate) {
    // Copies of an action are card damage, cannot reenter the Q-on-hit or critical chain.
    effect(c, "lunaEcho", beam.origin, shape, 0.24);
    for (const enemy of targets)
      if (hits.delete(enemy.id) && enemy.hp > 0)
        c.damage(enemy, raw, "ember", false, beam.origin, {
          kind: "proc",
          damageType: "card",
          attackId: shot.id,
          credit: shot.duetOrdinal===undefined?"double_music":"duet",
        });
  }
  if (qRank) c.sound("attackStrong");
}
function closestLunaTarget(c: Combat, n: ForestNumbers, charged: boolean) {
  let best: Enemy | undefined,
    bestDistance = Infinity;
  const p = c.s.player,
    size = lunaBeamSize(c.s, charged, n),
    brambles = activeForestSolids(c.s);
  for (const e of near(c, p, size.length)) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (
      e.hp <= 0 ||
      d > size.length + e.r ||
      d > bestDistance ||
      (d === bestDistance && e.id > best!.id)
    )
      continue;
    // Resolve static/dynamic obstacle intersection only for plausible closer heads
    // from the spatial hash; never rescan all enemies or rebuild stats per candidate.
    const beam = { origin: p, angle: facing(p, e), ...size };
    beam.length = beamLimit(beam, c.s.rocks);
    if (brambles.length) beam.length = beamLimit(beam, brambles);
    if (!beamContains(beam, e, e.r)) continue;
    best = e;
    bestDistance = d;
  }
  return best;
}
export function stepLuna(
  c: Combat,
  dt: number,
  n: ForestNumbers,
  interval: number,
  finishR: () => void,
  preview?: Vec,
) {
  const s = c.s,
    p = s.player,
    f = lunaState(s)!;
  if (f.q && s.time + EPS >= f.q.at) {
    const q = f.q;
    delete f.q;
    // A live, uncancelled touch drag can govern the automatic firing frame but is
    // not persisted as the committed angle unless the player actually releases it.
    beamShot(
      c,
      n,
      q.rank,
      preview ? facing(p, preview, q.angle) : q.angle,
      true,
    );
  }
  if (f.r && s.time + EPS >= f.r.at) {
    const r = f.r;
    delete f.r;
    releaseCue(c, facing(p, r.center), 3);
    const raw =
      skills[2].base[r.rank - 1] + skills[2].power[r.rank - 1] * n.power;
    const shot = c.forestAttack("skill");
    effect(
      c,
      "lunaImpact",
      r.center,
      { shape: "circle", radius: r.radius },
      0.62,
    );
    const hits = new Set<number>();
    for (const e of near(c, r.center, r.radius)
      .filter((e) => e.hp > 0)
      .sort((a, b) => a.id - b.id)) {
      if (
        hits.has(e.id) ||
        Math.hypot(e.x - r.center.x, e.y - r.center.y) > r.radius + e.r + EPS
      )
        continue;
      hits.add(e.id);
      c.damage(e, raw * shot.damageMultiplier, "storm", true, undefined, {
        damageType: "skill",
        attackId: shot.id,
        credit: "luna:r",
        skillSlot: 2,
      });
    }
    c.sound("attackStrong");
    finishR();
  }
  if (f.ampUntil && f.ampUntil <= s.time) f.ampUntil = 0;
  if (!p.weapons.ember) return;
  p.weaponTimers.ember -= dt + forestBarrageExtraElapsed(s,dt);
  if (p.weaponTimers.ember > EPS) return;
  const qRank = s.forestedCombat!.advanced ? level(0, s) : 0;
  const target = closestLunaTarget(c, n, qRank > 0);
  if (!target) {
    p.weaponTimers.ember = 0.08;
    return;
  }
  beamShot(c, n, qRank, facing(p, target));
  p.weaponTimers.ember += interval;
  if (!qRank) c.sound("attack");
}
