import type { Profile, Run } from "./types";
import { MAPS, type MapId, type ReleasedMapId } from "../data/maps";
import { CASTLE_MAP_ID } from "../data/castleMap";

export const route = Object.keys(MAPS) as ReleasedMapId[];
// Lanes can grow independently. Learning and rendering use the same paths.
export const paths = {
  远征: {
    trunk: ["capital", "bounty"],
    left: ["interest", "trophy", "discount", "fortune"],
    right: ["study", "draw", "magnet", "rewrite"],
  },
  武装: {
    trunk: ["power", "rapid"],
    left: ["smith", "arsenal", "salvage", "omen"],
    right: ["crit", "speed", "haste", "precision"],
  },
  守护: {
    trunk: ["renew", "body"],
    left: ["shield", "aegis", "breath", "rescue"],
    right: ["arsenalSlots"],
  },
} as const satisfies Record<
  string,
  {
    trunk: readonly Talent[];
    left: readonly Talent[];
    right: readonly Talent[];
  }
>;
export const branches = Object.values(paths).map(({ trunk, left, right }) => [
  ...trunk,
  ...left,
  ...right,
]);
export const talents = {
  capital: ["初始资本", 5, "开局金币 +35"],
  bounty: ["狩猎赏金", 5, "击杀收入 +4%"],
  interest: ["星银利息", 1, "换波时获得余额的 5%，最多 40 金"],
  trophy: ["悬赏", 1, "击败首领额外获得 50 金"],
  body: ["强健", 5, "初始生命上限 +6"],
  discount: ["苦练", 5, "锻体费用 −3%"],
  fortune: ["百炼", 1, "每组锻体至少一张双层以上"],
  breath: ["调息", 1, "每锻体 5 次，恢复 10% 最大生命"],
  study: ["博学", 5, "经验 +4%"],
  draw: ["深思", 3, "主动技能来源伤害 +5%"],
  rewrite: ["命运改写", 1, "正面、负面选卡和锻体每个位置各可重抽一次"],
  magnet: ["引力", 1, "星晶吸取半径 +60"],
  rapid: ["疾奏", 5, "全武器攻击频率 +4%"],
  precision: ["锐意", 5, "直接暴击倍率 +0.08"],
  power: ["强攻", 5, "基础攻击系数 +0.03"],
  smith: ["匠心", 5, "武器购买与强化费用 −3%"],
  arsenal: ["开锋", 1, "初始武器升至二阶"],
  salvage: ["回炉", 1, "每件武器升至三阶时返还 45 金"],
  speed: ["轻盈", 5, "基础移速 +5"],
  crit: ["星瞳", 5, "基础暴击率 +1 个百分点"],
  omen: ["星兆", 1, "开局额外获得一次效果抽选"],
  haste: ["流光", 1, "技能急速 +6%"],
  arsenalSlots: ["随身武库", 1, "初始通用武器容量 +1，下一局生效"],
  renew: ["复苏", 5, "每秒回复 +0.08"],
  shield: ["月幕", 3, "换波时补充 4 点护盾，最多补到 40"],
  rescue: ["余烬", 1, "开局多一枚星火，复活仍计死亡"],
  aegis: ["晨盾", 1, "开局获得 24 点护盾"],
} as const;
export type Talent = keyof typeof talents;
// Existing live legacy runs retain their frozen rank snapshot; retired nodes are not trainable.
const retiredTalents={affinity:5,ritual:3,sacrifice:1,oracle:1} as const;
type LegacyTalent=keyof typeof retiredTalents;
export type Ranks = Partial<Record<Talent|LegacyTalent, number>>;
export type Progress = {
  treeVersion?: 1 | 2 | 3;
  dust: number;
  spent: number;
  ranks: Ranks;
  stars: Partial<Record<MapId, number>>;
  claimed: string[];
};
export const blank = (): Progress => ({
  treeVersion: 3,
  dust: 0,
  spent: 0,
  ranks: {},
  stars: {},
  claimed: [],
});
export const level = (r: Ranks, k: Talent|LegacyTalent) => r[k] || 0;
export const cost = (k: Talent, r: Ranks) =>
  talents[k][1] === 1 ? 180 : 30 + 15 * level(r, k);
