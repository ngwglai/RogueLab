import {expeditionGuard} from "./expeditionBossPressure";
import {noteBossMotion04} from "./chapterBossMotion04";
import {emitVisualEvent04,impactRole04} from "./chapterVisualEvents04";
import {terrainBoundaryPath04,terrainStructureBlocks04} from "./chapterTerrain04";
import { forestStopOverlap, forestTimedEnemyShot } from "./forestImpactClocks";
import { gardenHostedDamage,gardenWorldDamage,onGardenDamageApplied } from "./gardenWorld";
import { castleSeriesState, castleBorrowedGarden, cavern25ForestOwner, gardenBorrowedCavern } from "./cavern25Context";
import { lateCastleProjectile } from "./castleLateWorld";
import { castleWorldDamage,onCastlePropDamage,usesCastleBossWorld } from "./castleBossWorld";
import { queenDamage } from "./cavernQueen";
import { cavernTwinDamage } from "./cavernTwins";
import { applyCavernWallHit, cavernWorldDamage, hasCavernBossContext, usesCavernWorld } from "./cavernWorld";
import { useForestSoloHit } from "./forestAnnihilationCard";
import { tryForestReflect } from "./forestMirrorCard";
import { rewardForestDodge } from "./forestMobilityCards";
import { awakenMimic } from "./mimics";
import { forestCharacter } from "../data/characters";
import { maybeFeiyeAdvance } from "./forestFeiye";
import { feiyeExtraQ } from "./forestFeiyeState";
import { meiluRetaliate, meiluConvert } from "./forestMeilu";
import { meiluReduction, meiluState } from "./forestMeiluState";
import { moveForestPlayer, FOREST_POINTS_LIMIT, forestEnemyDamageFactor, forestRewind, recordForestPoint } from "./forestGeometry";
import { evolved, GROWTH_RULES } from "../data/growth";
import { damageBreakdown, type DamageContext } from "./damage";
import { afterHit, fireChain } from "./mechanics";
import { buildState } from "./buildState";
import { beginDefeat } from "./revival";
import { zoneContains } from "./attackGeometry";
import { temporary, hitCrystals, environment, addBuff } from "./environment";
import { selectTarget } from "./targeting";
import { skillStats } from "../data/skills";
import { weaponStats } from "../data/weapons";
import { modifier, soft } from "./fate";
import type { Run, Enemy, Bullet, Vec, Effect } from "./types";
import type { ChapterFeedbackCue } from "./chapterFeedbackCues";
import { ENEMIES, LIMITS, SKILLS, WEAPONS } from "../data/content";
import {
  closest,
  distance,
  random,
  unit,
  SpatialHash,
  segmentDistance,
  move,
} from "./math";
import { damageMultiplier } from "./progression";
import type { ForestSkillSlot } from "../data/forestSkills";
import {
  forestCombat,
  forestProjectile,
  markForestKill,
  syncForestGuard,
  type ForestBullet,
  type ForestDamageType,
} from "./forestCombatState";
import {
  baselineForestNumbers,
  forestDefense,
  type ForestGrowthHooks,
} from "./forestCombatGrowth";
import {
  castForest,
  forestCardExtras,
  forestDamagePreview,
  forestRepulse,
  pruneForestArrows,
  stepForestAttack,
  stepForestProjectile,
} from "./forestCombatActions";
export class Combat {
  effects: Effect[] = [];
  bulletPool: Bullet[] = [];
  grid = new SpatialHash<Enemy>();
  shake = 0;
  poseEvents = { cast: 0, hurt: 0, dash: 0 };
  /** Rendering cue only: never drives hit timing or adds a save field. */
  lunaRelease?: { at: number; angle: number; priority: number };
  meiluCue?: {at:number;kind:"ring"|"bloom"|"ward";priority:number};
  meiluHealFxUntil=0;
  feiyeCue?: { at:number;kind:"throw"|"cast";angle?:number };
  lastSound = "";
  sounds = new Set<string>();
  chapterFeedback?: Set<ChapterFeedbackCue>;
  onSound?: (kind:string)=>void;
  sound(kind: string) {
    this.onSound?.(kind);
    if (this.sounds.size < 24) this.sounds.add(kind);
  }
  constructor(
    public s: Run,
    public readonly forestGrowth?: ForestGrowthHooks,
  ) {}
  forestNumbers() {
    return this.forestGrowth?.read(this.s) ?? baselineForestNumbers(this.s);
  }
  forestMovementMultiplier() {
    const s = this.s,
      fc = forestCombat(s);
    if (!fc) return 1;
    syncForestGuard(s);
    return (
      (this.forestNumbers().speed / Math.max(Number.EPSILON, s.player.speed)) *
      (fc.gustUntil > s.time ? 1.25 : 1)
    );
  }
  forestAttack(kind: ForestDamageType) {
    const id = this.s.nextId++,
      a = this.forestGrowth?.startAttack?.(this.s, { kind, attackId: id });
    return {
      id,
      damageMultiplier: a?.damageMultiplier ?? 1,
      duplicate: !!a?.duplicate,
      duetOrdinal: a?.duetOrdinal,
    };
  }
  effect(p: Vec, kind: string, r = 30, text?: string) {
    if (this.effects.length < LIMITS.effects)
      this.effects.push({ ...p, kind, r, text, life: 0.45, maxLife: 0.45 });
  }
  damage(
    e: Enemy,
    amount: number,
    source: string,
    crit = true,
    origin?: Vec,
    context: DamageContext = {},
  ) {
    if (e.hp <= 0) return;
    if (this.s.environment?.mapId === "garden" && amount > 0)
      awakenMimic(this, e);
    const p = this.s.player;
    const kind = context.kind || "hit",
      state = buildState(this.s),
      fc = forestCombat(this.s);
    const type = fc
      ? context.damageType ||
        (kind === "proc"
          ? "card"
          : Object.hasOwn(SKILLS, source)
            ? "skill"
            : "attack")
      : undefined;
    const n = type ? this.forestNumbers() : undefined;
    const eligible = n
      ? type === "attack"
        ? crit
        : type === "skill" && crit && n.canSkillCrit
      : kind !== "proc" &&
        (crit || (kind === "burn" && !!p.upgrades.ember_cycle));
    const charged =
      eligible &&
      (n
        ? type === "attack" && kind === "hit" && !e.forestTarget && !e.behavior?.rewardless &&
          !!this.forestGrowth?.forcedCrit?.(this.s, type, context.attackId)
        : kind === "hit" && !!p.upgrades.blood_hunt && state.hunt);
    const critical =
      eligible && (charged || random(this.s) < (n?.critChance ?? p.crit));
    if (charged && !n) state.hunt = false;
    const damage =
      n && type
        ? forestDamagePreview(
            this,
            e,
            amount,
            type,
            n,
            critical,
            charged,
            origin,
            kind === "hit",
            type==="attack"&&kind==="hit"?useForestSoloHit(this.s,context.attackId,e,context.soloApproval):undefined,
          )
        : damageBreakdown(
            this.s,
            e,
            amount,
            source,
            critical,
            origin,
            context,
            charged,
          ).total;
    const aliceShield=type && e.cavernBoss?.kind==="alice" ? e.cavernBoss.shield : undefined;
    const miaShield=type && e.castleLate?.kind==="mia" ? e.castleLate : undefined;
    const outerBefore=(aliceShield?.durability??0)+(miaShield?.shield??0);
    const outcome = cavernTwinDamage(this,e,cavernWorldDamage(this,e,damage * forestEnemyDamageFactor(this.s, e),kind==="burn"?"dot":origin?"direct":"area",origin));
    const defended = castleWorldDamage(this.s,e,gardenHostedDamage(this.s,e,gardenWorldDamage(this.s,e,hasCavernBossContext(this.s,e.id)&&e.kind==="crystalQueen"?queenDamage(this.s,e,outcome):outcome)));
    const value=expeditionGuard(this.s,e,defended);
    if(e.bossGuard117&&defended-value>Math.max(1,e.maxHp*.001)&&this.s.time-(e.bossGuard117.cueAt??-10)>5){
      this.effect(e,"shield",e.r+8,"强韧");e.bossGuard117.cueAt=this.s.time;
    }
    const shield = e.behavior?.shield || 0,
      absorbed = Math.min(shield, value);
    if (e.behavior) e.behavior.shield -= absorbed;
    const actual = Math.min(e.hp, value - absorbed);
    const acceptedContact=actual>0 || absorbed>0 ||
      (aliceShield?.durability??0)+(miaShield?.shield??0)<outerBefore;
    e.hp -= value - absorbed;
    if(e.gardenProp||e.gardenFood)onGardenDamageApplied(this.s,e,actual);
    onCastlePropDamage(this,e,value-absorbed);
    if(this.s.chapterTerrain04&&actual>0&&e.hp<=0){
      const prop=e.gardenProp?.type;
      if(prop||e.gardenFood||e.castleProp)emitVisualEvent04(this.s,{
        kind:prop==="box"?"box-break":prop?"puppet-break":e.gardenFood?"box-break":"mirror-break",
        id:e.id,p:e,radius:e.r,source:prop==="box"?"nicole":prop?"aili":e.gardenFood?"pudding":"mia",
      });
    }
    if (e.hp <= 0)
      for (const x of this.s.enemies)
        if (x.behavior?.shieldOwner === e.id) x.behavior.shield = 0;
    e.hit = 0.1;
    this.s.stats.damage = Math.min(LIMITS.number, this.s.stats.damage + actual);
    const credit = context.credit || source;
    if(this.s.chapterTerrain04&&actual>0&&kind==="hit"&&type!=="card"&&origin&&context.attackId!==undefined){
      const role=impactRole04(credit);
      if(role)emitVisualEvent04(this.s,{kind:"role-contact",id:context.attackId,p:e,end:origin,
        radius:Math.max(7,Math.min(19,e.r*.66)),source:role});
    }
    this.s.stats.bySource[credit] = Math.min(
      LIMITS.number,
      (this.s.stats.bySource[credit] || 0) + actual,
    );
    if (this.effects.length < 60 && value >= 1)
      this.effect(
        e,
        critical ? "critical" : "damage",
        12,
        String(Math.round(value)),
      );
    if (type) {
      if (charged && acceptedContact)
        this.forestGrowth?.spendForcedCrit?.(this.s, context.attackId);
      const killed = e.hp <= 0;
      if (killed) markForestKill(e, type);
      if (kind==="hit"&&type!=="card"&&acceptedContact&&
          !e.forestTarget&&!e.castleProp&&!e.gardenProp&&!e.gardenFood)
        this.forestGrowth?.onDirectContact?.(this.s,e);
      if (actual > 0 && type !== "card" && !e.forestTarget) {
        const out = this.forestGrowth?.onHit?.(this.s, {
          kind: type,
          attackId: context.attackId,
          targetId: e.id,
          actualDamage: actual,
          critical,
          killed,
          direct: kind === "hit",
          rewardBearing: !e.behavior?.rewardless,
          raw: amount,
          source,
          ...(context.skillSlot === undefined ? {} : {skillSlot: context.skillSlot}),
        });
        if (out && (out.criticalWave > 0 || out.starfall > 0 || out.pull))
          forestCardExtras(
            this,
            e,
            context.attackId ?? this.s.nextId++,
            out.criticalWave,
            out.starfall,
            out.pull,
          );
        if (!this.forestGrowth)
          afterHit(this, e, source, type === "attack" && critical, context);
        if (killed && !e.behavior?.rewardless) {
          this.forestGrowth?.onKill?.(this.s, {
            kind: type,
            critical,
            boss: !!ENEMIES[e.kind].boss,
            elite: e.elite,
          });
          if (this.s.forestedCombat?.feiye) maybeFeiyeAdvance(this,e,type);
        }
      }
    } else afterHit(this, e, source, critical, context);
  }
  hurt(amount: number, kind?: "ambient", _owner?: number) {
    const p = this.s.player;
    if (this.s.phase !== "playing" || p.hp <= 0) return;
    if (p.invincible > 0) {
      if (kind !== "ambient" && rewardForestDodge(this.s,amount)) this.effect(p,"dash",31,"完美闪避");
      return;
    }
    const s = this.s,
      f = forestCombat(s);
    if (f) {
      if (!Number.isFinite(amount) || amount <= 0) return;
      // Conversion sees the actual incoming hit, before reduction, caps or shields.
      if(meiluConvert(this,amount))return;
      syncForestGuard(s);
      const n = this.forestNumbers(),
        perRank = [0.2, 0.3, 0.4][f.stormRank - 1];
      const frail =
        n.incomingFrailMultiplier ??
        (n.incomingMultiplier === undefined
          ? 1
          : n.incomingMultiplier / Math.max(0.1, 1 - n.reduction));
      amount *= (1 - Math.min(.90,forestDefense(s,n,perRank)+meiluReduction(s))) * frail;
      amount = Math.min(amount, this.forestGrowth?.limit?.(s) ?? Infinity);
    } else amount *= modifier(s, "taken");
    const shieldBefore = p.shield;
    const ownedRemainder = f ? this.forestGrowth?.absorb?.(s, amount) : undefined;
    if (ownedRemainder !== undefined) amount = ownedRemainder;
    else {
      // Outside the explicitly owned C22 shield, preserve the original guard order.
      const a = Math.min(p.shield, amount);
      p.shield -= a;
      amount -= a;
      if (f?.guardRemaining)
        f.guardRemaining = Math.max(0, f.guardRemaining - Math.max(0, shieldBefore - p.shield));
    }
    const oldHp = p.hp;
    p.hp = Math.max(0, p.hp - amount);
    p.invincible = 0.65;
    const lost = Math.max(0, oldHp - p.hp);
    s.stats.taken = Math.min(
      LIMITS.number,
      s.stats.taken + (f ? lost : amount),
    );
    this.shake = 0.15;
    this.sound("hurt");
    if(lost>0)this.chapterFeedback?.add("hurt");
    this.poseEvents.hurt++;
    this.effect(p, "hurt", 35);
    if (p.hp <= 0) {
      if (beginDefeat(s)) this.sound("defeatPlayer");
    } else if (f && lost > 0) {
      if(this.forestGrowth?.postHpLoss?.(s,lost))forestRepulse(this);
      if(meiluState(s))meiluRetaliate(this);
    }
  }
  heal(amount: number) {
    const p = this.s.player;
    if (p.hp <= 0) return;
    if (forestCombat(this.s) && this.forestGrowth?.heal) {
      this.forestGrowth.heal(this.s, amount);
      return;
    }
    const n = Math.min(amount, p.maxHp - p.hp);
    p.hp += n;
    this.s.stats.healed = Math.min(LIMITS.number, this.s.stats.healed + n);
  }
  burn(e: Enemy, power: number, source: string) {
    e.burn = 3 + soft(this.s.player.upgrades.burn || 0, 4);
    e.burnPower =
      power *
      (1 + soft(this.s.player.upgrades.burn || 0, 4) * GROWTH_RULES.burnStep);
    e.burnSource = source;
  }
  area(
    p: Vec,
    r: number,
    damage: number,
    kind: string,
    source: string,
    context: DamageContext = {},
  ) {
    this.effect(p, kind, r);
    hitCrystals(
      this,
      p,
      r,
      damage *
        damageMultiplier(this.s) *
        modifier(this.s, "damage", source) *
        temporary(this.s, "damage"),
    );
    if(hasCavernBossContext(this.s))for(const rock of [...this.s.rocks])
      if(rock.cavernObstacle&&distance(p,rock)<r+rock.r)
        applyCavernWallHit(this.s,rock,damage);
    for (const e of this.grid.nearby(p, r + 64)) {
      if (e.hp <= 0 || distance(p, e) > r + e.r) continue;
      this.damage(
        e,
        damage,
        source,
        context.kind !== "proc",
        undefined,
        context,
      );
      if (kind === "fire" && context.kind !== "proc")
        this.burn(e, damage * 0.15, source);
      if (kind === "ice") {
        e.freeze = 1.2;
        e.slow = 4;
      }
      if (kind === "slash" || kind === "ward") {
        const n = unit(e.x - p.x, e.y - p.y);
        if(!(hasCavernBossContext(this.s,e.id)&&e.kind==="titan"))move(e, n.x * 22, n.y * 22, e.r, this.s.rocks);
        if(e.gardenBoss)e.gardenBoss.p={x:e.x,y:e.y};
        if(e.cavernBoss&&gardenBorrowedCavern(this.s,e.id))e.cavernBoss.pos={x:e.x,y:e.y};
      }
    }
    if (kind === "fire" && context.kind !== "proc")
      fireChain(this, p, damage, source, r);
  }
  shoot(
    p: Vec,
    dir: Vec,
    damage: number,
    kind: string,
    source: string,
    enemy = false,
    options: Partial<Bullet> = {},
  ) {
    if (this.s.bullets.length >= (enemy ? LIMITS.bullets - 96 : LIMITS.bullets))
      return false;
    const n = unit(dir.x, dir.y);
    const b = this.bulletPool.pop() || ({} as Bullet);
    delete b.motion;
    delete b.forestFlight;
    delete b.forestTimeOwner;
    delete b.status;
    delete b.reflected;
    delete (b as ForestBullet).forestProjectile;
    const allocatedId = this.s.nextId++;
    // Some actor origins previously overrode the allocated ID through the spread.
    // Reflection references this ID; only the unrelated actor payload is omitted.
    const origin = p as Vec & { id?: number };
    const id = Object.prototype.propertyIsEnumerable.call(origin, "id")
      ? origin.id
      : allocatedId;
    Object.assign(
      b,
      {
        id,
        x: p.x,
        y: p.y,
        vx: n.x * (enemy ? 190 : 490),
        vy: n.y * (enemy ? 190 : 490),
        r: enemy ? 7 : 6,
        damage,
        life: enemy ? 6 : 1.5,
        enemy,
        pierce: 0,
        hits: [],
        kind,
        source,
        homing: false,
        split: false,
      },
      options,
    );
    if(b.enemy){const owner=forestTimedEnemyShot(this.s,p,b.motion);if(owner)b.forestTimeOwner=owner;}
    this.s.bullets.push(b);
    if(this.chapterFeedback&&b.damage>0){
      if(b.enemy&&(options.motion?.wait??0)>0)this.chapterFeedback.add("dangerArmed");
      else if(!b.enemy){
        const shot=forestProjectile(b);
        if(shot&&shot.kind!=="card"&&(shot.credit==="lief:auto"||shot.credit==="lief:q"))
          this.chapterFeedback.add("attackBow");
      }
    }
    return true;
  }
  zone(
    p: Vec,
    r: number,
    damage: number,
    kind: string,
    enemy: boolean,
    delay = 0.65,
    life = 0.2,
    source = kind,
  ) {
    if (this.s.zones.length >= (enemy ? LIMITS.zones - 16 : LIMITS.zones))
      return;
    this.s.zones.push({
      ...p,
      id: this.s.nextId++,
      r,
      damage,
      kind,
      enemy,
      delay,
      life,
      tick: 0,
      source,
    });
    if(enemy&&damage>0&&delay>0)this.chapterFeedback?.add("dangerArmed");
    return this.s.zones.at(-1)!;
  }
  cast(slot: number, aim: Vec) {
    const p = this.s.player;
    if (
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > 2 ||
      !Number.isFinite(aim.x) ||
      !Number.isFinite(aim.y) ||
      this.s.phase !== "playing" ||
      (p.cooldowns[slot] > 0 && !(slot===0&&feiyeExtraQ(this.s)))
    )
      return false;
    if (forestCombat(this.s))
      return castForest(this, slot as ForestSkillSlot, aim);
    const id = p.skills[slot],
      lv = p.skillLevels[id],
      d = unit(aim.x - p.x, aim.y - p.y),
      range = Math.min(450, distance(aim, p)),
      target = { x: p.x + d.x * range, y: p.y + d.y * range };
    const zonesNeeded =
      id === "storm"
        ? skillStats(id, lv).shots
        : id === "fire"
          ? lv >= 3
            ? 3
            : 1
          : ["ice", "bloom"].includes(id)
            ? 1
            : 0;
    const bulletsNeeded = id === "lance" ? (lv >= 3 ? 3 : 1) : 0;
    if (
      this.s.zones.length + zonesNeeded > LIMITS.zones ||
      this.s.bullets.length + bulletsNeeded > LIMITS.bullets
    ) {
      this.s.event = "战场能量密集，请稍后施法（未消耗冷却）";
      this.s.eventUntil = this.s.time + 2;
      return false;
    }
    const stats = skillStats(id, lv);
    p.cooldowns[slot] =
      SKILLS[id].cooldown * p.cooldown * temporary(this.s, "cooldown");
    this.sound("cast-" + p.skills[slot]);
    this.poseEvents.cast++;
    if (id === "fire") {
      this.zone(
        target,
        stats.radius,
        stats.damage,
        "fire",
        false,
        0.25,
        stats.duration,
      );
      if (lv >= 3)
        for (const dx of [-95, 95])
          this.zone(
            { x: target.x + dx, y: target.y },
            70,
            65,
            "fire",
            false,
            0.6,
            0.8,
          );
    }
    if (id === "ice") {
      this.area(p, stats.radius, stats.damage, "ice", "ice");
      this.zone(p, stats.radius, 12, "ice", false, 0, stats.duration);
    }
    if (id === "lance") {
      for (let i = 0; i < (lv >= 3 ? 3 : 1); i++) {
        const a =
          Math.atan2(d.y, d.x) + (i - ((lv >= 3 ? 3 : 1) - 1) / 2) * 0.15;
        this.shoot(
          p,
          { x: Math.cos(a), y: Math.sin(a) },
          stats.damage,
          "lance",
          "lance",
          false,
          {
            vx: Math.cos(a) * 950,
            vy: Math.sin(a) * 950,
            pierce: 25,
            r: stats.radius,
            life: 0.8,
          },
        );
      }
    }
    if (id === "ward") {
      p.shield = Math.min(200, p.shield + stats.shield);
      p.invincible = Math.max(p.invincible, stats.duration);
      this.area(p, stats.radius, stats.damage, "ward", "ward");
    }
    if (id === "bloom") {
      this.heal(stats.heal);
      this.zone(
        p,
        stats.radius,
        stats.damage,
        "bloom",
        false,
        0,
        stats.duration,
      );
      this.effect(p, "bloom", 130);
    }
    if (id === "storm") {
      for (let i = 0; i < skillStats(id, lv).shots; i++) {
        const a = i * 2.4,
          r = i === 0 ? 0 : 70 + random(this.s) * 190;
        this.zone(
          { x: target.x + Math.cos(a) * r, y: target.y + Math.sin(a) * r },
          130,
          stats.damage,
          "storm",
          false,
          0.2 + i * 0.14,
          0.25,
          "storm",
        );
      }
      for (const b of this.s.bullets) if (b.enemy) b.life = 0;
      this.shake = 0.2;
    }
    return true;
  }
  auto(dt: number, qPreview?: Vec) {
    if (this.s.phase !== "playing") return;
    const p = this.s.player;
    const fc = forestCombat(this.s);
    if (fc) stepForestAttack(this, dt, qPreview);
    for (const key of Object.keys(p.weapons) as (keyof typeof WEAPONS)[]) {
      if (fc && key === forestCharacter(fc.character)?.weapon) continue;
      p.weaponTimers[key] -= dt;
      if (p.weaponTimers[key] > 0) continue;
      const w = WEAPONS[key],
        lv = p.weapons[key]!,
        mult = weaponStats(key, lv).damage / w.damage;
      p.weaponTimers[key] =
        w.interval /
        ((w.interval / weaponStats(key, lv).interval) *
          modifier(this.s, "interval", key) *
          temporary(this.s, "interval"));
      const enemy = selectTarget(
        this.s,
        key,
        w.range,
        environment(this.s).targets[key],
      );
      if (enemy) environment(this.s).targets[key] = enemy.id;
      const target =
        enemy ||
        environment(this.s).crystals.find(
          (x) =>
            distance(p, x) < w.range &&
            !this.s.rocks.some(
              (r) => r.crystalId !== x.id && segmentDistance(r, p, x) < r.r + 3,
            ),
        );
      if (target) this.sound(evolved(lv) ? "attackStrong" : "attack");
      if (key === "blade") {
        this.area(
          p,
          w.range +
            Math.min(240, (p.upgrades.wide || 0) * 18) +
            (evolved(lv) ? GROWTH_RULES.bladeEvolutionRadius : 0),
          w.damage * mult,
          "slash",
          key,
        );
        p.shield += Math.min(
          Math.max(0, 80 - p.shield),
          Math.min(40, (p.upgrades.wide || 0) * 2),
        );
        continue;
      }
      if (key === "orbit") {
        const count =
          2 +
          (p.upgrades.satellite || 0) +
          (evolved(lv) ? GROWTH_RULES.evolvedSatellites : 0);
        for (let i = 0; i < count; i++) {
          const a = this.s.time * 2 + (i * Math.PI * 2) / count;
          const pos = {
            x: p.x + Math.cos(a) * (95 + (p.upgrades.satellite || 0) * 12),
            y: p.y + Math.sin(a) * (95 + (p.upgrades.satellite || 0) * 12),
          };
          this.area(pos, 29, w.damage * mult, "orbit", key);
          for (const e of this.grid.nearby(pos, 65))
            if (distance(e, pos) < e.r + 30) e.slow = 1.5;
        }
        continue;
      }
      if (!target) {
        p.weaponTimers[key] = 0.08;
        continue;
      }
      const dir = unit(target.x - p.x, target.y - p.y),
        angle = Math.atan2(dir.y, dir.x);
      const count =
        key === "bow"
          ? 1 +
            (p.upgrades.fork || 0) +
            (evolved(lv) ? GROWTH_RULES.evolvedBowArrows : 0)
          : key === "drone"
            ? 2 + (p.upgrades.swarm || 0)
            : 1;
      for (let i = 0; i < count; i++) {
        const a = angle + (i - (count - 1) / 2) * 0.14;
        const pos =
          key === "drone"
            ? {
                x: p.x + Math.cos(this.s.time + i * 2) * 50,
                y: p.y + Math.sin(this.s.time + i * 2) * 50,
              }
            : p;
        this.shoot(
          pos,
          { x: Math.cos(a), y: Math.sin(a) },
          w.damage * mult,
          key,
          key,
          false,
          {
            pierce: p.upgrades.pierce || 0,
            homing: !!p.upgrades.homing || (key === "drone" && evolved(lv)),
            split: key === "bow" && !!p.upgrades.split,
            r: key === "ember" ? 10 : 5,
          },
        );
      }
      if (key === "drone")
        p.weaponTimers[key] /= 1 + (p.upgrades.swarm || 0) * 0.2;
      if (this.s.journey)
        p.weaponTimers[key] = Math.max(w.interval / 3, p.weaponTimers[key]);
    }
  }
  private enemyZoneImpact(z: import("./types").Zone) {
    const s = this.s, p = s.player;
    if (!zoneContains(z, p)) return;
    const borrowed=z.shape?.owner??z.garden25Owner;
    if(borrowed!==undefined&&castleBorrowedGarden(s,borrowed)&&s.rocks.some(r=>segmentDistance(r,z,p)<r.r))return;
    if (!forestCombat(s)) {
      this.hurt(z.damage, undefined, z.shape?.owner);
      return;
    }
    // A locked wolf physically hits from its moving body; this zone is the warning only.
    if (z.kind === "forestBite" || z.kind === "forestHunt") return;
    const previous = p.hp + p.shield;
    this.hurt(z.damage, undefined, z.shape?.owner);
    if (p.hp + p.shield >= previous || s.phase !== "playing") return;
    if (z.kind === "forestLoneRoar") addBuff(s, "slow", 1.6, "enemy");
    if (z.kind === "forestSlam" && z.shape) {
      const x = p.x, y = p.y, angle = z.shape.angle;
      moveForestPlayer(s, Math.cos(angle) * 86, Math.sin(angle) * 86);
      const moved = Math.hypot(p.x - x, p.y - y);
      if (moved > 0.01) this.effect(p, "forestSlamImpact", moved);
    }
  }
  projectiles(frameDt: number) {
    const s = this.s, hostedForest=cavern25ForestOwner(s), stop=forestStopOverlap(s,frameDt);
    for (const b of s.bullets) {
      if (s.phase !== "playing") break;
      const dt=b.enemy&&b.forestTimeOwner?frameDt-stop:frameDt;
      if(dt!==frameDt&&dt<=1e-8)continue;
      if (!b.enemy && forestProjectile(b) && forestCombat(s)) {
        stepForestProjectile(this, b, dt);
        continue;
      }
      const f = b.forestFlight;
      const reverse = f?.rewind !== undefined || f?.brake !== undefined;
      if (b.motion && !reverse) {
        const m = b.motion;
        if (!s.enemies.some((e) => e.id === m.owner && e.hp > 0)) {
          b.life = 0;
          continue;
        }
        if (m.wait > 0) {
          m.wait -= dt;
          continue;
        }
        if (m.bounces > 0 && m.bounceIn !== undefined) {
          m.bounceIn -= dt;
          if (m.bounceIn <= 0) {
            b.vy = -b.vy;
            m.bounces--;
            m.bounceIn = 0.8;
          }
        }
        const speed = Math.hypot(b.vx, b.vy);
        if (m.track > 0) {
          const desired = Math.atan2(s.player.y - b.y, s.player.x - b.x),
            current = Math.atan2(b.vy, b.vx);
          const delta = Math.atan2(
            Math.sin(desired - current),
            Math.cos(desired - current),
          );
          const a = current + Math.max(-dt * 1.5, Math.min(dt * 1.5, delta));
          b.vx = Math.cos(a) * speed;
          b.vy = Math.sin(a) * speed;
          m.track = Math.max(0, m.track - dt);
        }
        if (m.turn) {
          const a = Math.atan2(b.vy, b.vx) + m.turn * dt;
          b.vx = Math.cos(a) * speed;
          b.vy = Math.sin(a) * speed;
        }
        if (
          m.bounces > 0 &&
          (b.x + b.vx * dt < b.r ||
            b.x + b.vx * dt > LIMITS.world - b.r ||
            b.y + b.vy * dt < b.r ||
            b.y + b.vy * dt > LIMITS.world - b.r)
        ) {
          if (b.x + b.vx * dt < b.r || b.x + b.vx * dt > LIMITS.world - b.r)
            b.vx = -b.vx;
          if (b.y + b.vy * dt < b.r || b.y + b.vy * dt > LIMITS.world - b.r)
            b.vy = -b.vy;
          m.bounces--;
        }
      }
      if (!reverse) b.life -= dt;
      if (b.life <= 0) continue;
      const before = { x: b.x, y: b.y };
      const tinaFirst=!!s.chapterTerrain04&&b.enemy&&b.source==="witch"&&b.motion&&f?.points.length===1&&!reverse;
      if (b.homing) {
        const target = closest(b, s.enemies, 220);
        if (target) {
          const d = unit(target.x - b.x, target.y - b.y),
            speed = Math.hypot(b.vx, b.vy);
          b.vx += (d.x * speed - b.vx) * Math.min(1, dt * 8);
          b.vy += (d.y * speed - b.vy) * Math.min(1, dt * 8);
        }
      }
      if (f && reverse) {
        if (!s.enemies.some((e) => e.id === b.motion?.owner && e.hp > 0)) {
          b.life = 0;
          continue;
        }
        forestRewind(f, b, dt, Math.hypot(b.vx, b.vy) * 0.82);
        if (f.points.length <= 1 || f.points.length >= FOREST_POINTS_LIMIT) b.life = 0;
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (f) {
          recordForestPoint(f, b);
          if (f.points.length >= FOREST_POINTS_LIMIT) b.life = 0;
        }
      }
      if (b.x < 0 || b.y < 0 || b.x > LIMITS.world || b.y > LIMITS.world)
        b.life = 0;
      // A shot may cross a clearing, not the solid cliff between two concave pockets.
      if(s.chapterTerrain04&&(!terrainBoundaryPath04(s,before,b,b.r)||terrainStructureBlocks04(s,before,b,b.r))){b.life=0;continue;}
      if(tinaFirst&&b.life>0&&(b.x!==before.x||b.y!==before.y)){
        const owner=s.enemies.find(e=>e.id===b.motion!.owner&&e.kind==="witch"&&e.hp>0);
        if(owner)noteBossMotion04(s,owner,"release",b.vx);
      }
      if (!b.enemy && b.kind !== "lance") {
        const rock = s.rocks.find(
          (r) => segmentDistance(r, before, b) < r.r + b.r,
        );
        if (rock) {
          applyCavernWallHit(s,rock,b.damage);
          if (rock.crystalId)
            hitCrystals(
              this,
              rock,
              2,
              b.damage *
                damageMultiplier(s) *
                modifier(s, "damage", b.source) *
                temporary(s, "damage"),
            );
          b.life = 0;
          continue;
        }
      }
      if (b.enemy) {
        if(b.motion&&(castleBorrowedGarden(s,b.motion.owner)||gardenBorrowedCavern(s,b.motion.owner)||hostedForest!==undefined&&b.forestFlight&&b.motion.owner===hostedForest)&&
          s.rocks.some(r=>segmentDistance(r,before,b)<r.r+b.r)){b.life=0;continue;}
        if((s.castleBossQa===1||castleSeriesState(s)&&b.motion?.owner!==undefined&&
          castleSeriesState(s)?.schedule.active?.actors.some(a=>a.id===b.motion!.owner&&(a.kind==="mia"||a.kind==="selena")))&&b.motion){lateCastleProjectile(this,b,before,dt);if(b.life<=0)continue;}
        if (segmentDistance(s.player, before, b) < b.r + 16) {
          const vulnerable = s.player.invincible <= 0 && s.player.hp > 0;
          const total=s.player.hp+s.player.shield;
          if(vulnerable&&tryForestReflect(s,b,before,dt)){
            this.effect(b,"reflect",34,"镜面反射");
            continue;
          }
          this.hurt(b.damage, undefined, b.motion?.owner);
          if(usesCastleBossWorld(s)&&b.kind==="paint-pushing-wave"&&s.player.hp>0&&s.player.hp+s.player.shield<total){
            const dir=unit(b.vx,b.vy);move(s.player,dir.x*54,dir.y*54,16,s.rocks);
          }
          if (b.status && vulnerable) addBuff(s, b.status, 5, "enemy");
          b.life = 0;
        }
        continue;
      }
      for (const e of this.grid.nearby(b, 80 + Math.hypot(b.vx, b.vy) * dt)) {
        if (
          e.hp <= 0 ||
          b.hits.includes(e.id) ||
          segmentDistance(e, before, b) > e.r + b.r
        )
          continue;
        b.hits.push(e.id);
        if (
          e.kind === "mirror" &&
          (e.behavior?.reflecting || 0) > 0 &&
          (e.behavior?.warning || 0) <= 0 &&
          !b.reflected &&
          b.kind !== "lance"
        ) {
          b.reflected = true;
          b.enemy = true;
          b.homing = false;
          b.split = false;
          b.pierce = 0;
          b.damage = Math.min(12, b.damage * 0.3);
          b.vx *= -0.65;
          b.vy *= -0.65;
          b.life = Math.min(1.5, b.life);
          b.source = "mirror";
          this.effect(e, "reflect", 40);
          break;
        }
        this.damage(e, b.damage, b.source, true, before);
        if (b.kind === "ember") {
          this.burn(e, b.damage * 0.18, b.source);
          this.area(
            e,
            evolved(s.player.weapons.ember || 0)
              ? GROWTH_RULES.emberEvolutionRadius
              : GROWTH_RULES.emberRadius,
            b.damage * 0.4,
            "fire",
            b.source,
          );
        }
        if (b.split) {
          b.split = false;
          for (let i = -1; i <= 1; i++) {
            const a = Math.atan2(b.vy, b.vx) + i * 0.65;
            this.shoot(
              e,
              { x: Math.cos(a), y: Math.sin(a) },
              b.damage * 0.5,
              "fragment",
              b.source,
              false,
              { life: 0.45, hits: [e.id] },
            );
          }
        }
        if (b.pierce-- <= 0) {
          b.life = 0;
          break;
        }
      }
    }
    let write = 0;
    for (const b of s.bullets) {
      if (b.life > 0) s.bullets[write++] = b;
      else if (this.bulletPool.length < LIMITS.bullets) this.bulletPool.push(b);
    }
    s.bullets.length = write;
    pruneForestArrows(this);
    const dt=frameDt; // Area warning and hazard clocks are never stopped.
    for (const z of s.zones) {
      if (s.phase !== "playing") break;
      if (z.life <= 0) continue;
      if (z.forestOwner !== undefined && !s.enemies.some((e) => e.id === z.forestOwner && e.hp > 0)) {
        z.life = 0;
        continue;
      }
      if (z.shape) {
        if (!s.enemies.some((e) => e.id === z.shape!.owner && e.hp > 0)) {
          z.life = 0;
          continue;
        }
        if (z.delay <= 0) {
          z.shape.angle += z.shape.omega * dt;
          z.x += z.shape.vx * dt;
          z.y += z.shape.vy * dt;
        }
      }
      if (z.delay > 0) {
        z.delay -= dt;
        continue;
      }
      z.life -= dt;
      if (z.enemy && z.shape) {
        if(s.chapterTerrain04&&z.source==="warden"&&z.kind==="forestSlam"){
          const b=s.enemies.find(e=>e.id===z.shape!.owner&&e.kind==="warden"&&e.hp>0);
          if(b)noteBossMotion04(s,b,"release",Math.cos(z.shape.angle));
        }
        this.enemyZoneImpact(z);
        continue;
      }
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = 0.5;
      if (z.enemy) {
        this.enemyZoneImpact(z);
      } else {
        this.area(z, z.r, z.damage, z.kind, z.source);
        if (z.kind === "bloom" && distance(z, s.player) < z.r) this.heal(4);
      }
    }
    s.zones = s.zones.filter((z) => z.life > 0);
  }
  tickEffects(dt: number) {
    for (const e of this.effects) e.life -= dt;
    this.effects = this.effects.filter((e) => e.life > 0);
    this.shake = Math.max(0, this.shake - dt);
  }
}
