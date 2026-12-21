import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { CHAPTER_C22_BUILD_MODE } from "./src/core/chapterCardEdition";
import { CHAPTER_ORIGINAL_ART } from "./src/data/chapterOriginalArt";
import { CHAPTER_ORIGINAL_LOOPS } from "./src/data/chapterOriginalLoops";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const qaRoot = fileURLToPath(new URL("./qa/", import.meta.url));
function fingerprint(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("base64");
}
function assetFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? assetFiles(path) : entry.isFile() ? [path] : [];
  });
}
function publicFingerprints(): [string, string][] {
  return assetFiles(root)
    .filter(path => /\.(webp|mp3)$/.test(path))
    .map(path => [relative(root, path).split(sep).join("/"), fingerprint(readFileSync(path))]);
}
function privateBuildAssets(files: Map<string, Buffer>): Plugin {
  return {
    name: "roguelab-private-qa-art",
    generateBundle() {
      for (const [fileName, source] of files) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        const key = new URL(req.url ?? "/", "http://localhost").pathname.slice(1);
        const bytes = files.get(key);
        if (!bytes) return next();
        res.setHeader("Content-Type", key.endsWith(".svg") ? "image/svg+xml" : key.endsWith(".mp3") ? "audio/mpeg" : key.endsWith(".ogg") ? "audio/ogg" : "image/webp");
        res.setHeader("Content-Length", bytes.length);
        res.end(req.method === "HEAD" ? undefined : bytes);
      });
    },
  };
}
export default defineConfig(({ mode }) => {
  const chapterAudio=mode==="chapter-audio-qa"||mode===CHAPTER_C22_BUILD_MODE;
  const allPrivateArt=mode==="private-qa"||chapterAudio;
  const cavern = mode === "cavern-qa" || allPrivateArt;
  const luna = allPrivateArt;
  const garden = mode === "garden-qa" || allPrivateArt;
  const castle = mode === "castle-boss-qa" || allPrivateArt;
  const art = new Map<string, Buffer>();
  if(chapterAudio){
    // Strict physical inventory. The ordinary site, its old audio and worker
    // are not copied into this new, independent Vite output at all.
    for(const file of assetFiles(resolve(root,"assets"))){
      const name=relative(root,file).split(sep).join("/");
      if(/\.(webp|svg|png|jpg|jpeg|ico|gif)$/.test(name))art.set(name,readFileSync(file));
    }
    const originalArt=resolve(qaRoot,"original-feedback/art");
    for(const [route,entry] of Object.entries(CHAPTER_ORIGINAL_ART)){
      const file="assets/"+route;
      const normal=art.get(file), candidate=readFileSync(resolve(originalArt,route));
      if(!normal||createHash("sha256").update(normal).digest("hex")!==entry.ordinarySha256||
        candidate.length!==entry.bytes||createHash("sha256").update(candidate).digest("hex")!==entry.sha256)
        throw Error("Private art manifest mismatch: "+route);
      art.set(file,candidate);
    }
    const originals=resolve(qaRoot,"original-feedback/audio/sfx");
    for(const name of ["bow","blade","hurt","pickup","level","danger-warning","victory","failure"]){
      const cue="sample-"+name+".mp3";
      art.set("audio/sfx/"+cue,readFileSync(resolve(originals,cue)));
    }
    const score=resolve(qaRoot,"original-feedback/audio/loops");
    for(const loop of Object.values(CHAPTER_ORIGINAL_LOOPS)){
      const bytes=readFileSync(resolve(score,loop.file));
      if(bytes.length!==loop.bytes||createHash("sha256").update(bytes).digest("hex")!==loop.sha256)
        throw Error("Original score manifest mismatch: "+loop.file);
      art.set("audio/loops/"+loop.file,bytes);
    }
  }
  for (const folder of [...(cavern ? ["cavern-qa"] : []), ...(luna ? ["experimental-roles"] : []), ...(garden ? ["garden-qa"] : []), ...(castle ? ["castle-boss-qa"] : [])]) {
    for (const file of assetFiles(resolve(qaRoot, "assets", folder))) {
      if (/\.(webp|svg)$/.test(file))
        art.set(relative(qaRoot, file).split(sep).join("/"), readFileSync(file));
    }
  }
  if (castle && !chapterAudio) for (const file of assetFiles(resolve(qaRoot,"audio","sfx"))) {
    if (file.endsWith(".mp3")) art.set(relative(qaRoot,file).split(sep).join("/"),readFileSync(file));
  }
  return {
    ...(chapterAudio ? {publicDir:false as const} : {}),
    plugins: art.size ? [privateBuildAssets(art)] : [],
    define: {
      __RESOURCE_HASHES__: JSON.stringify(Object.fromEntries([
        ...(chapterAudio ? [] : publicFingerprints()), ...Array.from(art, ([path, data]) => [path, fingerprint(data)]),
      ])),
    },
    base: "./",
    build: {
      rollupOptions: {
        input: chapterAudio ? {chaptersQa:"chapters-qa.html"} : {
          main: "index.html",
          ai: "ai.html",
          ...(cavern ? { cavernQa: "cavern-qa.html" } : {}),
          ...(castle ? { castleBossQa: "castle-boss-qa.html" } : {}),
          ...(garden ? { gardenQa: "garden-qa.html" } : {}),
          ...(luna ? { lunaQa: "luna-qa.html", rolesQa: "roles-qa.html", chaptersQa: "chapters-qa.html" } : {}),
        },
        output: { manualChunks: { phaser: ["phaser"] } },
      },
    },
    server: { host: "0.0.0.0" },
    test: { include: ["tests/**/*.test.ts"], testTimeout: 30000 },
  };
});
