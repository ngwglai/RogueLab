import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID, forestCharacter, type ForestCharacterId } from "../data/characters";
import { validLunaState, type ForestLunaState } from "./forestLunaState";
import { validMeiluState, type ForestMeiluState } from "./forestMeiluState";
import { validFeiyeState, type ForestFeiyeState } from "./forestFeiyeState";
import { isExperimentalForestCharacter } from "./rulesets";
import { CASTLE_RULESET } from "../data/castleMap";
import { validForestSoloArrow, type ForestSoloArrow } from "./forestAnnihilationCard";
import { sameDuetArrowFormation, validForestDuetArrow, type ForestDuetArrow, type ForestDuetFireball, validForestDuetFireball } from "./forestDuetProof";
import { validMirrorProjectile } from "./forestMirrorCard";
import { finiteOwnedShield } from "./forestShieldCards";
import type { Bullet, Effect, Enemy, Run } from "./types";
import type { BuffKind } from "./environmentTypes";

import { FOREST_SAMPLE_RULESET } from "./rulesets";
export const FOREST_RULESET = FOREST_SAMPLE_RULESET;
export const FOREST_ARROW_GROUP_CAP = 8;
export const FOREST_VOLLEY_WINDUP = 0.16;
export const FOREST_ADVANCEMENT = {
  warriorReach: 1.15,
  warriorArc: Math.PI / 6,
  warriorDamage: 1.15,
  heavyReach: 1.4,
  heavyArc: Math.PI / 3,
} as const;
export type ForestDamageType = "attack" | "skill" | "card";
export interface ForestCombatState {
  schema: 1;
  character: ForestCharacterId;
  advanced: boolean;
  gustUntil: number;
  guardUntil: number;
  guardRemaining: number;
  volleyAt: number;
  volleyUntil?: number;
  volleyRank: number;
  heavyRank: number;
  stormUntil: number;
  stormNext: number;
  stormRank: number;
  arrowGroups: { id: number; hits: number[] }[];
  luna?: ForestLunaState;
  meilu?: ForestMeiluState;
  feiye?: ForestFeiyeState;
}
type MarkedRun = Run & { ruleset?: string; forestedCombat?: ForestCombatState };
// Consumed during real death settlement; persisted actors are all still alive.
const deathSource = new WeakMap<Enemy, ForestDamageType>();
export const forestKillType = (e: Enemy) => deathSource.get(e);
export function markForestKill(e: Enemy, kind: ForestDamageType) {
  deathSource.set(e, kind);
}
export interface ForestProjectile {
  kind: ForestDamageType;
  left: number;
  group?: number;
  attackId: number;
  credit: string;
  mirror?: {ordinal:number;originalDamage:number};
  soloTarget?: number;
  solo?: ForestSoloArrow;
  duet?: ForestDuetArrow;
  duetFireball?: ForestDuetFireball;
}
export type ForestBullet = Bullet & { forestProjectile?: ForestProjectile };
export type ForestShape = {
  shape: "fan" | "circle" | "beam";
  width?: number;
  radius: number;
  angle?: number;
  halfAngle?: number;
};
export type ForestEffect = Effect & { forestShape?: ForestShape };
export const forestProjectile = (b: Bullet) =>
  (b as ForestBullet).forestProjectile;
