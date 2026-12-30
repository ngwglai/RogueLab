// Isolated World encounters, not full-campaign clears. Difficulty, damage, geometry, tells and
// waves remain authentic; a fixed loadout/budget and no ordinary waves remove reachability bias.
import { writeFileSync } from "node:fs";
import {
  createChapterRun,
  freshChapterProgress,
} from "../../src/core/chapterProgress";
import {
  PRIVATE_CHAPTERS,
  PRIVATE_CHAPTER_HEROES,
  supportsChapterForestPool,
} from "../../src/core/chapterRules";
import { World } from "../../src/core/world";
import { forestGrowth } from "../../src/core/forestGrowthState";
import {
  forgeForest,
  forestForgePrice,
  buyForestWeapon,
  grantForestCard,
} from "../../src/core/forestRewards";
import { forestCharacter } from "../../src/data/characters";
import {
  buyChapterSkill,
  chapterSkillQuotes,
} from "../../src/core/chapterSkillGrowth";
import { newWave } from "../../src/core/waves";
import { play, type Strategy } from "./sim";
const [out, hi, si] = process.argv.slice(2);
const hero = PRIVATE_CHAPTER_HEROES[+hi],
  seed = +si;
const strategy = (["balanced", "attack", "survival"] as const)[
  (+hi + seed) % 3
];
const rows = [];
for (const [m, map] of PRIVATE_CHAPTERS.entries())
  for (const wave of [5, 10, 15, 20]) {
    if (process.env.LAB_MAPS && !process.env.LAB_MAPS.split(",").includes(map))
      continue;
    if (
      process.env.LAB_WAVES &&
      !process.env.LAB_WAVES.split(",").includes(String(wave))
    )
      continue;
    const ordinal = wave / 5,
      s = createChapterRun(
        freshChapterProgress(),
        map,
        hero,
        "standard",
        seed + m,
        "d".repeat(32),
        undefined,
        supportsChapterForestPool(map, hero) ? "forest-cards-v2" : undefined,
        undefined,
        true,
      );
    const w = new World(s);
    while (s.phase === "upgrade") {
      if (!w.choose(s.choices.find((x) => x !== "star_cut")!))
        throw Error("opening");
    }
    s.time = 144 + (ordinal - 1) * 199;
    s.wave = newWave(wave, s.time);
    s.wave.duration = 150;
    s.wave.processed = s.wave.budget;
    s.wave.status = "active";
    s.bossIndex = ordinal - 1;
    s.player.level = 10 + 10 * (ordinal - 1);
    forestGrowth(s)!.levels = s.player.level - 1;
    const budget = [1700, 4800, 9400, 15500][ordinal - 1];
    s.journey!.gold = budget;
    for (let i = 0; i < ordinal + 1; i++)
      buyForestWeapon(s, forestCharacter(hero)!.weapon);
    for (let step = 0; step < 3 * ordinal; step++) {
      const q = chapterSkillQuotes(s)
        .filter((x) => typeof x.stage === "number")
        .sort(
          (a, b) => a.from - b.from || Number(a.stage) - Number(b.stage),
        )[0];
      if (!q || !buyChapterSkill(s, q)) break;
    }
    const preferred: Record<Strategy, string[]> = {
      attack: [
        "power",
        "weapon_frequency",
        "boss_damage",
        "critical",
        "crit_damage",
        "attack_radius",
      ],
      survival: ["vitality", "reduction", "regen", "power", "boss_damage"],
      balanced: [
        "power",
        "boss_damage",
        "weapon_frequency",
        "vitality",
        "reduction",
        "attack_radius",
      ],
    };
    while (s.journey!.gold >= forestForgePrice(s)) {
      const rank = s
        .journey!.offers.map((o, i) => {
          const p = preferred[strategy].indexOf(o.id);
          return { i, v: o.layers * (p < 0 ? 1 : 2 + (6 - p) * 0.4) };
        })
        .sort((a, b) => b.v - a.v);
      if (!forgeForest(s, rank[0].i)) break;
    }
    for (const id of [
      "healthy_power",
      "life_barrier",
      "heavy_armor",
      "boss_dominion",
    ].slice(0, ordinal - 1))
      grantForestCard(s, id, "positive");
    const stats = w.forestNumbers();
    const result = play(
      s,
      strategy,
      Math.max(1, Math.round(Number(process.env.LAB_HZ ?? "20") * 0.15)),
      145,
      Number(process.env.LAB_HZ ?? "20"),
      undefined,
      true,
      true,
    );
    rows.push({
      map,
      hero,
      seed,
      strategy,
      wave,
      budget,
      hz: Number(process.env.LAB_HZ ?? "20"),
      power: stats.power,
      phase: result.phase,
      bosses: result.bosses,
    });
  }
writeFileSync(out, JSON.stringify(rows));
console.log(out);