export function prerequisite(k: Talent) {
  for (const { trunk, left, right } of Object.values(paths)) {
    for (const lane of [left, right]) {
      const route = [...trunk, ...lane];
      const i = route.findIndex((x) => x === k);
      if (i > 0) return route[i - 1];
    }
  }
}
// Refund incompatible paths without touching a run's frozen ranks.
export function migrateTree(p: Progress) {
  if (p.treeVersion !== 3) {
    refund(p);
    p.treeVersion = 3;
  }
}
export function train(p: Progress, k: Talent) {
  if (!Object.hasOwn(talents, k)) return false;
  const prev = prerequisite(k),
    n = level(p.ranks, k),
    fee = cost(k, p.ranks);
  if (n >= talents[k][1] || fee > p.dust || (prev && !level(p.ranks, prev)))
    return false;
  p.ranks[k] = n + 1;
  p.dust -= fee;
  p.spent += fee;
  return true;
}
export function refund(p: Progress) {
  p.dust = Math.min(1e12, p.dust + p.spent);
  p.spent = 0;
  p.ranks = {};
}
const natural = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1e12;
export const validRanks = (r: Ranks) =>
  !!r &&
  typeof r === "object" &&
  !Array.isArray(r) &&
  Object.entries(r).every(
    ([k, v]) =>
      natural(v) && ((Object.hasOwn(talents,k)&&v<=talents[k as Talent][1]) || (Object.hasOwn(retiredTalents,k)&&v<=retiredTalents[k as LegacyTalent])),
  );
export function validProgress(p: Progress) {
  return (
    !!p &&
    natural(p.dust) &&
    natural(p.spent) &&
    (p.treeVersion === undefined || p.treeVersion === 1 || p.treeVersion === 2 || p.treeVersion === 3) &&
    validRanks(p.ranks) &&
    (p.treeVersion !== 3 || Object.keys(p.ranks).every(key=>Object.hasOwn(talents,key))) &&
    !!p.stars &&
    typeof p.stars === "object" &&
    !Array.isArray(p.stars) &&
    Object.entries(p.stars).every(
      ([k, v]) => Object.hasOwn(MAPS, k) && natural(v) && v <= 3,
    ) &&
    Array.isArray(p.claimed) &&
    p.claimed.every((id) => typeof id === "string" && id.length < 100)
  );
}
export function available(p: Profile, map: MapId, mode: Run["mode"]) {
  const stars = p.progress?.stars || {};
  if (map === CASTLE_MAP_ID) return mode === "standard"
    ? !!stars.garden : stars.castle === 3;
  const i = route.indexOf(map);
  return mode === "endless"
    ? stars[map] === 3
    : i === 0 || !!stars[route[i - 1]];
}
export function rating(s: Run) {
  return s.mode === "standard" && s.phase === "victory"
    ? 1 + Number(s.stats.bosses >= 4) + Number(!s.revival?.deaths)
    : 0;
}
export function payout(s: Run, p: Progress) {
  const map = s.environment!.mapId,
    tier = map === CASTLE_MAP_ID ? 3 : route.indexOf(map),
    rank = rating(s);
  const bonus = 90 * Math.max(0, rank - (p.stars[map] || 0));
  const a = s.journey!;
  const score =
    Math.max(0, s.stats.kills - a.paidKills) / 16 +
    Math.max(0, s.stats.bosses - a.paidBosses) * 12;
  return Math.floor(score * (1 + tier * 0.35)) + bonus + (rank ? 45 : 0);
}
export function settle(s: Run, p: Progress, id: string) {
  if (
    !s.journey ||
    p.claimed.includes(id) ||
    !["dead", "victory"].includes(s.phase)
  )
    return 0;
  const map = s.environment!.mapId,
    reward = payout(s, p);
  p.dust = Math.min(1e12, p.dust + reward);
  p.stars[map] = Math.max(p.stars[map] || 0, rating(s));
  p.claimed.push(id);
  return reward;
}
export function stage(s: Run) {
  const map = s.environment?.mapId;
  return !s.journey || !map ? 0 : map === CASTLE_MAP_ID ? 3 : route.indexOf(map);
}
