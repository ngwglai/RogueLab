export type Vec = { x: number; y: number };
export type Mode = "standard" | "endless";
export type WeaponId = "bow" | "blade" | "ember" | "orbit" | "drone";
export type SkillId = "fire" | "ice" | "lance" | "ward" | "bloom" | "storm";
export type EnemyId =
  | "crawler"
  | "runner"
  | "archer"
  | "seer"
  | "shaman"
  | "guard"
  | "bomber"
  | "wolfKing"
  | "flora"
  | "warden"
  | "witch"
  | "titan"
  | "alice"
  | "mimi"
  | "pudding"
  | "nicole"
  | "aili"
  | "eina"
  | "shion"
  | "mia"
  | "selena"
  | "narlie"
  | "noya"
  | "fairy"
  | "protector"
  | "ghost"
  | "splitter"
  | "mirror"
  | "mimic"
  | "summoner"
  | "hexer"
  | "butterfly"
  | "crab"
  | "crystalQueen"
  | "candyWitch"
  | "eclipseSaint"
  | "mirrorMaiden";
export type Phase =
  "playing" | "upgrade" | "dead" | "victory" | "dying" | "revive" | "reviving";
export interface Player extends Vec {
  hp: number;
  maxHp: number;
  shield: number;
  speed: number;
  invincible: number;
  dash: number;
  dashCd: number;
  dx: number;
  dy: number;
  level: number;
  xp: number;
  attack: number;
  crit: number;
  regen: number;
  magnet: number;
  cooldown: number;
  weapons: Partial<Record<WeaponId, number>>;
  weaponTimers: Record<WeaponId, number>;
  skills: [SkillId, SkillId, SkillId];
  skillLevels: Record<SkillId, number>;
  cooldowns: number[];
  upgrades: Record<string, number>;
}
export interface Enemy extends Vec {
  gardenNicole?: import("./gardenClockwork").Nicole;
  gardenAili?: import("./gardenPuppeteer").Aili;
  gardenProp?:{owner:number;local:number;type:"box"|"puppet"|"workshop"};
  castleLate?: import("./castleMia").MiaState | import("./castleSelena").Selena;
  castleBoss?: import("./castleBosses").CastleBoss;
  castleProp?:{owner:number;local:number};
  gardenBoss?: import("./gardenEncounters").GardenBoss;
  gardenFood?:{owner:number;local:number};
  gardenConsumed?: true;
  cavernQueen?: import("./cavernQueen").QueenState;
  cavernTwin?: import("./cavernTwins").TwinState;
  cavernBoss?: import("./cavernBoss").State;
  /** Present only for an actually admitted 午夜钟声 revenant, never a wave count. */
  castleBellOrdinal?: number;
  forestBoss?: import("./forestBoss").ForestBossState;
  forestTarget?: import("./forestBoss").ForestTargetState;
  bossOrdinal?: number;
  bossFootwork117?: {cool:number;turn:number;last?:number};
  bossGuard117?: {at:number;spent:number;surge?:number;cueAt?:number};
  dashPattern?: {
    wait: number;
    time: number;
    left: number;
    dx: number;
    dy: number;
  };
  behavior?: {
    facing: number;
    shield: number;
    shieldTime: number;
    shieldOwner: number;
    summonOwner: number;
    child: boolean;
    rewardless: boolean;
    warning: number;
    target: Vec | null;
    reflecting: number;
    awakened: boolean;
    /** Simulation seconds remaining; absent until the garden escape starts. */
    escapeRemaining?: number;
    copied: string[];
    copyShots?: number;
    healUntil: number;
  };
  id: number;
  kind: EnemyId;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  damage: number;
  elite: boolean;
  timer: number;
  phase: number;
  slow: number;
  freeze: number;
  burn: number;
  burnPower: number;
  burnSource: string;
  hit: number;
  charge: Vec | null;
}
export interface Bullet extends Vec {
  forestTimeOwner?: import("./forestImpactClocks").TimedEnemyShot;
  forestFlight?: import("./forestGeometry").ForestFlightState;
  motion?: {
    wait: number;
    turn: number;
    track: number;
    bounces: number;
    bounceIn?: number;
    owner: number;
  };
  id: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  enemy: boolean;
  pierce: number;
  hits: number[];
  kind: string;
  source: string;
  homing: boolean;
  split: boolean;
  reflected?: boolean;
  status?: "slow" | "curseHaste" | "curseCooldown";
}
export interface Zone extends Vec {
  forestOwner?: number;
  cavern25Owner?: number;
  garden25Owner?: number;
  shape?: {
    kind: "bar" | "fan";
    angle: number;
    length: number;
    halfAngle: number;
    omega: number;
    vx: number;
    vy: number;
    owner: number;
  };
  anchor?: number;
  id: number;
  r: number;
  delay: number;
  life: number;
  tick: number;
  damage: number;
  enemy: boolean;
  kind: string;
  source: string;
}
export interface Gem extends Vec {
  value: number;
}
export interface Effect extends Vec {
  kind: string;
  life: number;
  maxLife: number;
  r: number;
  text?: string;
}
export interface Rock extends Vec {
  terrainStructure04?: true;
  cavernObstacle?: {id:number;owner:number;kind:"rock"|"wall"|"violet"|"white"|"orbit";until:number;hp:number;orbit?:{angle:number;radius:number;direction?:-1|1}};
  crystalId?: number;
  r: number;
}
export interface Stats {
  kills: number;
  damage: number;
  taken: number;
  healed: number;
  bosses: number;
  bySource: Record<string, number>;
  peakEnemies: number;
  peakBullets: number;
}
export interface Run {
  chapterQa?:1;
  chapterCardPool?: import("./chapterCardEdition").ChapterCardPool;
  chapterImpactTrial?: 1;
  chapterEdition?: "chapters-complete-v1";
  chapterFence?: import("./chapterRules").ChapterFence;
  cavern25?: import("./cavern25Context").Cavern25State;
  chapterRoleEndlessTrial?: import("./chapterRules").RoleEndlessTrial;
  chapterRoundMode?: import("./chapterRules").ChapterRoundMode;
  cavernMulti?: import("./cavern25Context").CavernMultiState;
  castleMulti?:import("./cavern25Context").CastleMultiState;
  gardenMulti?: import("./cavern25Context").GardenMultiState;
  garden25?: import("./cavern25Context").Cavern25State;
  castle25?: import("./cavern25Context").Castle25State;
  castleBossQa?:1;
  castleTrap?:import("./castleBossWorld").CastleTrap;
  gardenQa?:1;
  gardenPlayer?: import("./gardenWorld").GardenPlayer;
  cavernQa?: 1;
  ruleset?: import("./rulesets").RunRuleset;
  forestedCombat?: import("./forestCombatState").ForestCombatState;
  journey?: import("./market").Journey;
  build?: import("./buildState").BuildState;
  fate?: import("./fate").Fate;
  deck?: import("./deckState").DeckState;
  rewardDrops?: import("./drops").RewardDrop[];
  version: 1 | 2 | 3 | 4 | 5;
  revival?: import("./revival").RevivalState;
  recordId?: string;
  recorded?: Mode[];
  wave?: import("./waves").WaveState;
  environment?: import("./environmentTypes").EnvironmentState;
  seed: number;
  rng: number;
  mode: Mode;
  character: string;
  time: number;
  phase: Phase;
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  zones: Zone[];
  gems: Gem[];
  rocks: Rock[];
  layout06?: true;
  chapterTerrain04?: "chapter-terrain-04-v1";
  stats: Stats;
  spawnTimer: number;
  nextBoss: number;
  bossIndex: number;
  nextId: number;
  choices: string[];
  event: string;
  eventUntil: number;
  nextEvent: number;
  victoryClaimed: boolean;
}
export interface Input {
  x: number;
  y: number;
  aim: Vec;
  dash?: boolean;
  dashAim?: Vec;
  skills?: boolean[];
  skillAims?: (Vec | undefined)[];
  /** Already-confirmed Luna Q: separate steer command, not another cast. */
  forestQAim?: Vec;
  /** Relative touch vectors; the post-movement origin must not rotate a held finger's aim. */
  forestQStick?: {cast?: Vec; steer?: Vec; preview?: Vec};
}
export interface Settings {
  desktopCast?: "instant" | "indicator";
  music: number;
  musicEnabled?: boolean;
  touchControls?: "auto" | "on" | "off";
  sfx: number;
  quality: "high" | "low";
  shake: boolean;
  showStats: boolean;
}
export interface RecordEntry {
  map?: import("../data/maps").MapId;
  stars?: number;
  dust?: number;
  id?: string;
  mode: Mode;
  time: number;
  kills: number;
  level: number;
  victory: boolean;
  date: string;
  character: string;
}
export interface Profile {
  progress?: import("./campaign").Progress;
  version: 1;
  records: RecordEntry[];
  unlocks: string[];
  best: number;
}
