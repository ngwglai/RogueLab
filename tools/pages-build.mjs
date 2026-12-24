import { build } from "vite";
import { readFile } from "node:fs/promises";
import { isRogueLabPagesBuild, verifyPagesMedia } from "./pages-media.mjs";
import { writePagesRuntimeNotices } from "./pages-runtime-notices.mjs";

{
  const edition=process.env.ROGUELAB_PAGES_EDITION;
  if (edition!==undefined && (edition!=="chapters-complete-v1" || process.env.VITE_CHAPTER_EDITION!==edition)) throw Error("Invalid chapter Pages edition");
  await build({ mode: "chapter-complete", build: { outDir: "dist/chapters" } });
  const html = await readFile("dist/chapters/chapters-qa.html", "utf8");
  if (!html.includes("星夜少女弹幕录") || !html.includes("<script")) throw Error("Missing campaign entry");
}
if (isRogueLabPagesBuild()) {
  await writePagesRuntimeNotices("dist");
  console.log("RogueLab Pages media gate:", await verifyPagesMedia());
}
