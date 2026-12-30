// Deliberately constructed combat snapshots. Never mix these with natural clears.
import {
  createChapterRun,
  freshChapterProgress,
} from "../../src/core/chapterProgress";
import {
  PRIVATE_CHAPTER_HEROES,
  PRIVATE_CHAPTERS,
  supportsChapterForestPool,
  type ChapterId,
  type ChapterHero,
} from "../../src/core/chapterRules";
import { World } from "../../src/core/world";
import { spawn } from "../../src/core/director";
import { newWave, tickWaves } from "../../src/core/waves";
import { forestGrowth } from "../../src/core/forestGrowthState";
import { growthStats } from "../../src/core/forestGrowth";
import {
  forgeForest,
  forestForgePrice,
  grantForestCard,
  receiveForgeLayers,
} from "../../src/core/forestRewards";
import { synthesizePrivateMastery } from "../../src/core/forestMasteryRules";
import {
  beginApprovedForestStarCut,
  stageApprovedForestStarCut,
  acknowledgeForestStarCutCommit,
} from "../../src/core/forestStarCut";
import { MASTERY, FOREST_CARDS } from "../../src/data/cards/starlight";
import { writeFileSync } from "node:fs";
import type { Run } from "../../src/core/types";
function init(
  map: ChapterId,
  hero: ChapterHero,
  seed: number,
  level: number,
  mode: "standard" | "endless" = "standard",
) {
  const s = createChapterRun(
    freshChapterProgress(),
    map,
    hero,
    mode,
    seed,
    "1".repeat(32),
    undefined,
    supportsChapterForestPool(map, hero) ? "forest-cards-v2" : undefined,
    undefined,
    true,
  );
  const w = new World(s);
  while (s.phase === "upgrade")
    if (!w.choose(s.choices.find((x) => x !== "star_cut")!))
      throw Error("opening");
  s.player.level = level;
  forestGrowth(s)!.levels = level - 1;
  return s;
}
function equip(s: Run, id: string, seen = new Set<string>()): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  const card = FOREST_CARDS.get(id)!;
  for (const req of card.requires)
    if (!s.player.upgrades[req] && !equip(s, req, seen)) return false;
  if (card.category === "forge") return receiveForgeLayers(s, id, 1);
  return grantForestCard(
    s,
    id,
    card.category === "negative" ? "negative" : "positive",
  );
}
function measure(s: Run) {
  const w = new World(s),
    p = s.player;
  const e = spawn(w, "warden", { x: p.x + 100, y: p.y })!;
  e.hp = e.maxHp = 1e12;
  const n = growthStats(s)!;
  let sum = 0,
    peak = 0;
  for (let i = 0; i < 32; i++) {
    const hp = e.hp;
    w.damage(e, 1.2 * n.power, "probe", true, p, {
      kind: "hit",
      damageType: "attack",
      attackId: w.forestAttack("attack").id,
    });
    const hit = hp - e.hp;
    sum += hit;
    peak = Math.max(hit, peak);
  }
  const result = {
    hit: Math.round((sum / 32) * 100) / 100,
    peak,
    hp: n.maxHp,
    reduction: n.reduction,
    regen: n.regen,
    cooldown: n.cooldownMultiplier,
    frequency: n.weaponFrequency,
  };
  if (!Object.values(result).every(Number.isFinite))
    throw Error("Nonfinite combat result");
  return result;
}
const matrix = [],
  cards = [],
  pairs = [],
  endless = [];
