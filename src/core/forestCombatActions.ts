import { forestImpactControls } from "./forestImpactClocks";
import { FOREST_IMPACT_TRIAL } from "./forestImpactCards";
import { attachForestSoloArrow, confirmForestSoloHit, forestSoloArrowReach, FOREST_ANNIHILATION_BOW_SPEED, hasForestAnnihilation, uniqueForestBattleTarget } from "./forestAnnihilationCard";
import { forestDuetAngle, forestDuetReceipt } from "./forestDuetProof";
import { forestBarrageExtraElapsed } from "./forestAttackCards";
import { forestRRecastLocked } from "./forestCooldownCards";
import { forestDodgeAttackRate, noteForestOtherInvulnerability } from "./forestMobilityCards";
import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID, forestCharacter } from "../data/characters";
import { lunaDamageAmp, startLuna, stepLuna } from "./forestLuna";
import { startMeilu, stepMeilu } from "./forestMeilu";
import { feiyeDamageAmp, startFeiye, stepFeiye } from "./forestFeiye";
import { feiyeExtraQ, FEIYE_PIT_LIMIT, feiyeFearUntil } from "./forestFeiyeState";
import { forestSkill, type ForestSkillSlot } from "../data/forestSkills";
import { ENEMIES, LIMITS } from "../data/content";
import { ENEMY_RULES } from "../data/enemies";
import type { Bullet, Enemy, Run, Vec } from "./types";
import type { Combat } from "./combat";
import type { DamageContext } from "./damage";
import { distance, move, segmentDistance, unit } from "./math";
import { environment, hitCrystals, temporary } from "./environment";
import { frontalFactor } from "./targeting";
import { fanContains, segmentCircleTime } from "./attackGeometry";
import {
  FOREST_ADVANCEMENT as A,
  FOREST_ARROW_GROUP_CAP,
  FOREST_VOLLEY_WINDUP,
  forestCombat,
  forestProjectile,
  isTemporaryDebuff,
  syncForestGuard,
  type ForestBullet,
  type ForestDamageType,
  type ForestEffect,
} from "./forestCombatState";
import {
  forestAttackRadius,
  forestCooldown,
  typedForestDamage,
  type ForestNumbers,
} from "./forestCombatGrowth";
const DEG = Math.PI / 180,
  BOW_SPEED = FOREST_ANNIHILATION_BOW_SPEED,
  GALE_SPEED = 920,
  Q = 1e-8;
const FACTOR = [0, 1, 1.1, 1.2] as const;
const at = (a: readonly number[], rank: number) =>
  a[Math.min(a.length - 1, Math.max(0, rank - 1))];
const xy = (v: Vec): Vec => ({ x: v.x, y: v.y });
function tier(rank: number | undefined) {
  return Math.min(3, Math.max(1, rank ?? 1));
}
function face(p: Vec & { dx: number; dy: number }, aim: Vec) {
  const x = aim.x - p.x,
    y = aim.y - p.y;
  return Math.hypot(x, y) > 0.001 ? unit(x, y) : unit(p.dx, p.dy);
}
export function forestSearch(c: Combat, p: Vec, r: number) {
  return r > 850 ? c.s.enemies : c.grid.nearby(p, r + 64);
}
function clear(s: Run, p: Vec, e: Enemy) {
  return !s.rocks.some((r) => segmentDistance(r, p, e) < r.r + 3);
}
function nearest(c: Combat, range: number) {
  const p = c.s.player;
  let best: Enemy | undefined,
    d0 = Infinity;
  for (const e of forestSearch(c, p, range)) {
    const d = distance(e, p);
    if (
      e.hp <= 0 ||
      d > range + e.r ||
      d > d0 ||
      (d === d0 && best && e.id > best.id) ||
      !clear(c.s, p, e)
    )
      continue;
    best = e;
    d0 = d;
  }
  return best;
}
/** Legal auto-aim uses the actual hit sweep: wall ties block and props cost pierce.
 * A spread ray can also graze a target that cannot itself be centered. */
