import { UPGRADES } from "./content";
import { defineCards } from "./cards/registry";
import type { Run } from "../core/types";

export const recipes = [
  {
    name: "血色黎明",
    pair: ["oath_blood", "oath_hunt"],
    effect: "攻击 ×1.35，暴击率 +15 点，击杀回复 1 生命",
  },
  {
    name: "永动星环",
    pair: ["oath_clock", "oath_wind"],
    effect: "武器攻速 ×1.35，主动冷却 ×0.75，移速 ×1.12",
  },
  {
    name: "黄金律",
    pair: ["oath_gold", "oath_study"],
    effect: "金币 ×1.5，经验 ×1.4，每持有 100 金增伤 3%（最多 60%）",
  },
];
const contracts = defineCards(
  [
    ["oath_blood", "燃血", "攻击 ×1.35，最大生命 ×0.75"],
    ["oath_hunt", "猎心", "暴击率 +15 个百分点，承伤 ×1.25"],
    ["oath_clock", "过载", "武器攻速 ×1.35，主动冷却时间 ×1.3"],
    ["oath_wind", "逆风", "主动冷却时间 ×0.75，移动速度 ×0.8"],
    ["oath_gold", "铸金", "金币 ×1.5，经验 ×0.7"],
    ["oath_study", "禁书", "经验 ×1.4，攻击 ×0.8"],
  ].map(([id, name, desc]) => ({ id, name, desc, rarity: 1, max: 1 })),
);
for (const u of contracts) {
  u.polarity = "mixed";
  u.type = "契约";
  u.shuffleReward = false;
  const r = recipes.find((r) => r.pair.includes(u.id))!;
  u.desc +=
    "。与「" +
    contracts.find((x) => x.id !== u.id && r.pair.includes(x.id))!.name +
    "」在星铺合成「" +
    r.name +
    "」，消除两项代价。";
}
export const catalogue = [...UPGRADES, ...contracts];
export const isBody = (u: (typeof UPGRADES)[number]) =>
  u.type === "属性" || u.id === "ascend";
// Keep retired definitions for saved stats, never roll them in a new expedition.
const retired = new Set([
  "march",
  "focus",
  "recovery",
  "reach",
  "ascend",
  "fortress",
  "clock",
  "vigor",
  "chest_common",
  "reroll",
  "forget",
  "shuffle",
  "bloodmoon",
  "greed",
  "glass_comet",
]);
export function retiredCard(u: (typeof catalogue)[number]) {
  return (
    retired.has(u.id) ||
    (isBody(u) &&
      !!(
        u.requires?.startsWith("weapon_") ||
        u.conditions.source ||
        u.allOf?.some((id) => id.startsWith("weapon_"))
      ))
  );
}
export function inLevelPool(s: Run, u: (typeof UPGRADES)[number]) {
  if (!s.journey) return u.id !== "tempo" && !u.id.startsWith("oath_");
  if (u.weapon || isBody(u) || retiredCard(u)) return false;
  return !s.journey.fused.some((i) => recipes[i].pair.includes(u.id));
}