export const forestShape = (e: Effect) => (e as ForestEffect).forestShape;
export function forestCombat(s: Run) {
  const m = s as MarkedRun;
  return m.ruleset === FOREST_RULESET ? m.forestedCombat : undefined;
}
export function initializeForestCombat(s: Run) {
  const m = s as MarkedRun,
    def = forestCharacter(s.character);
  if (
    m.ruleset !== FOREST_RULESET ||
    !def ||
    m.forestedCombat ||
    s.player.level !== 1 ||
    s.time !== 0 ||
    s.deck ||
    s.fate
  )
    return false;
  m.forestedCombat = {
    schema: 1,
    character: def.id,
    advanced: false,
    gustUntil: 0,
    guardUntil: 0,
    guardRemaining: 0,
    volleyAt: 0,
    volleyUntil: 0,
    volleyRank: 1,
    heavyRank: 0,
    stormUntil: 0,
    stormNext: 0,
    stormRank: 1,
    arrowGroups: [],
    ...(def.id === FOREST_LUNA_ID ? { luna: { ampUntil: 0, ampRank: 1 } } : {}),
    ...(def.id === FOREST_MEILU_ID ? { meilu: { qUntil: 0, qRank: 1, rUntil: 0 } } : {}),
    ...(def.id === FOREST_FEIYE_ID ? { feiye: {frenzyUntil:0,frenzyRank:1,extra:0,pits:[],fear:[],lastPit:[]} } : {}),
  };
  Object.assign(s.player, {
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed,
    regen: def.regen,
    invincible: 1,
    cooldown: 1,
    attack: 1,
    magnet: 100,
    crit: 0.08,
    skills: ["lance", "ward", "storm"],
  });
  return true;
}
export const isTemporaryDebuff = (kind: BuffKind) =>
  kind === "slow" ||
  kind === "weak" ||
  kind === "curseHaste" ||
  kind === "curseCooldown";
export function ignoresForestDebuffs(s: Run) {
  const f = forestCombat(s);
  return (
    !!f &&
    (f.character === "ranger"
      ? f.gustUntil > s.time
      : f.character === "warrior" && f.guardUntil > s.time && f.guardRemaining > 0 && s.player.shield > 0)
  );
}
export function syncForestGuard(s: Run) {
  const f = forestCombat(s);
  if (!f || f.character !== "warrior" || f.guardRemaining <= 0) return;
  f.guardRemaining = Math.max(0, Math.min(f.guardRemaining, s.player.shield-finiteOwnedShield(s)));
  if (s.time >= f.guardUntil) {
    s.player.shield = Math.max(0, s.player.shield - f.guardRemaining);
    f.guardRemaining = 0;
    f.guardUntil = 0;
  }
}
const finite = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
const integer = (x: unknown, min: number, max: number) =>
  finite(x, min, max) && Number.isSafeInteger(x);
