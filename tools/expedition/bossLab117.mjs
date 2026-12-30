// npm run lab:boss -- [--duel] [--baseline=GIT_SHA] [--earned].
// Paired cohorts use exactly this recorder and AI; only the source tree changes.
import { build } from "esbuild";
import { loadEnv } from "vite";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
const argv = process.argv.slice(2),
  duel = argv.includes("--duel"),
  earned = argv.includes("--earned");
const baseline = argv.find((x) => x.startsWith("--baseline="))?.slice(11);
if (baseline && !/^[0-9a-f]{7,40}$/.test(baseline))
  throw Error("Use a Git commit SHA");
const integer = (k, d, min, max) => {
  let n = Number(process.env[k] ?? d);
  if (!Number.isInteger(n) || n < min || n > max) throw Error(k);
  return n;
};
const dir =
  process.env.LAB_DIR ??
  ".balance-lab/boss117/" +
    (baseline ?? "working") +
    "/" +
    (duel ? "duels" : "natural") +
    (earned ? "-earned" : "");
mkdirSync(dir, { recursive: true });
const plugins = [];
if (baseline) {
  const tree = resolve(dir, "baseline-src");
  mkdirSync(tree, { recursive: true });
  execFileSync("tar", ["-x", "-C", tree], {
    input: execFileSync("git", ["archive", baseline, "src"], {
      maxBuffer: 16e6,
    }),
  });
  plugins.push({
    name: "paired-source",
    setup(api) {
      api.onResolve({ filter: /^\.\.\/\.\.\/src\// }, (args) => ({
        path: resolve(tree, args.path.slice(6) + ".ts"),
      }));
    },
  });
}
const env = {
  ...loadEnv("chapter-complete", process.cwd(), "VITE_"),
  MODE: "chapter-complete",
  VITE_PROGRESS_MODE: earned ? "release" : "preview",
};
const entry = join(dir, "test.mjs");
await build({
  entryPoints: ["tools/expedition/" + (duel ? "bossDuel117.ts" : "run.ts")],
  platform: "node",
  format: "esm",
  bundle: true,
  outfile: entry,
  plugins,
  define: { "import.meta.env": JSON.stringify(env) },
});
const jobs = [],
  seed = integer("LAB_SEED", 11201, 0, 4294960000),
  seeds = integer("LAB_SEEDS", duel ? 3 : 2, 1, 100),
  workers = integer("LAB_WORKERS", 3, 1, 8);
const heroes = process.env.LAB_HEROES
  ? process.env.LAB_HEROES.split(",").map(Number)
  : [0, 1, 2, 3, 4];
const seek = process.env.LAB_SEEK_BOSS ?? "1";
const hz = integer("LAB_HZ", 20, 20, 120);
for (let j = 0; j < seeds; j++)
  for (const h of heroes) {
    if (!Number.isInteger(h) || h < 0 || h > 4) throw Error("hero");
    for (const b of duel
      ? ["duel"]
      : h === 0
        ? ["balanced", "attack", "survival"]
        : ["balanced"]) {
      const f = join(dir, [j + seed, h, b].join("-") + ".json");
      jobs.push({
        f,
        args: duel
          ? [entry, f, h, j + seed]
          : [
              entry,
              f,
              h,
              b,
              j + seed,
              Math.max(1, Math.round(hz * 0.15)),
              900,
              hz,
            ],
      });
    }
  }
let q = jobs.slice();
await Promise.all(
  Array.from({ length: workers }, async () => {
    while (q.length) {
      const { f, args } = q.shift();
      await promisify(execFile)(process.execPath, args.map(String), {
        env: { ...process.env, LAB_SEEK_BOSS: seek },
      });
      console.log(relative(process.cwd(), resolve(f)));
    }
  }),
);
writeFileSync(
  join(dir, "runs.json"),
  JSON.stringify(jobs.flatMap((j) => JSON.parse(readFileSync(j.f, "utf8")))),
);
