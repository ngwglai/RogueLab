import { forestProjectile } from "./forestCombatState";
import { attachForestSoloArrow, forestSoloArrowReach, FOREST_FIREBALL_SPEED, hasForestAnnihilation, uniqueForestBattleTarget } from "./forestAnnihilationCard";
import { forestDuetReceipt } from "./forestDuetProof";
import { forestBarrageExtraElapsed } from "./forestAttackCards";
import type { Combat } from "./combat";
import type { Enemy, Run, Vec } from "./types";
import { FOREST_CHARACTERS, FOREST_FEIYE_ID } from "../data/characters";
import {
  FOREST_SKILLS,
  forestSkill,
  type ForestSkillSlot,
} from "../data/forestSkills";
import { ENEMIES, LIMITS } from "../data/content";
import { fixedRangePoint } from "./attackGeometry";
import { forestAttackRadius, type ForestNumbers } from "./forestCombatGrowth";
import { clamp, move, random, unit } from "./math";
import type {
  ForestBullet,
  ForestDamageType,
  ForestEffect,
} from "./forestCombatState";
import {
  feiyeState,
  feiyeExtraQ,
  feiyeFearUntil,
  FEIYE_TICK,
  FEIYE_TICKS,
  FEIYE_PIT_LIMIT,
  FEIYE_EXTRA,
} from "./forestFeiyeState";
const role = FOREST_CHARACTERS[FOREST_FEIYE_ID],
  skills = FOREST_SKILLS[FOREST_FEIYE_ID];
const EPS = 1e-8;
// Only explicit experimental advancement fixtures can exercise this unfinalized number.
export const FEIYE_EXPERIMENTAL_EMBER_CHANCE = 0.2;
const near = (c: Combat, p: Vec, r: number) =>
  r > 850 ? c.s.enemies : c.grid.nearby(p, r + 128);
