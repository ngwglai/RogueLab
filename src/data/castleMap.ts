import type { EnemyId } from "../core/types";
import type { MapDefinition } from "./maps";

/**
 * Prototype chapter ID is deliberately distinct from the original 月蚀遗迹.
 * A partial roofless palace precinct: north throne hall, side galleries, and
 * southern court. This is not advertised as a completed fourth chapter.
 */
export const CASTLE_MAP_ID = "castle" as const;
export const CASTLE_RULESET = "castle-bells-v1" as const;
export const CASTLE_ARENA = Object.freeze({
  world: 3600,
  spawn: { x: 1800, y: 2520 },
  hallCenter: { x: 1800, y: 1800 },
  hall: { x: 1010, y: 640, w: 1580, h: 1570 },
  court: { x: 860, y: 2220, w: 1880, h: 1110 },
  galleryLeft: { x: 280, y: 650, w: 720, h: 2320 },
  galleryRight: { x: 2600, y: 650, w: 720, h: 2320 },
  carpet: { x: 1560, y: 680, w: 480, h: 1530 },
  mobileBell: { x: 1800, y: 310 },
});
/** Fixed solids. Lights, windows, statues, floor motifs and surrounding skyline are not colliders. */
export const CASTLE_PILLARS = Object.freeze([
  { x: 1140, y: 840, r: 47 }, { x: 2460, y: 840, r: 47 },
  { x: 1120, y: 1170, r: 46 }, { x: 2480, y: 1170, r: 46 },
  { x: 1138, y: 1580, r: 49 }, { x: 2462, y: 1580, r: 49 },
  { x: 1138, y: 2105, r: 49 }, { x: 2462, y: 2105, r: 49 },
  { x: 1050, y: 2400, r: 43 }, { x: 2550, y: 2400, r: 43 },
  { x: 1020, y: 2860, r: 44 }, { x: 2580, y: 2860, r: 44 },
  { x: 515, y: 755, r: 41 }, { x: 3085, y: 755, r: 41 },
  { x: 510, y: 2060, r: 41 }, { x: 3090, y: 2060, r: 41 },
  { x: 510, y: 2730, r: 41 }, { x: 3090, y: 2730, r: 41 },
]).map((p) => Object.freeze(p));
Object.freeze(CASTLE_PILLARS);

/** Recruitment points for the bell; selected in seeded order, then checked against live actors. */
export const CASTLE_GRAVE_PORTALS = Object.freeze([
  { x: 830, y: 1035 }, { x: 2760, y: 1040 }, { x: 810, y: 1455 },
  { x: 2790, y: 1440 }, { x: 830, y: 1835 }, { x: 2780, y: 1845 },
  { x: 815, y: 2200 }, { x: 2770, y: 2190 }, { x: 1200, y: 2640 },
  { x: 2410, y: 2670 }, { x: 1330, y: 2870 }, { x: 2260, y: 2890 },
  { x: 1000, y: 3160 }, { x: 2590, y: 3170 }, { x: 1720, y: 3050 },
  { x: 1880, y: 1090 },
]);

const wave = (kind: EnemyId, weight: number, after = 0) => ({ kind, weight, after });
export const CASTLE_BOSS_IDS = ["eina", "shion", "mia", "selena"] as const;
export const CASTLE_MAP: MapDefinition = {
  id: CASTLE_MAP_ID,
  name: "永夜城堡",
  description: "绯月低悬，红毯穿过空旷的黑金王厅。",
  mechanic: "留意巨钟预告。钟声落下后，六种短暂场景事件之一生效。",
  ground: "map.castle.ground",
  preview: "map.castle.preview",
  decor: ["map.castle.window", "map.castle.sconce", "map.castle.bell"],
  rock: "map.castle.pillar",
  // createRun uses fixed CASTLE_PILLARS, never this legacy scatter fallback.
  obstacles: { stepX: 9999, stepY: 9999, jitter: 0, minRadius: 1, maxRadius: 1 },
  difficulty: 1,
  spawns: [wave("crawler", 1.1), wave("runner", 1), wave("ghost", 0.8),
    wave("archer", 0.7, 65), wave("mirror", 0.8, 145),
    wave("hexer", 0.75, 210), wave("protector", 0.65, 400)],
  elite: ["ghost", "mirror", "protector"],
  // An unfinished boss schedule is intentionally not impersonated by 月蚀圣女.
  bosses: [],
};