for (const hero of PRIVATE_CHAPTER_HEROES) {
  const base = init("forest", hero, 116, 50);
  for (const [id, card] of FOREST_CARDS) {
    // Avoid the opening card masking the marginal effect of a capped card.
    const s = base.player.upgrades[id]
      ? init("forest", hero, 117, 50)
      : structuredClone(base);
    if (card.category === "mastery-result") {
      const side = id === "mastery_warrior" ? "warrior" : "mage";
      if (
        !MASTERY[side].parts.every(
          (part) => s.player.upgrades[part] || equip(s, part),
        )
      )
        throw Error(id);
      const combined = synthesizePrivateMastery(s, side);
      if (!combined) throw Error(id);
      cards.push({
        hero,
        id,
        name: card.name,
        category: card.category,
        requires: MASTERY[side].parts,
        before: measure(s),
        after: measure(combined),
      });
      continue;
    }
    if (id === "star_cut") {
      // Controlled opening offer: measure deletion of one power layer, never persist it.
      const offer = createChapterRun(
        freshChapterProgress(),
        "forest",
        hero,
        "standard",
        116,
        "1".repeat(32),
        undefined,
        supportsChapterForestPool("forest", hero)
          ? "forest-cards-v2"
          : undefined,
        undefined,
        true,
      );
      receiveForgeLayers(offer, "power", 1);
      offer.choices[0] = id;
      const auth = beginApprovedForestStarCut(offer, 1, 0, () => true);
      const quote = auth?.preview("power");
      if (!auth || !quote) throw Error("invalid cut fixture: " + hero);
      const result = await auth.confirm(quote, async (proof) => {
        const next = stageApprovedForestStarCut(offer, 1, proof);
        if (!next) throw Error("cut");
        acknowledgeForestStarCutCommit(proof, 2, next);
        return next;
      });
      if (!result.ok) throw Error("cut failed");
      cards.push({
        hero,
        id,
        name: card.name,
        category: card.category,
        requires: ["power"],
        before: measure(offer),
        after: measure(result.saved),
      });
      continue;
    }
    const ready = card.requires.every(
      (req) => s.player.upgrades[req] || equip(s, req),
    );
    const before = measure(structuredClone(s));
    const ok = ready && equip(s, id);
    cards.push({
      hero,
      id,
      name: card.name,
      category: card.category,
      requires: card.requires,
      before,
      after: ok ? measure(s) : null,
    });
  }
  for (const [a, b] of [
    ["power", "aspect_power"],
    ["critical", "crit_damage"],
    ["heavy_armor", "vitality"],
    ["life_barrier", "healthy_power"],
    ["reduction", "boss_damage"],
    ["glass_cannon", "heavy_armor"],
    ["healthy_regen", "vitality"],
  ]) {
    const values = [[], [a], [b], [a, b]].map((ids) => {
      const s = structuredClone(base);
      return ids.every((id) => equip(s, id)) ? measure(s) : null;
    });
    pairs.push({ hero, a, b, values });
  }
  for (const layers of [1, 5, 25, 100, 1000, 10000]) {
    const s = init("forest", hero, 116, 50, "endless");
    for (const id of [
      "power",
      "aspect_power",
      "critical",
      "crit_damage",
      "boss_damage",
      "vitality",
      "reduction",
    ])
      if (!receiveForgeLayers(s, id, layers)) throw Error(id);
    s.journey!.rolls = layers * 7;
    endless.push({ hero, layers, ...measure(s) });
  }
  for (const map of PRIVATE_CHAPTERS)
    for (const seed of [11201, 11202, 11203])
      for (const wave of [5, 10, 15, 20]) {
        const base = init(map, hero, seed, wave * 2);
        for (const strategy of ["attack", "balanced", "survival"]) {
          const s = structuredClone(base),
            j = s.journey!,
            budget = [1500, 4500, 9000, 15000][wave / 5 - 1];
          j.gold = budget;
          while (j.gold >= forestForgePrice(s)) {
            const score = (o: (typeof j.offers)[number]) => {
              const tank = ["vitality", "regen", "reduction"].includes(o.id),
                dps = [
                  "power",
                  "aspect_power",
                  "critical",
                  "crit_damage",
                  "boss_damage",
                  "weapon_frequency",
                ].includes(o.id);
              return (
                o.layers *
                (tank
                  ? strategy === "survival"
                    ? 5
                    : strategy === "attack"
                      ? 1
                      : 3
                  : dps
                    ? strategy === "attack"
                      ? 5
                      : 3
                    : 1)
              );
            };
            const best = j.offers.map(score);
            if (!forgeForest(s, best.indexOf(Math.max(...best))))
              throw Error("forge");
          }
          s.time = 144 + (wave / 5 - 1) * 199;
          s.wave = newWave(wave, s.time);
          s.bossIndex = wave / 5 - 1;
          const w = new World(s);
          tickWaves(w, 1 / 60, spawn);
          const bosses = s.enemies.filter((e) => e.bossOrdinal);
          if (!bosses.length) throw Error([map, hero, wave].join("/"));
          const hp = bosses.reduce((n, e) => n + e.maxHp, 0);
          const stats = measure(s);
          matrix.push({
            map,
            hero,
            seed,
            wave,
            strategy,
            budget,
            rolls: j.rolls,
            bosses: bosses.map((e) => e.kind),
            bossHp: hp,
            ...stats,
            referenceHits: hp / Math.max(0.01, stats.hit),
          });
        }
      }
}
writeFileSync(
  process.argv[2],
  JSON.stringify({ cards, pairs, matrix, endless }),
);
console.log({
  cards: cards.length,
  pairs: pairs.length,
  matrix: matrix.length,
  endless: endless.length,
});
