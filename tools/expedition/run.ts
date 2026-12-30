import { series, type Strategy } from "./sim";
import { PRIVATE_CHAPTER_HEROES } from "../../src/core/chapterRules";
import { chapterPreview } from "../../src/core/chapterEdition";
import { writeFileSync } from "node:fs";
const [out, h, b, seed, interval, limit, hz] = process.argv.slice(2);
const rows = series(
  PRIVATE_CHAPTER_HEROES[Number(h)],
  b as Strategy,
  Number(seed),
  Number(interval),
  Number(limit),
  Number(hz),
  chapterPreview(),
  undefined,
  process.env.LAB_SEEK_BOSS==="1",
  process.env.LAB_MAPS?.split(","),
);
writeFileSync(out, JSON.stringify(rows));
console.log(
  h,
  b,
  rows.map((r) => [r.map, r.phase, r.final.wave, r.dust, r.maxHit]),
);
