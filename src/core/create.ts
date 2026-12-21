import type { PRIVATE_CHAPTER_VERSION } from "./chapterRules";
import { buildState } from "./buildState";
import { initialRevival } from "./revival";
import { newWave } from "./waves";
import { mapDefinition } from "../data/maps";
import { CASTLE_ARENA, CASTLE_MAP_ID, CASTLE_PILLARS } from "../data/castleMap";
import { castleSeed } from "./castleBells";
import { initializeMap } from "./environment";
import type { MapId } from "../data/maps";
import type { Run, Mode, SkillId } from "./types";
import { CHARACTERS, LIMITS } from "../data/content";
import { random } from "./math";
import { initializeForestCombat } from "./forestCombatState";
import { FOREST_SAMPLE_RULESET, validRulesetMarker, type RunRuleset } from "./rulesets";
export function createRun(
  mode: Mode,
  character = "ranger",
  seed = Date.now() >>> 0,
  primary?: SkillId,
  secondary: SkillId = "ward",
  map: MapId = "forest",
  ruleset?: RunRuleset,
  chapter?: typeof PRIVATE_CHAPTER_VERSION,
): Run {
  if (!validRulesetMarker(ruleset, map, character, chapter)) throw new Error("角色与远征规则不匹配。");
  if (map === CASTLE_MAP_ID && !castleSeed(seed)) throw new Error("城堡远征种子不合法。");
  const c = CHARACTERS.find((c) => c.id === character) || CHARACTERS[0];
  const s: Run = {
    version: 5,
    revival: initialRevival(),
    wave: newWave(1, 0),
    seed,
    rng: seed,
    mode,
    character: c.id,
    time: 0,
    phase: "playing",
    player: {
      x: 1800,
      y: 1800,
      hp: c.hp,
      maxHp: c.hp,
      shield: 0,
      speed: c.speed,
      invincible: 1,
      dash: 0,
      dashCd: 0,
      dx: 1,
      dy: 0,
      level: 1,
      xp: 0,
      attack: 1,
      crit: 0.08,
      regen: 0.15,
      magnet: 100,
      cooldown: 1,
      weapons: { [c.weapon]: 1 },
      weaponTimers: { bow: 0, blade: 0, ember: 0, orbit: 0, drone: 0 },
      skills: [primary || c.skill, secondary, "storm"],
      skillLevels: { fire: 1, ice: 1, lance: 1, ward: 1, bloom: 1, storm: 1 },
      cooldowns: [0, 0, 0],
      upgrades: { ["weapon_" + c.weapon]: 1 },
    },
    enemies: [],
    bullets: [],
    zones: [],
    gems: [],
    rocks: [],
    stats: {
      kills: 0,
      damage: 0,
      taken: 0,
      healed: 0,
      bosses: 0,
      bySource: {},
      peakEnemies: 0,
      peakBullets: 0,
    },
    spawnTimer: 1,
    nextBoss: 300,
    bossIndex: 0,
    nextId: 1,
    choices: [],
    event: "星林初醒",
    eventUntil: 9,
    nextEvent: 90,
    victoryClaimed: false,
  };
  if (chapter !== undefined) s.chapterQa=chapter;
  if (ruleset) {
    s.ruleset = ruleset;
    if (ruleset === FOREST_SAMPLE_RULESET && !initializeForestCombat(s)) throw new Error("森林样板角色初始化失败。");
  }
  if (map === CASTLE_MAP_ID) {
    Object.assign(s.player, CASTLE_ARENA.spawn);
    s.rocks = CASTLE_PILLARS.map((p) => ({ ...p }));
    s.event = "永夜城堡 · 红毯大厅";
    s.eventUntil = 4;
  } else {
    const terrain = mapDefinition(map).obstacles;
    for (let y = 320; y < LIMITS.world - 200; y += terrain.stepY)
      for (let x = 300; x < LIMITS.world - 200; x += terrain.stepX) {
        if (Math.hypot(x - 1800, y - 1800) < 390) continue;
        s.rocks.push({
          x: x + random(s) * terrain.jitter,
          y: y + random(s) * terrain.jitter,
          r:
            terrain.minRadius +
            random(s) * (terrain.maxRadius - terrain.minRadius),
        });
      }
  }
  initializeMap(s, map);
  buildState(s);
  return s;
}
