import { build } from "vite";
import { readFile, rename, writeFile } from "node:fs/promises";
import { isRogueLabPagesBuild, verifyPagesMedia } from "./pages-media.mjs";
import { writePagesRuntimeNotices } from "./pages-runtime-notices.mjs";

// The existing Pages job runs npm run build. Keep legacy and AI beside the campaign.
if (isRogueLabPagesBuild()) {
  const edition=process.env.ROGUELAB_PAGES_EDITION;
  if (edition!==undefined && (edition!=="chapters-complete-v1" || process.env.VITE_CHAPTER_EDITION!==edition)) throw Error("Invalid chapter Pages edition");
  await build({ mode: edition ? "chapter-complete" : "chapter-forest-v2", build: { outDir: "dist/chapters" } });
  const html = await readFile("dist/chapters/chapters-qa.html", "utf8");
  if (!html.includes("星夜少女弹幕录") || !html.includes("<script")) throw Error("Missing campaign entry");
  await rename("dist/index.html", "dist/legacy.html");
  await writeFile("dist/index.html", `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<title>星夜少女弹幕录 · 四关远征</title>
<meta http-equiv="refresh" content="0;url=./chapters/chapters-qa.html">
<a href="./chapters/chapters-qa.html">开始四关远征</a> · <a href="./legacy.html">旧版</a></html>`);
  await writePagesRuntimeNotices("dist");
  console.log("RogueLab Pages media gate:", await verifyPagesMedia());
}