export function feiyeDamageAmp(s: Run, k: ForestDamageType) {
  if (k === "card") return 1;
  const f = feiyeState(s);
  return f && f.frenzyUntil > s.time + EPS
    ? 1 + skills[2].amplify[f.frenzyRank - 1]
    : 1;
}
function fx(c: Combat, kind: string, p: Vec, radius: number, life: number) {
  const i = c.effects.length;
  c.effect(p, kind, radius);
  const row = c.effects[i] as ForestEffect | undefined;
  if (row) {
    row.forestShape = { shape: "circle", radius };
    row.life = row.maxLife = life;
  }
}
function place(
  c: Combat,
  center: Vec,
  rank: number,
  n: ForestNumbers,
  advance: boolean,
) {
  const s = c.s,
    f = feiyeState(s)!;
  if (f.pits.length >= FEIYE_PIT_LIMIT) return false;
  const radius = forestAttackRadius(s, skills[0].radiusLevels[rank - 1], n);
  const p = {
    x: clamp(center.x, 0, LIMITS.world),
    y: clamp(center.y, 0, LIMITS.world),
  };
  f.pits.push({
    id: s.nextId++,
    center: p,
    from: s.time,
    ticks: 0,
    radius,
    rank,
    advance,
  });
  fx(c, advance ? "feiyeEmber" : "feiyeBorn", p, radius, 0.37);
  return true;
}
export function maybeFeiyeAdvance(c: Combat, e: Enemy, kind: ForestDamageType) {
  const s = c.s,
    f = feiyeState(s);
  if (
    !f ||
    !s.forestedCombat?.advanced ||
    kind === "card" ||
    e.forestTarget?.kind === "bramble" ||
    f.pits.length >= FEIYE_PIT_LIMIT ||
    random(s) >= FEIYE_EXPERIMENTAL_EMBER_CHANCE
  )
    return false;
  return place(c, e, forestSkill(s, 0)!.level, c.forestNumbers(), true);
}
export function startFeiye(
  c: Combat,
  slot: ForestSkillSlot,
  aim: Vec,
  n: ForestNumbers,
) {
  const s = c.s,
    p = s.player,
    f = feiyeState(s)!,
    d = forestSkill(s, slot)!;
  c.feiyeCue = {
    at: s.time,
    kind: "cast",
    angle: Math.atan2(aim.y - p.y, aim.x - p.x),
  };
  if (slot === 0) {
    const wasExtra = feiyeExtraQ(s) > 0;
    if (
      place(
        c,
        fixedRangePoint(p, aim, d.range!, LIMITS.world),
        d.level,
        n,
        false,
      ) &&
      wasExtra
    )
      f.extra--;
  } else if (slot === 1) {
    const radius = forestAttackRadius(s, d.radius!, n);
    const living = new Set(s.enemies.filter((e) => e.hp > 0).map((e) => e.id));
    const fear = new Map(
      f.fear.filter(([id, until]) => until > s.time && living.has(id)),
    );
    for (const e of near(c, p, radius)) {
      if (
        e.hp <= 0 ||
        ENEMIES[e.kind].boss ||
        e.forestTarget?.kind === "bramble" ||
        Math.hypot(e.x - p.x, e.y - p.y) > radius + e.r + EPS
      )
        continue;
      fear.set(e.id, Math.max(fear.get(e.id) ?? 0, s.time + d.duration));
      e.charge = null;
    }
    f.fear = Array.from(fear).sort((a, b) => a[0] - b[0]);
    fx(c, "feiyeDread", p, radius, 0.58);
  } else {
    f.frenzyRank = d.level;
    f.frenzyUntil = s.time + d.duration;
    f.extra = FEIYE_EXTRA;
    fx(c, "feiyeFrenzy", p, 48, 0.49);
  }
}
export function fleeFeiyeFear(s: Run, e: Enemy, dt: number) {
  if (feiyeFearUntil(s, e.id) <= s.time + EPS) return false;
  const step = unit(e.x - s.player.x, e.y - s.player.y);
  const speed = e.speed * (e.slow > 0 ? 0.48 : 1);
  // Continue ordinary ground collision; skip all normal AI/attack branches while fleeing.
  move(e, step.x * speed * dt, step.y * speed * dt, e.r, s.rocks);
  return true;
}
function tickPits(c: Combat, n: ForestNumbers) {
  const s = c.s,
    f = feiyeState(s)!;
  const due = f.pits.filter(
    (p) => s.time + EPS >= p.from + FEIYE_TICK * (p.ticks + 1),
  );
  if (!due.length) return;
  due.sort(
    (a, b) =>
      a.from + a.ticks * FEIYE_TICK - (b.from + b.ticks * FEIYE_TICK) ||
      a.id - b.id,
  );
  const last = new Map(f.lastPit.filter(([, at]) => s.time < at + 0.051));
  for (const p of due) {
    const at = p.from + FEIYE_TICK * (p.ticks + 1);
    p.ticks++;
    const raw = skills[0].base[p.rank - 1] + skills[0].power[0] * n.power;
    const action = c.forestAttack("skill");
    const eligible = near(c, p.center, p.radius)
      .filter(
        (e) =>
          e.hp > 0 &&
          Math.hypot(e.x - p.center.x, e.y - p.center.y) <=
            p.radius + e.r + EPS,
      )
      .sort((a, b) => a.id - b.id);
    for (const e of eligible) {
      // A staggered overlap cannot double-tick one target before half a second.
      if (e.hp <= 0 || (last.get(e.id) ?? 0) > at + EPS) continue;
      last.set(e.id, at + FEIYE_TICK);
      c.damage(e, raw * action.damageMultiplier, "fire", true, undefined, {
        kind: "burn",
        damageType: "skill",
        skillSlot: 0,
        attackId: action.id,
        credit: p.advance ? "feiye:ember" : "feiye:q",
      });
    }
    fx(c, "feiyePulse", p.center, p.radius, 0.25);
  }
  const stillAlive = new Set(
    s.enemies.filter((e) => e.hp > 0).map((e) => e.id),
  );
  f.lastPit = Array.from(last)
    .filter(([id]) => stillAlive.has(id))
    .sort((a, b) => a[0] - b[0]);
  f.pits = f.pits.filter((p) => p.ticks < FEIYE_TICKS);
}
function fireball(
  c: Combat,
  origin: Vec,
  target: Vec,
  raw: number,
  range: number,
  attackId: number,
  copy = false,
  duetOrdinal?:number,
) {
  const d = unit(target.x - origin.x, target.y - origin.y),
    speed = FOREST_FIREBALL_SPEED;
  const options: Partial<ForestBullet> = {
    vx: speed * d.x,
    vy: speed * d.y,
    life: range / speed + 0.04,
    r: 7,
    pierce: 0,
    forestProjectile: {
      kind: copy ? "card" : "attack",
      left: range,
      attackId,
      credit: copy ? duetOrdinal===undefined?"double_music":"duet" : "feiye:auto",
      ...(duetOrdinal===undefined?{}:{duetFireball:{...forestDuetReceipt(c.s,attackId,duetOrdinal),
        carrier:c.s.nextId,origin:{x:origin.x,y:origin.y},angle:Math.atan2(d.y,d.x),range,raw}}),
    },
  };
  return c.shoot(origin, d, raw, "ember", "ember", false, options);
}
export function stepFeiye(
  c: Combat,
  dt: number,
  n: ForestNumbers,
  interval: number,
  find: (range: number) => Enemy | undefined,
  finishR: () => void,
) {
  const s = c.s,
    f = feiyeState(s)!,
    p = s.player;
  if (f.frenzyUntil && s.time + EPS >= f.frenzyUntil) {
    f.frenzyUntil = 0;
    f.extra = 0;
    finishR();
  }
  if (f.fear.length && f.fear.some(([, t]) => t <= s.time))
    f.fear = f.fear.filter(([, t]) => t > s.time);
  tickPits(c, n);
  if (!p.weapons.ember) return;
  p.weaponTimers.ember -= dt + forestBarrageExtraElapsed(s,dt);
  if (p.weaponTimers.ember > EPS) return;
  const r = forestAttackRadius(s, role.attackRange, n),
    target = find(r);
  if (!target || s.bullets.length >= LIMITS.bullets) {
    p.weaponTimers.ember = 0.08;
    return;
  }
  const raw =
    n.power * [0, 1, 1.1, 1.2][Math.max(1, Math.min(3, p.weapons.ember))];
  const a = c.forestAttack("attack");
  const issued=fireball(c, { x: p.x, y: p.y }, target, raw * a.damageMultiplier, r, a.id);
  if(issued&&hasForestAnnihilation(s)){
    const nearby=r>850?s.enemies:c.grid.nearby(p,r+128);
    const props=nearby.filter(e=>e.hp>0&&e.forestTarget);
    const aim=(e:Enemy)=>unit(e.x-p.x,e.y-p.y);
    const forward=aim(target);
    const solo=uniqueForestBattleTarget(s,nearby,e=>
      forestSoloArrowReach(s,p,forward,r,e,props,0,7)!==undefined||
      forestSoloArrowReach(s,p,aim(e),r,e,props,0,7)!==undefined);
    if(solo===target){
      const bullet=s.bullets.at(-1)!;
      attachForestSoloArrow(s,bullet,forestProjectile(bullet)!,solo,forward,props,0);
    }
  }
  if (issued && a.duplicate && s.bullets.length < LIMITS.bullets)
    fireball(c, { x: p.x, y: p.y }, target, raw, r, a.id, true,a.duetOrdinal);
  if (c.feiyeCue?.at !== s.time || c.feiyeCue.kind !== "cast")
    c.feiyeCue = {
      at: s.time,
      kind: "throw",
      angle: Math.atan2(target.y - p.y, target.x - p.x),
    };
  p.weaponTimers.ember += interval;
  c.sound("attack");
}
