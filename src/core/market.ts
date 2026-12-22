import { forestCharacter } from "../data/characters";
import { isPrivateChapterRun } from "./chapterRules";
import { openForestOpeningTalent } from "./forestProgression";
import { forestGrowth,forestMarked,initForestGrowth } from "./forestGrowthState";
import { applyGrowthHeal,syncForestGrowth } from "./forestGrowth";
import { FOREST_CARDS } from "../data/cards/starlight";
import { addForestGold,buyForestWeapon,forestForgePrice,forestWeaponPrice,forgeForest,rerollForestBody,rollForestBody,type ForestMarketWeapon } from "./forestRewards";
export { equippedWeaponRank } from "./forestRewards";
export type MarketWeapon=ForestMarketWeapon;
import { WEAPONS, UPGRADES } from "../data/content";
import { GROWTH_RULES } from "../data/growth";
import { recipes, isBody } from "../data/contracts";
import { random } from "./math";
import { ensureDeck } from "./deckState";
import { recalculate, fate, report } from "./fate";
import { level, validRanks, available, type Ranks } from "./campaign";
import type { Profile, Run, WeaponId } from "./types";
import { eligible } from "./cardPool";

type Offer = { id: string; layers: number };
export interface Journey {
  growth?: import("./forestGrowthState").ForestGrowthState;
  gold: number;
  remainder: number;
  ranks: Ranks;
  rolls: number;
  fused: number[];
  offers: Offer[];
  rerolled: number[];
  changed: number[];
  bossMask: number;
  paidKills: number;
  paidBosses: number;
}
export function validJourney(j: Journey) {
  const slots = (a: number[]) =>
    Array.isArray(a) &&
    new Set(a).size === a.length &&
    a.every((i) => [0, 1, 2].includes(i));
  return (
    !!j &&
    Number.isInteger(j.bossMask) &&
    j.bossMask >= 0 &&
    j.bossMask < 16 &&
    validRanks(j.ranks) &&
    [j.gold, j.rolls, j.paidKills, j.paidBosses].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
    typeof j.remainder === "number" &&
    j.remainder >= 0 &&
    j.remainder < 1 &&
    slots(j.fused) &&
    slots(j.rerolled) &&
    slots(j.changed) &&
    Array.isArray(j.offers) &&
    (j.growth ? j.offers.length > 0 && j.offers.length <= 3 : j.offers.length === 3) &&
    j.offers.every(
      (x) =>
        !!x &&
        [1, 2, 3].includes(x.layers) &&
        (j.growth ? FOREST_CARDS.get(x.id)?.category === "forge" : UPGRADES.some((u) => u.id === x.id && isBody(u))),
    ) &&
    new Set(j.offers.map((x) => x.id)).size === 3
  );
}
export const duration = (boss: boolean) => (boss ? 55 : 36);
export function begin(s: Run, p: Profile) {
  if (s.journey || s.time || !available(p, s.environment!.mapId, s.mode))
    throw Error("当前关卡尚未解锁");
  const ranks = { ...p.progress?.ranks };
  s.journey = {
    ranks,
    gold: 150 + 35 * level(ranks, "capital"),
    remainder: 0,
    rolls: 0,
    fused: [],
    offers: [],
    rerolled: [],
    changed: [],
    bossMask: 0,
    paidKills: 0,
    paidBosses: 0,
  };
  const d = ensureDeck(s),
    base = fate(s).base;
  if (forestMarked(s)) {
    initForestGrowth(s);
    d.refreshes=0;
    const openingTalent=!!ranks.omen&&isPrivateChapterRun(s);
    if(ranks.omen&&!openingTalent)d.pending.positive++;
    if(ranks.rescue)s.revival!.earned=s.revival!.remaining=1;
    if(ranks.aegis)s.player.shield=24;
    const exclusive=forestCharacter(s.character)?.weapon;
    if(ranks.arsenal&&exclusive)d.baseWeapons[exclusive]=2;
    if(s.mode==="standard")s.wave!.duration=duration(false);
    syncForestGrowth(s);s.player.hp=s.player.maxHp;rollForestBody(s);
    if(openingTalent)openForestOpeningTalent(s);
    return s;
  }
  base.maxHp += 6 * level(ranks, "body");
  base.attack += 0.03 * level(ranks, "power");
  base.speed += 5 * level(ranks, "speed");
  base.crit += 0.01 * level(ranks, "crit");
  base.regen += 0.08 * level(ranks, "renew");
  if (ranks.magnet) base.magnet += 60;
  if (ranks.haste) base.cooldown -= 0.06;
  if (ranks.aegis) s.player.shield = 24;

  d.refreshes = 0;
  d.pending.positive += level(ranks, "omen");
  if (ranks.rescue) s.revival!.earned = s.revival!.remaining = 1;
  if (ranks.arsenal)
    d.baseWeapons[Object.keys(d.baseWeapons)[0] as WeaponId] = 2;
  if (s.mode === "standard") s.wave!.duration = duration(false);
  recalculate(s);
  s.player.hp = s.player.maxHp;
  rollBody(s);
  return s;
}
function addGold(s: Run, n: number) {
  const a = s.journey!;
  a.gold = Math.min(1e12, a.gold + n);
}
export function earn(s: Run, boss: boolean, elite: boolean) {
  const j = s.journey!;
  if(forestGrowth(s)){
    const exact=(boss?125:elite?16:4)*(100+4*level(j.ranks,"bounty"))+Math.round(j.remainder*100);
    addForestGold(s,Math.floor(exact/100));j.remainder=(exact%100)/100;
    // The chapter campaign pays this separately, only when the real boss reward is claimed.
    if(boss&&j.ranks.trophy&&!isPrivateChapterRun(s))addForestGold(s,50);
    if(!boss&&elite&&s.player.upgrades.loot_bonus)addForestGold(s,20);
    return;
  }
  const exact =
    (boss ? 125 : elite ? 16 : 4) *
      (1 + 0.04 * level(j.ranks, "bounty")) *
      (s.player.upgrades.oath_gold || j.fused.includes(2) ? 1.5 : 1) +
    j.remainder;
  addGold(s, Math.floor(exact));
  j.remainder = exact % 1;
  if (boss && j.ranks.trophy) addGold(s, 50);
  if (j.fused.includes(0) && s.player.hp > 0)
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + 1);
}
/** Called exclusively after the native chapter boss reward passes its receipt checks. */
export function rewardChapterBossTrophy(s:Run) {
  if(s.journey?.ranks.trophy&&isPrivateChapterRun(s))addForestGold(s,50);
}
export function waveBonus(s: Run) {
  const j = s.journey!;
  if (j.ranks.interest) addGold(s, Math.min(40, Math.floor(j.gold * 0.05)));
  const p = s.player;
  if (p.shield < 40)
    p.shield = Math.min(40, p.shield + 4 * level(j.ranks, "shield"));
  if(forestGrowth(s)){
    if(p.upgrades.economy_wave)addForestGold(s,30);
    if(p.upgrades.after_battle_rest)applyGrowthHeal(s,p.maxHp*.15);
    if(p.upgrades.life_barrier)p.shield+=p.hp*.20;
    syncForestGrowth(s);
  }
  rollBody(s);
}
export function price(s: Run, id?: MarketWeapon) {
  if(forestGrowth(s))return id?forestWeaponPrice(s,id):forestForgePrice(s);
  id=id as WeaponId|undefined;
  const j = s.journey!;
  if (id) {
    const lv = s.player.weapons[id] || 0;
    return Math.ceil(
      [150, 180, 280][lv] * (1 - 0.03 * level(j.ranks, "smith")),
    );
  }
  return forgePrice(s, j.rolls);
}
export function buy(s: Run, weapon: MarketWeapon) {
  if(forestGrowth(s))return buyForestWeapon(s,weapon);
  const id=weapon as WeaponId;
  if (!s.journey || s.phase !== "playing" || !Object.hasOwn(WEAPONS, id))
    return false;
  const lv = s.player.weapons[id] || 0;
  if (lv >= GROWTH_RULES.weaponMax || price(s, id) > s.journey.gold)
    return false;
  s.journey.gold -= price(s, id);
  ensureDeck(s).baseWeapons[id] = lv + 1;
  recalculate(s);
  const rebate = s.journey.ranks.salvage && lv + 1 === GROWTH_RULES.weaponMax;
  if (rebate) addGold(s, 45);
  report(
    s,
    WEAPONS[id].name +
      " · " +
      (lv + 1) +
      "阶" +
      (rebate ? " · 回炉 +45 金" : ""),
  );
  return true;
}
function sample(s: Run, exclude: string[]): Offer | undefined {
  const pool = eligible(s, "positive", true).filter(
    (u) => !exclude.includes(u.id),
  );
  if (!pool.length) return;
  const id = pool[Math.floor(random(s) * pool.length)].id;
  const q = random(s);
  return { id, layers: q < 0.06 ? 3 : q < 0.29 ? 2 : 1 };
}
export function rollBody(s: Run) {
  if(forestGrowth(s))return rollForestBody(s);
  const j = s.journey!;
  j.changed = [];
  j.offers = [];
  for (let i = 0; i < 3; i++)
    j.offers.push(
      sample(
        s,
        j.offers.map((o) => o.id),
      )!,
    );
  if (j.ranks.fortune && j.offers.every((x) => x.layers === 1))
    j.offers[0].layers = 2;
}
export function rerollBody(s: Run, i: number) {
  if(forestGrowth(s))return rerollForestBody(s,i);
  const j = s.journey;
  if (
    !j?.ranks.rewrite ||
    s.phase !== "playing" ||
    !j.offers[i] ||
    j.changed.includes(i)
  )
    return false;
  const x = sample(
    s,
    j.offers.map((o) => o.id),
  );
  if (!x) return false;
  j.changed.push(i);
  j.offers[i] = x;
  if (j.ranks.fortune && j.offers.every((o) => o.layers === 1)) x.layers = 2;
  return true;
}
export function forge(s: Run, i: number) {
  if(forestGrowth(s))return forgeForest(s,i);
  const j = s.journey;
  if (!j || s.phase !== "playing" || !j.offers[i] || price(s) > j.gold)
    return false;
  const { id, layers } = j.offers[i],
    u = eligible(s, "positive", true).find((x) => x.id === id);
  if (!u) return false;
  j.gold -= price(s);
  j.rolls++;
  const p = s.player,
    f = fate(s);
  p.upgrades[id] = Math.min(u.max, (p.upgrades[id] || 0) + layers);
  f.history = f.history.filter((x) => x !== id).concat(id);
  recalculate(s);
  if (id === "vitality" || id === "ascend")
    p.hp = Math.min(
      p.maxHp,
      p.hp + layers * (id === "vitality" ? 35 : p.maxHp * 0.15),
    );
  if (j.ranks.breath && j.rolls % 5 === 0)
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1);
  report(s, "锻体 · " + u.name + " ×" + layers);
  rollBody(s);
  return true;
}
export function ready(s: Run, i: number) {
  return (
    !!s.journey &&
    !!recipes[i] &&
    !s.journey.fused.includes(i) &&
    recipes[i].pair.every((id) => s.player.upgrades[id] > 0)
  );
}
export function fuse(s: Run, i: number) {
  if (s.phase !== "playing" || !ready(s, i)) return false;
  const j = s.journey!,
    r = recipes[i],
    p = s.player;
  for (const id of r.pair) delete p.upgrades[id];
  fate(s).history = fate(s).history.filter((id) => !r.pair.includes(id));
  j.fused.push(i);
  addGold(s, 40 * level(j.ranks, "ritual"));
  recalculate(s);
  if (j.ranks.oracle) ensureDeck(s).pending.positive++;
  if (j.ranks.sacrifice) {
    p.hp = Math.min(p.maxHp, p.hp + 0.3 * p.maxHp);
    p.shield = Math.min(200, p.shield + 20);
  }
  report(s, "契约升华 · " + r.name);
  return true;
}

