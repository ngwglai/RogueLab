import { build } from "esbuild";
import { loadEnv } from "vite";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const probe = process.argv.includes("--probe"),
  preview = probe || process.argv.includes("--preview");
const dir =
  process.env.LAB_DIR ||
  "test-results/expedition/" + (preview ? "preview" : "earned");
mkdirSync(dir, { recursive: true });
const env = {
  ...loadEnv("chapter-complete", process.cwd(), "VITE_"),
  MODE: "chapter-complete",
  VITE_PROGRESS_MODE: preview ? "preview" : "release",
};
const file = dir + (probe ? "/probe.mjs" : "/run.mjs");
await build({
  entryPoints: [
    probe ? "tools/expedition/probe.ts" : "tools/expedition/run.ts",
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: file,
  define: { "import.meta.env": JSON.stringify(env) },
});
if (probe) {
  execFileSync(process.execPath, [file, dir + "/probe.json"], {
    stdio: "inherit",
  });
  process.exit(0);
}
if (process.argv.includes("--compile")) process.exit(0);
function number(key, def, min, max) {
  const n = Number(process.env[key] ?? def);
  if (!Number.isInteger(n) || n < min || n > max) throw Error(key);
  return n;
}
const hz = number("LAB_HZ", 60, 20, 60),
  limit = number("LAB_SECONDS", 840, 1, 1800),
  workers = number("LAB_WORKERS", 2, 1, 8);
const start = number("LAB_SEED", 11201, 0, 4294960000),
  count = number("LAB_SEEDS", 1, 1, 1000);
const jobs = [];
for (let seed = start; seed < start + count; seed++)
  for (const h of [0, 1, 2, 3, 4])
    for (const b of ["balanced", "attack", "survival"])
      for (const ms of [150, 300]) {
        if (
          !process.argv.includes("--matrix") &&
          (b !== "balanced" || ms !== 150) &&
          !(process.argv.includes("--strategies") && h === 0 && ms === 150)
        )
          continue;
        const path =
          dir + "/" + [seed, h, b, ms, hz, limit].join("-") + ".json";
        jobs.push(
          [file, path, h, b, seed, Math.round((hz * ms) / 1000), limit, hz].map(
            String,
          ),
        );
      }
const pending = jobs.slice();
await Promise.all(
  Array.from({ length: workers }, async () => {
    while (pending.length) {
      const args = pending.shift();
      const { stdout } = await promisify(execFile)(process.execPath, args);
      console.log(stdout.trim());
    }
  }),
);
const rows = jobs.flatMap((job) => JSON.parse(readFileSync(job[1], "utf8")));
writeFileSync(dir + "/runs.json", JSON.stringify(rows));
const summary = [];
for (const map of ["forest", "cavern", "garden", "castle"])
  for (const hero of new Set(rows.map((r) => r.hero))) {
    const sample = rows.filter((r) => r.hero === hero && r.map === map),
      finished = sample.filter((r) => r.terminal);
    const wins = finished.filter((r) => r.phase === "victory").length;
    summary.push({
      hero,
      map,
      started: sample.length,
      finished: finished.length,
      wins,
      censored: sample.length - finished.length,
      winRate: finished.length ? wins / finished.length : null,
    });
  }
writeFileSync(dir + "/summary.json", JSON.stringify(summary, null, 2));
console.table(summary);