const credits = new Set([
  "lief:auto",
  "lief:q",
  "eirin:auto",
  "eirin:q",
  "eirin:r",
  "feiye:auto",
  "double_music",
  "duet",
  "forest_split",
  "reflection",
]);
export function validForestCombatState(s: Run) {
  const { ruleset, forestedCombat: f } = s as MarkedRun;
  if (!Array.isArray(s.bullets)) return false;
  if (ruleset === undefined || ruleset === CASTLE_RULESET)
    return (
      f === undefined &&
      s.character !== "warrior" && !isExperimentalForestCharacter(s.character) &&
      s.bullets.every((b) => forestProjectile(b) === undefined && b.source!=="reflection")
    );
  if (
    ruleset !== FOREST_RULESET ||
    s.version !== 5 ||
    !forestCharacter(s.character) ||
    !f ||
    f.schema !== 1 ||
    f.character !== s.character ||
    typeof f.advanced !== "boolean" ||
    !Array.isArray(s.player.skills) ||
    s.player.skills.length !== 3 ||
    !s.player.skills.every((v, i) => v === ["lance", "ward", "storm"][i]) ||
    !integer(f.volleyRank, 1, 3) ||
    !integer(f.stormRank, 1, 3) ||
    !integer(f.heavyRank, 0, 5) ||
    !finite(f.gustUntil, 0, s.time + 5.001) ||
    !finite(f.guardUntil, 0, s.time + 4.001) ||
    !finite(f.guardRemaining, 0, Math.min(280, s.player.shield) + 0.001) ||
    !finite(f.volleyAt, 0, s.time + FOREST_VOLLEY_WINDUP + 0.001) ||
    (f.volleyUntil !== undefined &&
      (!finite(f.volleyUntil, 0, s.time + 1.201) ||
        f.volleyAt > f.volleyUntil)) ||
    !finite(f.stormUntil, 0, s.time + 4.001) ||
    !finite(f.stormNext, 0, s.time + 5.5) ||
    !Array.isArray(f.arrowGroups) ||
    f.arrowGroups.length > FOREST_ARROW_GROUP_CAP
  )
    return false;
  if (
    f.character === "ranger"
      ? !!(
          f.guardRemaining ||
          f.guardUntil ||
          f.heavyRank ||
          f.stormUntil ||
          f.stormNext
        )
      : !!(f.gustUntil || f.volleyUntil || f.volleyAt || f.arrowGroups.length)
  )
    return false;
  if (f.character === FOREST_LUNA_ID) {
    if (!validLunaState(f.luna, s.time) || f.guardUntil || f.guardRemaining ||
        f.stormUntil || f.stormNext || f.heavyRank) return false;
  } else if (f.luna !== undefined) return false;
  if(f.character===FOREST_MEILU_ID){
    if(!validMeiluState(f.meilu,s.time)||f.guardUntil||f.guardRemaining||f.heavyRank||f.stormUntil||f.stormNext)return false;
  } else if(f.meilu!==undefined) return false;
  if(f.character===FOREST_FEIYE_ID){
    if(!validFeiyeState(f.feiye,s.time,s.nextId)||f.guardUntil||f.guardRemaining||f.heavyRank||f.stormUntil||f.stormNext)return false;
  } else if(f.feiye!==undefined)return false;
  const groups = new Set<number>();
  for (const g of f.arrowGroups) {
    if (
      !g ||
      !integer(g.id, 1, s.nextId - 1) ||
      groups.has(g.id) ||
      !Array.isArray(g.hits) ||
      g.hits.length > 7 ||
      new Set(g.hits).size !== g.hits.length ||
      !g.hits.every((id) => integer(id, 1, s.nextId - 1))
    )
      return false;
    groups.add(g.id);
  }
  const reflected=new Set<number>();
  let duets:Map<number,{proof:ForestDuetArrow;slots:Set<number>}>|undefined;
  const fireballDuets=new Set<number>();
  let soloGroups:Map<number,{claim:ForestSoloArrow["claim"];origin:ForestSoloArrow["origin"];range:number;count:number}>|undefined;
  return s.bullets.every((b) => {
    const x = forestProjectile(b);
    if(!validMirrorProjectile(s,b,x)||!validForestSoloArrow(s,b,x)||!validForestDuetArrow(s,b,x))return false;
    if(!validForestDuetFireball(s,b,x))return false;
    if(x?.duetFireball){
      if(fireballDuets.has(x.attackId))return false;
      fireballDuets.add(x.attackId);
    }
    if(x?.duet){
      duets??=new Map();
      const first=duets.get(x.attackId);
      if(first){
        if(first.slots.has(x.duet.slot)||!sameDuetArrowFormation(first.proof,x.duet))return false;
        first.slots.add(x.duet.slot);
      }else duets.set(x.attackId,{proof:x.duet,slots:new Set([x.duet.slot])});
    }
    if(x?.mirror){
      if(reflected.has(x.mirror.ordinal))return false;
      reflected.add(x.mirror.ordinal);
    }
    if(x?.solo){
      const q=x.solo;
      soloGroups??=new Map();
      const first=soloGroups.get(x.attackId);
      if(first){
        const a=first.claim.body,b=q.claim.body;
        if(++first.count>11||first.claim.at!==q.claim.at||a.id!==b.id||a.kind!==b.kind||a.x!==b.x||a.y!==b.y||a.r!==b.r||
          first.origin.x!==q.origin.x||first.origin.y!==q.origin.y||first.range!==q.range)return false;
      }else soloGroups.set(x.attackId,{claim:q.claim,origin:q.origin,range:q.range,count:1});
    }
    return (
      x === undefined ||
      (!!x &&
        !b.enemy &&
        (x.kind === "attack" || x.kind === "skill" || x.kind === "card") &&
        finite(x.left, 0, 6500) &&
        integer(x.attackId, 1, s.nextId - 1) &&
        credits.has(x.credit) &&
        (x.credit!=="feiye:auto"||(f.character===FOREST_FEIYE_ID&&x.kind==="attack")) &&
        (x.group === undefined ||
          (x.kind === "skill" && x.credit === "lief:q" && groups.has(x.group))))
    );
  });
}
