import { build } from "vite";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { isRogueLabPagesBuild, verifyPagesMedia } from "./pages-media.mjs";
import { writePagesRuntimeNotices } from "./pages-runtime-notices.mjs";

{
  const edition=process.env.ROGUELAB_PAGES_EDITION;
  if (edition!==undefined && (edition!=="chapters-complete-v1" || process.env.VITE_CHAPTER_EDITION!==edition)) throw Error("Invalid chapter Pages edition");
  await build({ mode: "chapter-complete", build: { outDir: "dist/chapters" } });
  const html = await readFile("dist/chapters/expedition.html", "utf8");
  if (!html.includes("星夜少女弹幕录") || !html.includes("<script")) throw Error("Missing campaign entry");
}
// Bookmarks from v1.14 stay in the same origin and save namespace.
await writeFile("dist/chapters/chapters-qa.html", `<!doctype html><meta charset="utf-8"><script>location.replace("./expedition.html"+location.search+location.hash)</script><a href="./expedition.html">四关远征</a>`);
if (isRogueLabPagesBuild()) {
  const allowed = new Set(["index.html","chapters/expedition.html","chapters/chapters-qa.html"]);
  for (const file of await readdir("dist",{recursive:true})) {
    if (/\.html?$/i.test(file) && !allowed.has(file.replaceAll("\\","/"))) throw Error("Unexpected public entry: "+file);
  }
  await writePagesRuntimeNotices("dist");
  console.log("RogueLab Pages media gate:", await verifyPagesMedia());
}
