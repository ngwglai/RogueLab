// Offline only. Accept a list of chapter results, never retain save IDs or profile fields.
import { readFileSync, writeFileSync } from "node:fs";
const [input, output, players] = process.argv.slice(2);
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const data = read(input);
const median = (xs) => {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null;
};
function group(rows, keys, fn) {
  const buckets = new Map();
  for (const row of rows) {
    const fields = Object.fromEntries(keys.map((k) => [k, row[k]])),
      key = JSON.stringify(fields);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  }
  return Array.from(buckets, ([key, rows]) => ({
    ...JSON.parse(key),
    n: rows.length,
    ...fn(rows),
  }));
}
if (data.matrix) {
  const matrix = group(data.matrix, ["map", "wave", "strategy"], (rows) => ({
    hit: median(rows.map((r) => r.hit)),
    referenceHits: median(rows.map((r) => r.referenceHits)),
    bossHp: median(rows.map((r) => r.bossHp)),
  }));
  const cards = group(data.cards, ["id", "name", "category"], (rows) => {
    const valid = rows.filter((r) => r.after);
    return {
      tested: valid.length,
      delta: Object.fromEntries(
        Object.keys(rows[0].before).map((k) => [
          k,
          median(valid.map((r) => r.after[k] - r.before[k])),
        ]),
      ),
    };
  });
  const pairs = group(data.pairs, ["a", "b"], (rows) => {
    const valid = rows.filter((r) => r.values.every(Boolean));
    return {
      tested: valid.length,
      interaction: Object.fromEntries(
        ["hit", "hp", "regen", "reduction"].map((k) => [
          k,
          median(
            valid.map(
              ({ values: [base, a, b, both] }) =>
                both[k] - a[k] - b[k] + base[k],
            ),
          ),
        ]),
      ),
    };
  });
  writeFileSync(
    output,
    JSON.stringify({ matrix, cards, pairs, endless: data.endless }, null, 2),
  );
} else {
  const human = players ? read(players) : [];
  if (
    !Array.isArray(human) ||
    human.some(
      (r) =>
        typeof r.victory !== "boolean" ||
        typeof r.chapter !== "string" ||
        typeof r.hero !== "string" ||
        !Number.isFinite(r.seconds),
    )
  )
    throw Error("Expected chapter results");
  const comparisons = group(
    data,
    ["hero", "map", "strategy", "interval", "hz", "isolated"],
    (rows) => {
      const complete = rows.filter((r) => r.terminal);
      const matches = human.filter(
        (r) =>
          r.mode === "standard" &&
          r.chapter === rows[0].map &&
          r.hero === rows[0].hero,
      );
      const stats = (a, win) => ({
        finished: a.length,
        wins: a.filter(win).length,
        rate: a.length ? a.filter(win).length / a.length : null,
        seconds: median(a.map((r) => r.seconds)),
      });
      return {
        ai: stats(complete, (r) => r.phase === "victory"),
        player: stats(matches, (r) => r.victory),
      };
    },
  );
  const bosses = group(
    data.flatMap((r) =>
      r.bosses.map((b) => ({ ...b, map: r.map, strategy: r.strategy })),
    ),
    ["map", "kind", "strategy"],
    (rows) => ({
      observed: rows.filter((r) => r.ttk !== null).length,
      medianRemoval: median(rows.map((r) => r.ttk)),
      medianOpeningDamage: median(rows.map((r) => r.damage10)),
    }),
  );
  const cards = group(
    data.flatMap((r) =>
      r.draws.flatMap((d) =>
        d.options.map((id) => ({ id, picked: id === d.picked })),
      ),
    ),
    ["id"],
    (rows) => ({ picks: rows.filter((r) => r.picked).length }),
  );
  writeFileSync(
    output,
    JSON.stringify({ comparisons, bosses, cards }, null, 2),
  );
}