// Use the same cap and discount as an individual purchase, with no RNG used by the quote.
export function batchSize(s: Run) {
  const a = s.journey!;
  let total = 0,
    count = 0;
  while (count < 5) {
    const fee = forestGrowth(s) ? Math.ceil(Math.min(s.mode==="standard"?420:220,70+13*(a.rolls+count))*(100-3*level(a.ranks,"discount"))/100) : forgePrice(s, a.rolls + count);
    if (total + fee > a.gold) break;
    total += fee;
    count++;
  }
  return { total, count };
}
function forgePrice(s: Run, rolls: number) {
  const cap = s.mode === "standard" ? 420 : 220;
  return Math.ceil(
    Math.min(cap, 70 + 13 * rolls) *
      (1 - 0.03 * level(s.journey!.ranks, "discount")),
  );
}
export function bulkForge(s: Run) {
  if (!s.journey || s.phase !== "playing") return 0;
  const { count } = batchSize(s);
  const results: string[] = [];
  for (let i = 0; i < count; i++) {
    const choices = s.journey.offers;
    const best = choices.reduce((a, b) => (a.layers >= b.layers ? a : b));
    if (!forge(s, choices.indexOf(best))) break;
    results.push(
      (FOREST_CARDS.get(best.id)?.name || UPGRADES.find((u) => u.id === best.id)!.name) + "×" + best.layers,
    );
  }
  if (results.length) report(s, results.join(" · "));
  return results.length;
}
