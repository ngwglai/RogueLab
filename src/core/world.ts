import {chapterBalance1224,chapterForgeLayers} from "./chapterBalance1224";
import {noteBossMotion04} from "./chapterBossMotion04";
import {emitVisualEvent04} from "./chapterVisualEvents04";
import {terrainMove04,terrainRunFits04} from "./chapterTerrain04";
import { masteryLandingCheck, MASTERY_TRIAL, ownedMastery } from "./forestMasteryPrivate";
import { showForestTimeWalker } from "./forestCombatActions";
import { finishForestTimeWalker, forestStopStartsFrame, FOREST_IMPACT_CLOCKS, pruneForestImpactClocks } from "./forestImpactClocks";
import { pruneForestImpact } from "./forestImpactCards";
import {castleSeriesState} from "./cavern25Context";
import {
  beginForestDashCards, canTraceForestDash, endForestDashCards, forestDashContacts,
  FOREST_DASH_CARD_RULES, commitForestDashCost, forestDashReady, forestTravelRatio,
  forestPickupRatio, tickForestDashRecharge, tickForestMobilityCards,
} from "./forestMobilityCards";
import { steerLunaCharge } from "./forestLuna";
import { canResumeCross24 } from "./chapterRules";
import { observeCavern25Defeat } from "./cavern25World";
import { castleBorrowedGarden } from "./cavern25Context";
import { chapterCrossState } from "./chapterRules";
import { activeCastleTrap,castlePlayerBounds,defeatCastleWorldBoss,usesCastleBossWorld } from "./castleBossWorld";
import { gardenMove,hasGardenContext,usesGardenWorld,settleGardenBoss } from "./gardenWorld";
import type { GardenTravel } from "./gardenClockwork";
import { tickForestTalisman } from "./forestStatusCards";
import { tickMimicEscapes } from "./mimics";
import { buildState } from "./buildState";
import { CORE_PARAMS } from "../data/cards/cores";
import { GROWTH_RULES } from "../data/growth";
import {
  ensureRevival,
  acceptRevival,
  declineRevival,
  tickRevival,
  rewardBossLife,
  REVIVAL_RULES,
} from "./revival";
import { ensureWaves, prepareRest } from "./waves";
import { addExperienceGem } from "./gems";
import { environment, tickEnvironment, temporary } from "./environment";
import { childSpawn } from "./creatureAI";
import { mapDefinition, ENV_RULES } from "../data/maps";
import { castleActionSpeed, creditCastleBellGold } from "./castleBells";
import { ENEMY_RULES } from "../data/enemies";
import { ensureDeck } from "./deckState";
import { rollDrops, collectDrops } from "./drops";
import { modifier, soft } from "./fate";
import type { Run, Input } from "./types";
import { Combat } from "./combat";
import { ai, director, spawn } from "./director";
import { ENEMIES, LIMITS } from "../data/content";
import { checkLevel, applyUpgrade } from "./progression";
import { distance, move, unit, clamp } from "./math";
import { earn, rewardChapterBossTrophy } from "./market";
import { rating } from "./campaign";
import { forestCombat, forestKillType, syncForestGuard } from "./forestCombatState";
import { creditForestCooldownBoss, tickForestCooldownCards } from "./forestCooldownCards";
import { forestGrowth } from "./forestGrowthState";
import { growthStats, onGrowthDash } from "./forestGrowth";
import { queueBossReward } from "./forestProgression";
import { playableForestGrowth } from "./forestPorts";
import { activeUniversalWeapons } from "./forestGrowthState";
import { createForestUniversalPort, stepForestUniversalWeapons } from "./forestUniversalWeapons";
import { activeForestSolids, moveForestPlayer } from "./forestGeometry";
export class World extends Combat {
  onEnemyDefeated?:(kind:import("./types").EnemyId)=>void;
  constructor(s: Run) {
    super(s, forestGrowth(s) ? playableForestGrowth : undefined);
    ensureDeck(s);
    ensureWaves(s);
    ensureRevival(s);
    this.grid.rebuild(s.enemies);
  }
  advancePresentation(dt: number) {
    const prior = this.s.phase;
    const changed = tickRevival(this.s, dt);
    if (changed && prior === "dying" && this.s.phase === "reviving")
      this.presentRevivalStart();
    if (changed && this.s.phase === "playing") {
      this.effect(this.s.player, "revive", REVIVAL_RULES.clearRadius);
      this.sound("revived");
      this.checkLevelCue();
    }
    return changed;
  }
  revive() {
    if (!acceptRevival(this.s)) return false;
    this.presentRevivalStart();
    return true;
  }
  private presentRevivalStart() {
    const kept = [];
    for (const b of this.s.bullets) {
      if (b.enemy && distance(b, this.s.player) <= REVIVAL_RULES.clearRadius) {
        if (this.bulletPool.length < LIMITS.bullets) this.bulletPool.push(b);
      } else kept.push(b);
    }
    this.s.bullets = kept;
    this.effect(this.s.player, "revive", REVIVAL_RULES.clearRadius);
    this.sound("revive");
  }
  declineRevival() {
    return declineRevival(this.s);
  }
  choose(id: string) {
    if(!this.chapterFeedback)return applyUpgrade(this.s,id);
    const level=this.s.player.level, chosen=applyUpgrade(this.s, id);
    if(chosen&&this.s.player.level>level)this.chapterFeedback?.add("level");
    return chosen;
  }
  private checkLevelCue(){
    if(!this.chapterFeedback)return checkLevel(this.s);
    const level=this.s.player.level;
    checkLevel(this.s);
    if(this.s.player.level>level)this.chapterFeedback?.add("level");
  }
  continueEndless() {
    if (this.s.phase !== "victory") return;
    if (this.s.journey) {
      if (rating(this.s) < 3) return;
      this.s.journey.paidKills = this.s.stats.kills;
      this.s.journey.paidBosses = this.s.stats.bosses;
    }
    this.s.mode = "endless";
    this.s.phase = "playing";
    this.s.victoryClaimed = true;
    this.s.player.hp = this.s.player.maxHp;
    checkLevel(this.s);
  }
  step(dt: number, input: Input) {
    if (this.s.phase !== "playing" || !Number.isFinite(dt) || dt <= 0) return;
    if(this.s.chapterFence){
      if(!canResumeCross24(this.s))return;
      // A mere read of a previous safe fence never mutates or claims the run.
      delete this.s.chapterFence;
    }
    dt = Math.min(dt, 1 / 20);
    const s = this.s,
      p = s.player;
    const sampled = forestCombat(s);
    prepareRest(this);
    s.time = Math.min(LIMITS.number, s.time + dt);
    if (sampled) {
      tickForestMobilityCards(s);
      // This period boundary precedes the frame's new hazards/hostile contacts.
      if(tickForestTalisman(s))this.effect(p,"ward",27,"护身符");
    }
    this.tickEffects(dt);
    if(sampled&&forestStopStartsFrame(s,dt))this.effect(p,"ward",28,"时间停止");
    tickEnvironment(this, dt, spawn);
    if (s.phase !== "playing") {
      this.settleDeaths();
      return;
    }
    p.invincible = Math.max(0, p.invincible - dt);
    tickForestDashRecharge(s,dt);
    const cooldownDt = castleActionSpeed(s, dt);
    tickForestCooldownCards(s, cooldownDt);
    const previousDash = p.dash;
    p.dash = Math.max(0, p.dash - dt);
    if (sampled && previousDash > 0 && p.dash === 0){
      const at=Math.max(0,s.time-Math.max(0,dt-previousDash));
      endForestDashCards(s,at);
      if(finishForestTimeWalker(s,at))showForestTimeWalker(this,FOREST_IMPACT_CLOCKS.walkerRadius);
    }
    if (sampled) syncForestGuard(s);
    const numbers = sampled ? growthStats(s) : undefined;
    this.heal((numbers?.regen ?? p.regen) * dt);
    let nx = clamp(input.x, -1, 1),
      ny = clamp(input.y, -1, 1);
    if (nx || ny) {
      const n = unit(nx, ny);
      nx = n.x;
      ny = n.y;
      if (p.dash <= 0) {
        p.dx = nx;
        p.dy = ny;
      }
    }
    let blinkLanded=false;
    if (input.dash && forestDashReady(s)) {
      const dashAim = input.dashAim;
      if (sampled && dashAim && Number.isFinite(dashAim.x) && Number.isFinite(dashAim.y) && Math.hypot(dashAim.x, dashAim.y) > 0) {
        const d = unit(dashAim.x, dashAim.y);
        p.dx = d.x;
        p.dy = d.y;
      }
      const blink=ownedMastery(s)==="mage";
      const start=blink?{x:p.x,y:p.y}:undefined;
      const range=blink?p.speed*this.forestMovementMultiplier()*temporary(s,"speed")*.18*4*
        forestTravelRatio(s)*MASTERY_TRIAL.blinkDistanceMultiplier:0;
      const landing=start?{x:start.x+p.dx*range,y:start.y+p.dy*range}:undefined;
      const blinkSolids=landing?[...s.rocks,...activeForestSolids(s)]:[];
      if(!landing||masteryLandingCheck(blinkSolids)(landing)&&terrainRunFits04(s,landing,16)){
        if (sampled) onGrowthDash(s);
        if (p.upgrades.glass_comet) {
          p.hp = Math.max(Math.min(1, p.hp), p.hp * (1 - CORE_PARAMS.comet.cost));
          buildState(s).dashUntil = Math.min(
            1e12,
            s.time + CORE_PARAMS.comet.duration,
          );
        }
        p.dash = 0.18;
        if (sampled) beginForestDashCards(s);
        p.invincible = Math.max(p.invincible, FOREST_DASH_CARD_RULES.dodgeWindow);
        const layers = (sampled ? p.upgrades.speed : p.upgrades.stride) || 0;
        const steps = sampled&&chapterBalance1224(s)?chapterForgeLayers(layers)*(.60):layers;
        commitForestDashCost(s,s.journey && steps > 7
            ? 1.3 / (1 + ((steps - 7) * 0.2) / 1.3)
            : Math.max(1.3, 2.7 - steps * 0.2));
        this.effect(p, "dash", 45);
        this.sound("dash");
        this.poseEvents.dash++;
        if(landing&&start){
          p.x=landing.x;p.y=landing.y;
          if(canTraceForestDash(s)){
            const raw=FOREST_DASH_CARD_RULES.starPower*this.forestNumbers().power;
            for(const {target,at} of forestDashContacts(s,[start,landing],blinkSolids,activeCastleTrap(s)))
              this.damage(target,raw,"star_dash",false,at,{kind:"proc",damageType:"card",credit:"star_dash"});
          }
          p.dash=0;
          endForestDashCards(s,s.time);
          blinkLanded=true;
        }
      }
    }
    if (p.dash > 0) {
      nx = p.dx;
      ny = p.dy;
    }
    let gardenTravel:GardenTravel|undefined;
    const from=hasGardenContext(s)&&(nx!==0||ny!==0)?{x:p.x,y:p.y}:undefined;
    const motion=gardenMove(s,nx,ny,dt);
    if(blinkLanded) {
      // No swept player movement on the teleport frame.
    } else if (sampled) {
      const speed = p.speed * this.forestMovementMultiplier() * temporary(s, "speed") * dt * (p.dash > 0 ? 4 * forestTravelRatio(s) : 1);
      if (p.dash > 0 && canTraceForestDash(s)) {
        const trace = [{x:p.x,y:p.y}];
        const solids = moveForestPlayer(s, motion.x * speed, motion.y * speed, (x,y)=>{
          const previous=trace[trace.length-1];
          if (x!==previous.x || y!==previous.y) trace.push({x,y});
        });
        const hits=forestDashContacts(s,trace,solids,activeCastleTrap(s));
        if(hits.length){
          const raw=FOREST_DASH_CARD_RULES.starPower*this.forestNumbers().power;
          for(const {target,at} of hits)
            this.damage(target,raw,"star_dash",false,at,{kind:"proc",damageType:"card",credit:"star_dash"});
        }
      } else moveForestPlayer(s, motion.x * speed, motion.y * speed);
    } else {
      terrainMove04(
        s,p,
        motion.x * p.speed * temporary(s, "speed") * dt * (p.dash > 0 ? 4 : 1),
        motion.y * p.speed * temporary(s, "speed") * dt * (p.dash > 0 ? 4 : 1),
        16,
        s.rocks,
      );
    }
    if(from)gardenTravel={from,to:{x:p.x,y:p.y},velocity:{x:(p.x-from.x)/dt,y:(p.y-from.y)/dt}};
    castlePlayerBounds(s);
    const terrainSafe=s.chapterTerrain04?{x:p.x,y:p.y}:undefined;
    director(this, dt);
    if (s.phase !== "playing" || s.chapterFence) return;
    ai(this, dt, gardenTravel);
    if(terrainSafe&&!terrainRunFits04(s,p,16))Object.assign(p,terrainSafe);
    if ((s.phase as string) !== "playing") {
      this.settleDeaths();
      return;
    }
    this.grid.rebuild(s.enemies);
    const qStick=sampled?.luna?input.forestQStick:undefined;
    if (sampled?.luna) steerLunaCharge(s,qStick?.steer
      ? {x:p.x+qStick.steer.x,y:p.y+qStick.steer.y}:input.forestQAim);
    input.skills?.forEach((pressed, i) => {
      if(pressed) this.cast(i,i===0&&qStick?.cast
        ? {x:p.x+qStick.cast.x,y:p.y+qStick.cast.y}:input.skillAims?.[i]||input.aim);
    });
    this.auto(dt,qStick?.preview?{x:p.x+qStick.preview.x,y:p.y+qStick.preview.y}:undefined);
    if (sampled && (s.journey?.growth?.universalRuntime || activeUniversalWeapons(s).length)) {
      const tempo = sampled.gustUntil > s.time ? 1.4 : 1;
      stepForestUniversalWeapons(s, dt, createForestUniversalPort(this, () => activeForestSolids(s), tempo));
    }
    this.projectiles(dt);
    if(sampled)pruneForestImpact(s);
    castlePlayerBounds(s);
    if(terrainSafe&&!terrainRunFits04(s,p,16))Object.assign(p,terrainSafe);
    // Mage mastery is a no-sweep movement whose landing already happened this frame.
    // Sample settled feet after the existing map bounds, never the pre-clamp intent.
    if(blinkLanded&&s.phase==="playing"&&finishForestTimeWalker(s,s.time))
      showForestTimeWalker(this,FOREST_IMPACT_CLOCKS.walkerRadius);
    if ((s.phase as string) !== "playing") {
      this.settleDeaths();
      return;
    }
    this.settleDeaths();
    tickMimicEscapes(this, dt);
    // The ordinary magnetic pull is preserved (rate and 22-unit acquisition).
    // Only the marked, currently active dash widens its search, for both resource kinds.
    const lootRadius = (numbers?.pickupRadius ?? p.magnet) * (sampled ? forestPickupRatio(s,p.dash>0||blinkLanded) : 1);
    for (const g of s.gems) {
      const d = distance(g, p);
      if (d < lootRadius) {
        const n = unit(p.x - g.x, p.y - g.y),
          speed = Math.min(d, 460 * dt);
        g.x += n.x * speed;
        g.y += n.y * speed;
      }
      if (distance(g, p) < 22) {
        p.xp = Math.min(LIMITS.number, p.xp + g.value * (numbers?.experienceMultiplier ?? modifier(s, "xp")));
        this.effect(p, "pickup", 18);
        this.sound("pickup");
        this.chapterFeedback?.add("pickup");
        g.value = 0;
      }
    }
    s.gems = s.gems.filter((g) => g.value > 0);
    const collectedBefore=this.chapterFeedback&&s.deck
      ? s.deck.earned.positive+s.deck.earned.negative : undefined;
    collectDrops(s, dt, sampled ? {radius:lootRadius} : undefined);
    if(collectedBefore!==undefined&&s.deck&&s.deck.earned.positive+s.deck.earned.negative>collectedBefore)
      this.chapterFeedback?.add("pickup");
    this.checkLevelCue();
    s.stats.peakEnemies = Math.max(s.stats.peakEnemies, s.enemies.length);
    s.stats.peakBullets = Math.max(s.stats.peakBullets, s.bullets.length);
  }
  private settleDeaths() {
    const s = this.s,
      p = s.player;
    const marked = !!forestCombat(s);
    const xp = marked ? growthStats(s)?.experienceMultiplier : undefined;
    const retireChildren=chapterCrossState(s)?.schedule.active?new Set<number>():undefined;
    for (const e of s.enemies) {
      if(retireChildren&&e.hp<=0){
        if(e.kind==="pudding"&&castleBorrowedGarden(s,e.id))settleGardenBoss(s,e);
        observeCavern25Defeat(s,e,retireChildren);
      }
      if (e.hp > 0 || (marked && e.forestTarget) || ((usesGardenWorld(s)||castleSeriesState(s))&&(e.gardenConsumed||e.gardenFood||e.gardenProp))) continue;
      if(usesCastleBossWorld(s)&&e.castleProp)continue;
      defeatCastleWorldBoss(this,e);
      settleGardenBoss(s,e);
      if(usesGardenWorld(s)&&(e.gardenBoss?.kind==="pudding"||e.gardenNicole||e.gardenAili))
        for(const child of s.enemies)if(child.gardenFood?.owner===e.id||child.gardenProp?.owner===e.id)child.hp=0;
      this.onEnemyDefeated?.(e.kind);
      s.stats.kills = Math.min(LIMITS.number, s.stats.kills + 1);
      const def = ENEMIES[e.kind];
      this.sound(def.boss ? "bossDefeat" : "death");
      if(def.boss&&s.chapterTerrain04)noteBossMotion04(s,e,"defeat");
      if(s.chapterTerrain04&&def.boss)emitVisualEvent04(s,{kind:"defeat",id:e.id,p:e,radius:e.r,source:e.kind});
      if (e.kind === "splitter" && !e.behavior?.child) {
        for (let i = 0; i < ENV_RULES.children; i++)
          childSpawn(this, e, "splitter", {
            x: e.x + (i * 2 - 1) * 28,
            y: e.y,
          });
      }
      // Count, pay and claim a mirror encounter only for the final member (simultaneous loss uses one stable ID).
      const unfinishedTwin=!!e.cavernTwin&&s.enemies.some(other=>other.id===e.cavernTwin!.partner&&
        (other.hp>0||other.id>e.id));
      if(unfinishedTwin)continue;
      if (!e.behavior?.rewardless)
        rollDrops(s, e, def.boss ? "boss" : e.elite ? "elite" : "normal");
      if (!forestCombat(s) && p.upgrades.harvest) this.heal(0.3);
      const value = def.xp * (e.elite ? ENEMY_RULES.elite.xp : 1);
      if (!e.behavior?.rewardless) {
        if (s.journey) {
          earn(s, !!def.boss, e.elite);
          const extra = creditCastleBellGold(s, e);
          if (extra > 0) this.effect(e, "castleGold", 24, `+${extra} 金`);
          p.xp = Math.min(
            LIMITS.number,
            p.xp + value * 0.5 * (xp ?? modifier(s, "xp")),
          );
        }
        const overflow = addExperienceGem(
          s,
          e,
          s.journey ? value * 0.5 : value,
        );
        if (overflow) p.xp += overflow * (xp ?? modifier(s, "xp"));
      }
      if (e.burn > 0 && p.upgrades.wildfire) {
        for (const other of this.grid.nearby(e, 145)) {
          if (other.hp > 0 && distance(other, e) < 145)
            this.burn(
              other,
              e.burnPower /
                (1 + soft(p.upgrades.burn || 0, 4) * GROWTH_RULES.burnStep),
              e.burnSource,
            );
        }
      }
      if (def.boss) {
        if (e.kind === "candyWitch") environment(s).rule = 0;
        s.stats.bosses++;
        p.xp += value * (xp ?? modifier(s, "xp"));
        this.heal(p.maxHp * 0.3);
        const life = rewardBossLife(s, e);
        if (life) {
          this.sound("spark");
          if (e.bossOrdinal !== undefined && queueBossReward(s, e.bossOrdinal)) {
            rewardChapterBossTrophy(s);
            const source = forestKillType(e);
            if (source === "attack" || source === "skill") creditForestCooldownBoss(s);
          }
        }
        s.event = life ? "首领已击破 · 获得星火 × 1" : "首领已击破";
        s.eventUntil = s.time + 5;
        if (
          !s.journey &&
          s.mode === "standard" &&
          (e.bossOrdinal === 4 ||
            (e.bossOrdinal === undefined && s.bossIndex >= 4)) &&
          e.kind === mapDefinition(environment(s).mapId).bosses[3]
        ) {
          s.phase = "victory";
          s.victoryClaimed = true;
        }
      }
    }
    s.enemies = s.enemies.filter((e) => e.hp > 0 && !retireChildren?.has(e.id));
    pruneForestImpactClocks(s);
  }
}

