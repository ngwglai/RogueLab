import { spawnSync } from "node:child_process";
const slow = [
  "forest-continuation-trial",
  "chapter-abandon-v04",
  "ai-visual",
  "campaign-lab",
  "chapter-*-continuation",
  "chapter-*-multi",
  "chapter-forest-standard-rewards",
  "chapter-forest-talents",
  "chapter-impact-trial",
  "chapter-*-endless*",
  "chapter-*-payment*",
  "chapter-*-settlement*",
  "chapter-*-fresh*",
  "chapter-*-unified*",
  "chapter-*-schedule",
  "chapter-*-world",
];
const run = spawnSync(
  process.execPath,
  [
    "node_modules/vitest/vitest.mjs",
    "run",
    ...slow.flatMap((name) => ["--exclude", "tests/" + name + ".test.ts"]),
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
