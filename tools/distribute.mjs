import { build } from "vite";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
const target = process.argv[2];
if (!["windows", "pages"].includes(target))
  throw Error("Choose windows or pages");
process.env.ROGUELAB_PAGES = "1";
process.env.VITE_PROGRESS_MODE = target === "pages" ? "preview" : "release";
await build({ mode: "production" });
await import("./pages-build.mjs");
if (target === "windows") {
  mkdirSync("dist-windows", { recursive: true });
  execFileSync(
    "go",
    ["build", "-trimpath", "-o", "dist-windows/RogueLab.exe", "launcher.go"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        GOOS: "windows",
        GOARCH: "amd64",
        CGO_ENABLED: "0",
      },
    },
  );
}