function soleBowTarget(c:Combat,range:number,aimed:Enemy,angle:number,count:number){
  if(!hasForestAnnihilation(c.s))return;
  const p=c.s.player,nearby=forestSearch(c,p,range),pierce=p.upgrades.pierce||0;
  const props=nearby.filter(e=>e.hp>0&&e.forestTarget);
  const rays=Array.from({length:count},(_,i)=>{
    const a=angle+(i-(count-1)/2)*.09;return {x:Math.cos(a),y:Math.sin(a)};
  });
  const target=uniqueForestBattleTarget(c.s,nearby,e=>{
    if(rays.some(d=>forestSoloArrowReach(c.s,p,d,range,e,props,pierce)!==undefined))return true;
    if(distance(p,e)>range+e.r||!clear(c.s,p,e))return false;
    const a=Math.atan2(e.y-p.y,e.x-p.x),direction={x:Math.cos(a),y:Math.sin(a)};
    return forestSoloArrowReach(c.s,p,direction,range,e,props,pierce)!==undefined;
  });
  if(target===aimed)return {target,props};
}

function fx(
  c: Combat,
  kind: string,
  p: Vec,
  r: number,
  a?: number,
  half?: number,
  life?: number,
) {
  const n = c.effects.length;
  c.effect(xy(p), kind, r);
  const e = c.effects[n] as ForestEffect | undefined;
  if (!e) return;
  e.forestShape =
    a === undefined
      ? { shape: "circle", radius: r }
      : { shape: "fan", radius: r, angle: a, halfAngle: half };
  if (life !== undefined) e.life = e.maxLife = life;
}
function context(
  k: ForestDamageType,
  attackId: number,
  credit: string,
  soloApproval?: DamageContext["soloApproval"],
): DamageContext {
  return {
    kind: k === "card" ? "proc" : "hit",
    damageType: k,
    attackId,
    credit,
    ...(soloApproval===undefined?{}:{soloApproval}),
  };
}
function launch(
  c: Combat,
  p: Vec,
  a: number,
  raw: number,
  range: number,
  speed: number,
  credit: string,
  id: number,
  kind: ForestDamageType,
  group?: number,
  pierce = 0,
  homing = false,
  split = false,
  solo?: {target:Enemy;props:Enemy[]},
) {
  const x = Math.cos(a),
    y = Math.sin(a);
  const options: Partial<ForestBullet> = {
    vx: x * speed,
    vy: y * speed,
    life: Math.min(9.5, range / speed + 0.04),
    r: 5,
    pierce,
    homing,
    split,
    forestProjectile: {
      kind,
      attackId: id,
      left: range,
      credit,
      ...(group !== undefined ? { group } : {}),
    },
  };
  const fired=c.shoot(
    xy(p),
    { x, y },
    raw,
    "bow",
    credit === "lief:q" ? "lance" : "bow",
    false,
    options,
  );
  if(fired&&solo){
    const b=c.s.bullets.at(-1)!;
    attachForestSoloArrow(c.s,b,forestProjectile(b)!,solo.target,{x,y},solo.props,pierce);
  }
  return fired;
}
function strike(
  c: Combat,
  r: number,
  kind: string,
  raw: number,
  source: string,
  credit: string,
  shot: ReturnType<Combat["forestAttack"]>,
  a?: number,
  half?: number,
) {
  const p = c.s.player;
  const candidates = forestSearch(c, p, r).filter(
    (e) =>
      e.hp > 0 &&
      (a === undefined
        ? distance(p, e) <= r + e.r
        : fanContains(p, r, a, half!, e, e.r) && clear(c.s, p, e)),
  );
  const solo=uniqueForestBattleTarget(c.s,candidates,e=>clear(c.s,p,e));
  // A circular attack's stock damage may reach behind obstacles. It cannot
  // get the isolation bonus when the same action hits a second live combatant.
  const uniqueHit=solo&&candidates.every(e=>e.id===solo.id||e.forestTarget)?solo.id:undefined;
  fx(c, kind, p, r, a, half, kind === "liefVolley" ? 0.56 : 0.34);
  if(kind==="forestCleave"||kind==="eirinStorm")c.chapterFeedback?.add("attackBlade");
  for (const e of candidates)
    c.damage(
      e,
      raw * shot.damageMultiplier,
      source,
      true,
      p,
      context("attack", shot.id, credit,uniqueHit===e.id?confirmForestSoloHit(c.s,shot.id,uniqueHit):undefined),
    );
  if (shot.duplicate) {
    fx(c, shot.duetOrdinal===undefined?"forestEcho":"forestDuetEcho", p, r, a, half, 0.22);
    for (const e of candidates)
      if (e.hp > 0)
        c.damage(
          e,
          raw,
          source,
          false,
          p,
          context("card", shot.id, shot.duetOrdinal===undefined?"double_music":"duet"),
        );
  }
}
function volley(c: Combat, n: ForestNumbers, rank: number) {
  const r = forestAttackRadius(c.s, 420, n);
  const raw =
    at([180, 280, 380], rank) +
    1.5 * FACTOR[tier(c.s.player.weapons.bow)] * n.power;
  strike(c, r, "liefVolley", raw, "bow", "lief:r", c.forestAttack("attack"));
  c.sound("attackStrong");
}
function frequency(c: Combat, n: ForestNumbers) {
  const f = forestCombat(c.s)!;
  const x = (f.gustUntil > c.s.time ? 1.4 : 1) * temporary(c.s, "interval");
  const effective =
    c.forestGrowth?.weaponFrequency?.(c.s, "attack", x) ??
    Math.min(3, n.attackFrequencyMultiplier * x);
  return Math.max(0.05, Math.min(12, effective));
}
function interval(c: Combat, n: ForestNumbers) {
  return 1 / (forestCharacter(forestCombat(c.s)!.character)!.attackFrequency * forestDodgeAttackRate(c.s,frequency(c,n),3));
}
function cleave(c: Combat, n: ForestNumbers, storm: boolean) {
  const f = forestCombat(c.s)!,
    heavy = f.heavyRank;
  let r =
    (storm ? 190 : 155) *
    (f.advanced ? A.warriorReach : 1) *
    (heavy ? A.heavyReach : 1);
  r = forestAttackRadius(c.s, r, n);
  const half =
    (150 * DEG + (f.advanced ? A.warriorArc : 0) + (heavy ? A.heavyArc : 0)) /
    2;
  const w = FACTOR[tier(c.s.player.weapons.blade)];
  const b = storm
    ? at([35, 55, 75], f.stormRank) + 0.7 * w * n.power
    : w * n.power;
  const extra = heavy
    ? at([30, 50, 70, 90, 110], heavy) +
      at([0.2, 0.3, 0.4, 0.5, 0.6], heavy) * n.power
    : 0;
  return { r, half, raw: b * (f.advanced ? A.warriorDamage : 1) + extra };
}
function round(c: Combat, n: ForestNumbers) {
  const s = c.s,
    f = forestCombat(s)!,
    { r, raw } = cleave(c, n, true);
  strike(c, r, "eirinStorm", raw, "blade", "eirin:r", c.forestAttack("attack"));
  f.heavyRank = 0;
  f.stormNext = Math.max(s.time, f.stormNext) + interval(c, n);
}
function finishR(c: Combat) {
  const p = c.s.player,
    v = c.forestGrowth?.finishR?.(c.s, p.cooldowns[2]);
  if (v !== undefined && Number.isFinite(v)) p.cooldowns[2] = Math.max(0, v);
}
export function castForest(c: Combat, slot: ForestSkillSlot, aim: Vec) {
  const s = c.s,
    p = s.player,
    f = forestCombat(s),
    skill = forestSkill(s, slot);
  if (!f || !skill) return false;
  syncForestGuard(s);
  const n = c.forestNumbers();
  if(slot===0&&f.feiye&&f.feiye.pits.length>=FEIYE_PIT_LIMIT){
    s.event="火坑已满，未消耗技能";s.eventUntil=s.time+2;
    return false;
  }
  if (
    f.character === "ranger" &&
    slot === 0 &&
    (s.bullets.length + 7 > LIMITS.bullets ||
      f.arrowGroups.length >= FOREST_ARROW_GROUP_CAP)
  ) {
    s.event = "战场能量密集，请稍后施法（未消耗冷却）";
    s.eventUntil = s.time + 2;
    return false;
  }
  if (
    (slot === 0 && !!f.luna?.q) ||
    (slot === 2 &&
      (forestRRecastLocked(s) || f.volleyAt > 0 || (f.volleyUntil ?? 0) > s.time || f.stormUntil > s.time || !!f.luna?.r || (f.meilu?.rUntil??0)>s.time || (f.feiye?.frenzyUntil??0)>s.time))
  )
    return false;
  if(!(slot===0&&feiyeExtraQ(s)))p.cooldowns[slot] = forestCooldown(
    skill.cooldown *
      (slot === 2 ? (c.forestGrowth?.rCooldownScale?.(s) ?? 1) : 1),
    temporary(s, "cooldown"),
    n,
  );
  c.sound("cast-" + (f.feiye && slot===0 ? "fire" : p.skills[slot]));
  c.poseEvents.cast++;
  if (f.character === FOREST_LUNA_ID) {
    startLuna(c,slot,aim,n,frequency(c,n));
  } else if(f.character===FOREST_MEILU_ID) {
    startMeilu(c,slot,n);
  } else if(f.character===FOREST_FEIYE_ID) {
    startFeiye(c,slot,aim,n);
  } else if (f.character === "ranger") {
    if (slot === 0) {
      const d = face(p, aim),
        a = Math.atan2(d.y, d.x),
        shot = c.forestAttack("skill");
      f.arrowGroups.push({ id: shot.id, hits: [] });
      const r = forestAttackRadius(s, skill.range!, n),
        raw = (skill.base + skill.power * n.power) * shot.damageMultiplier;
      for (let i = -3; i <= 3; i++)
        launch(
          c,
          p,
          a + i * 10 * DEG,
          raw,
          r,
          GALE_SPEED,
          "lief:q",
          shot.id,
          "skill",
          shot.id,
        );
      fx(c, "liefArrows", p, r, a, Math.PI / 6, 0.19);
    } else if (slot === 1) {
      f.gustUntil = s.time + skill.duration;
      fx(c, "liefGust", p, 48);
    } else {
      noteForestOtherInvulnerability(s,skill.duration);
      p.invincible = Math.max(p.invincible, skill.duration);
      f.volleyAt = s.time + FOREST_VOLLEY_WINDUP;
      f.volleyUntil = s.time + skill.duration;
      f.volleyRank = skill.level;
      fx(
        c,
        "liefVolleyCharge",
        p,
        forestAttackRadius(s, skill.radius!, n),
        undefined,
        undefined,
        FOREST_VOLLEY_WINDUP,
      );
    }
  } else if (slot === 0) {
    f.heavyRank = skill.level;
    fx(c, "heavyReady", p, 43);
  } else if (slot === 1) {
    p.shield = Math.max(0, p.shield - f.guardRemaining) + skill.shield;
    f.guardRemaining = skill.shield;
    f.guardUntil = s.time + skill.duration;
    const env = environment(s);
    env.buffs = env.buffs.filter((x) => !isTemporaryDebuff(x.kind));
    fx(c, "eirinGuard", p, 56);
  } else {
    f.stormUntil = s.time + skill.duration;
    f.stormNext = s.time;
    f.stormRank = skill.level;
    round(c, n);
  }
  c.forestGrowth?.onCast?.(s, { slot });
  return true;
}
export function stepForestAttack(c: Combat, dt: number, qPreview?: Vec) {
  const s = c.s,
    p = s.player,
    f = forestCombat(s);
  if (!f) return;
  syncForestGuard(s);
  const n = c.forestNumbers();
  if(f.character===FOREST_LUNA_ID) {
    stepLuna(c,dt,n,interval(c,n),()=>finishR(c),qPreview);
    return;
  }
  if(f.character===FOREST_MEILU_ID) {
    stepMeilu(c,dt,n,interval(c,n),()=>finishR(c));
    return;
  }
  if(f.character===FOREST_FEIYE_ID) {
    stepFeiye(c,dt,n,interval(c,n),r=>nearest(c,r),()=>finishR(c));
    return;
  }
  if (f.volleyAt > 0 && s.time + Q >= f.volleyAt) {
    f.volleyAt = 0;
    volley(c, n, f.volleyRank);
  }
  if (f.volleyUntil && s.time + Q >= f.volleyUntil) {
    f.volleyUntil = 0;
    finishR(c);
  }
  if (f.stormUntil > 0) {
    if (s.time + Q < f.stormUntil) {
      const sinceStart=Math.max(0,s.time-f.stormUntil+(forestSkill(s,2)?.duration??0));
      f.stormNext-=forestBarrageExtraElapsed(s,Math.min(dt,sinceStart));
      if (s.time + Q >= f.stormNext) round(c, n);
      return;
    }
    f.stormUntil = f.stormNext = 0;
    finishR(c);
  }
  const d = forestCharacter(f.character)!,
    key = d.weapon;
  if (!p.weapons[key]) return;
  p.weaponTimers[key] -= dt + forestBarrageExtraElapsed(s,dt);
  if (p.weaponTimers[key] > Q) return;
  if (f.character === "ranger") {
    const r = forestAttackRadius(s, d.attackRange, n),
      e = nearest(c, r);
    if (!e || s.bullets.length >= LIMITS.bullets) {
      p.weaponTimers[key] = 0.08;
      return;
    }
    const job = c.forestAttack("attack"),
      a0 = Math.atan2(e.y - p.y, e.x - p.x);
    const count = Math.min(11, (f.advanced ? 2 : 1) + (p.upgrades.fork || 0)),
      raw = FACTOR[tier(p.weapons.bow)] * n.power;
    const solo=soleBowTarget(c,r,e,a0,count);
    let available=0;
    for (let i = 0; i < count; i++) {
      const a = forestDuetAngle(a0,i,count);
      const issued=launch(
        c,
        p,
        a,
        raw * job.damageMultiplier,
        r,
        BOW_SPEED,
        "lief:auto",
        job.id,
        "attack",
        undefined,
        p.upgrades.pierce || 0,
        !!p.upgrades.homing,
        !!p.upgrades.split,
        solo,
      );
      if(issued)available++;
      if (job.duplicate&&job.duetOrdinal===undefined)
        launch(c, p, a, raw, r, BOW_SPEED, "double_music", job.id, "card");
    }
    if(job.duetOrdinal!==undefined&&available&&s.bullets.length+available<=LIMITS.bullets){
      const receipt=forestDuetReceipt(s,job.id,job.duetOrdinal),origin=xy(p),pierce=p.upgrades.pierce||0,homing=!!p.upgrades.homing;
      for(let slot=0;slot<available;slot++){
        const angle=forestDuetAngle(a0,slot,count);
        if(launch(c,p,angle,raw,r,BOW_SPEED,"duet",job.id,"card",undefined,pierce,homing)){
          const b=s.bullets.at(-1)!;
          forestProjectile(b)!.duet={...receipt,carrier:b.id,slot,count,available,origin,angle:a0,range:r,raw,pierce,homing};
        }
      }
    }
  } else {
    const { r, half, raw } = cleave(c, n, false),
      e = nearest(c, r);
    if (!e) {
      p.weaponTimers[key] = 0.08;
      return;
    }
    strike(
      c,
      r,
      "forestCleave",
      raw,
      "blade",
      f.heavyRank ? "eirin:q" : "eirin:auto",
      c.forestAttack("attack"),
      Math.atan2(e.y - p.y, e.x - p.x),
      half,
    );
    f.heavyRank = 0;
  }
  p.weaponTimers[key] += interval(c, n);
  c.sound("attack");
}
export function stepForestProjectile(c: Combat, b: Bullet, dt: number) {
  const s = c.s,
    m = forestProjectile(b)!,
    speed = Math.hypot(b.vx, b.vy);
  if (speed <= 0 || m.left <= Q) {
    b.life = 0;
    return;
  }
  const before = xy(b);
  if (b.homing) {
    let best: Enemy | undefined,
      z = 220;
    for (const e of forestSearch(c, b, z)) {
      const d = distance(e, b);
      if (e.hp > 0 && d < z) {
        z = d;
        best = e;
      }
    }
    if (best) {
      const n = unit(best.x - b.x, best.y - b.y),
        a = Math.min(1, dt * 8);
      const v = unit(
        b.vx * (1 - a) + n.x * speed * a,
        b.vy * (1 - a) + n.y * speed * a,
      );
      b.vx = v.x * speed;
      b.vy = v.y * speed;
    }
  }
  const elapsed = Math.min(dt, b.life, m.left / speed);
  b.life -= elapsed;
  m.left -= elapsed * speed;
  b.x += b.vx * elapsed;
  b.y += b.vy * elapsed;
  let wall: { t: number; crystal?: number } | undefined;
  for (const r of s.rocks) {
    const t = segmentCircleTime(before, b, r, r.r + b.r);
    if (t !== undefined && (!wall || t < wall.t))
      wall = { t, crystal: r.crystalId };
  }
  const group =
    m.group === undefined
      ? undefined
      : forestCombat(s)!.arrowGroups.find((x) => x.id === m.group);
  if (m.group !== undefined && !group) {
    b.life = 0;
    return;
  }
  const hits: { e: Enemy; t: number }[] = [];
  for (const e of forestSearch(c, b, 80 + speed * elapsed)) {
    if (e.hp <= 0 || b.hits.includes(e.id)) continue;
    const t = segmentCircleTime(before, b, e, e.r + b.r);
    if (t !== undefined && (!wall || t < wall.t)) hits.push({ e, t });
  }
  hits.sort((x, y) => x.t - y.t || x.e.id - y.e.id);
  for (const { e } of hits) {
    if (e.hp <= 0 || group?.hits.includes(e.id)) continue;
    b.hits.push(e.id);
    group?.hits.push(e.id);
    const stamped=m.solo;
    const solo=stamped&&!stamped.paid&&m.soloTarget===stamped.claim.body.id&&m.soloTarget===e.id
      ?confirmForestSoloHit(s,m.attackId,e.id):undefined;
    if(solo)stamped!.paid=true;
    c.damage(
      e,
      b.damage,
      b.source,
      true,
      before,
      context(m.kind, m.attackId, m.credit,solo),
    );
    if (b.split && m.kind === "attack") {
      b.split = false;
      const a = Math.atan2(b.vy, b.vx);
      for (let i = -1; i <= 1; i++) {
        const j = s.bullets.length;
        if (
          launch(
            c,
            e,
            a + i * 0.65,
            b.damage * 0.5,
            220,
            BOW_SPEED,
            "forest_split",
            m.attackId,
            "card",
          )
        )
          s.bullets[j].hits = [e.id];
      }
    }
    if (b.pierce-- <= 0) {
      b.life = 0;
      return;
    }
  }
  if (wall) {
    if (wall.crystal && m.credit!=="reflection") {
      const rock = s.rocks.find((x) => x.crystalId === wall!.crystal);
      if (rock) hitCrystals(c, rock, 2, b.damage);
    }
    b.life = 0;
  } else if (
    m.left <= Q ||
    b.x < 0 ||
    b.y < 0 ||
    b.x > LIMITS.world ||
    b.y > LIMITS.world
  )
    b.life = 0;
}
export function pruneForestArrows(c: Combat) {
  const f = forestCombat(c.s);
  if (!f?.arrowGroups.length) return;
  const live = new Set(c.s.bullets.map((b) => forestProjectile(b)?.group));
  f.arrowGroups = f.arrowGroups.filter((g) => live.has(g.id));
}
export function forestDamagePreview(
  c: Combat,
  e: Enemy,
  amount: number,
  k: ForestDamageType,
  n: ForestNumbers,
  crit: boolean,
  charged: boolean,
  origin?: Vec,
  direct = true,
  soloTarget?:number,
) {
  const s = c.s;
  const mul =
    c.forestGrowth?.conditional?.(
      s,
      {
        kind: k,
        targetBoss: !!ENEMIES[e.kind].boss,
        targetElite: e.elite,
        hpRatio: e.hp / e.maxHp,
        targetId: e.id,
        controlled: e.freeze > 0 || e.slow > 0 || feiyeFearUntil(s,e.id)>s.time || forestImpactControls(s,e),
        direct: direct && k !== "card",
        distance: distance(e, origin ?? s.player),
        solo: hasForestAnnihilation(s)?direct&&k==="attack"&&!e.forestTarget&&soloTarget===e.id:
          Object.keys(s.player.weapons).length===1,
      },
      e,
      origin,
    ) ?? 1;
  return typedForestDamage(
    amount,
    k,
    n,
    crit,
    frontalFactor(e, origin) *
      (e.kind === "guard" ? ENEMY_RULES.guardDamageFactor : 1),
    mul,
    temporary(s, "damage") * lunaDamageAmp(s, k) * feiyeDamageAmp(s,k),
    charged,
  );
}
export function forestCardExtras(
  c: Combat,
  e: Enemy,
  id: number,
  wave: number,
  star: number,
  pull: boolean,
) {
  if (wave > 0 || star > 0) {
    if (wave > 0) fx(c, "forestEcho", e, FOREST_IMPACT_TRIAL.rippleRadius, undefined, undefined, 0.22);
    if (star > 0) fx(c, "forestStarfall", e, FOREST_IMPACT_TRIAL.starfallRadius, undefined, undefined, 0.34);
    for (const other of forestSearch(c,e,Math.max(FOREST_IMPACT_TRIAL.starfallRadius,FOREST_IMPACT_TRIAL.rippleRadius))) {
      if (other.hp <= 0 || other.forestTarget || other.gardenProp || other.gardenFood || other.castleProp) continue;
      const d = distance(e, other);
      if (wave > 0 && d <= FOREST_IMPACT_TRIAL.rippleRadius + other.r && other.id !== e.id)
        c.damage(
          other,
          wave,
          "forest",
          false,
          e,
          context("card", id, "critical_wave"),
        );
      if (star > 0 && d <= FOREST_IMPACT_TRIAL.starfallRadius + other.r)
        c.damage(
          other,
          star,
          "forest",
          false,
          e,
          context("card", id, "starfall"),
        );
    }
  }
  if (pull) {
    let changed = false;
    fx(c, "forestPull", e, FOREST_IMPACT_TRIAL.pullRadius);
    for (const other of forestSearch(c, e, FOREST_IMPACT_TRIAL.pullRadius)) {
      if (
        other.id === e.id ||
        other.hp <= 0 ||
        other.forestTarget || other.gardenProp || other.gardenFood || other.castleProp || other.behavior?.rewardless ||
        ENEMIES[other.kind].boss ||
        other.elite
      )
        continue;
      const d = distance(e, other);
      if (d > FOREST_IMPACT_TRIAL.pullRadius || d < FOREST_IMPACT_TRIAL.pullStop) continue;
      const v = unit(e.x - other.x, e.y - other.y),
        f = Math.min(FOREST_IMPACT_TRIAL.pullDistance,d-FOREST_IMPACT_TRIAL.pullStop);
      const destination={x:other.x+v.x*f,y:other.y+v.y*f};
      if(c.s.rocks.some(rock=>segmentDistance(rock,other,destination)<rock.r+other.r))continue;
      move(other, v.x * f, v.y * f, other.r, c.s.rocks);
      changed = true;
    }
    if (changed) c.grid.rebuild(c.s.enemies);
  }
}
export function showForestTimeWalker(c:Combat,radius:number){
  fx(c,"forestEcho",c.s.player,radius,undefined,undefined,.25);
}
export function forestRepulse(c: Combat) {
  const p = c.s.player;
  let changed = false;
  fx(c, "forestRepulse", p, FOREST_IMPACT_TRIAL.repulseRadius);
  for (const e of forestSearch(c, p, FOREST_IMPACT_TRIAL.repulseRadius)) {
    if (
      e.hp <= 0 ||
      ENEMIES[e.kind].boss ||
      e.elite ||
      e.forestTarget || e.gardenProp || e.gardenFood || e.castleProp || e.behavior?.rewardless ||
      distance(p, e) > FOREST_IMPACT_TRIAL.repulseRadius + e.r
    )
      continue;
    const n = unit(e.x - p.x, e.y - p.y);
    const f=FOREST_IMPACT_TRIAL.repulseDistance, to={x:e.x+n.x*f,y:e.y+n.y*f};
    if(c.s.rocks.some(rock=>segmentDistance(rock,e,to)<rock.r+e.r))continue;
    move(e,n.x*f,n.y*f,e.r,c.s.rocks);
    changed = true;
  }
  if (changed) c.grid.rebuild(c.s.enemies);
}
