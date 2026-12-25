import {v04BossPoseAssets} from "./src/data/v04BossPoseAssets";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { CHAPTER_V2_BUILD_MODE } from "./src/core/chapterCardEdition";
import { CHAPTER_ORIGINAL_ART } from "./src/data/chapterOriginalArt";
import {V04_PLAYER_ROLES} from "./src/render/v04PlayerArt";
import { CHAPTER_ORIGINAL_LOOPS } from "./src/data/chapterOriginalLoops";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isLegacyTrack, isRogueLabPagesBuild } from "./tools/pages-media.mjs";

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
const publicPath = (path: string) => relative(root, path).split(sep).join("/");
function publicFingerprints(withoutLegacyMusic: boolean): [string, string][] {
  return assetFiles(root)
    .filter(path => /\.(webp|mp3)$/.test(path) && !(withoutLegacyMusic && isLegacyTrack(publicPath(path))))
    .map(path => [publicPath(path), fingerprint(readFileSync(path))]);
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
        res.setHeader("Content-Type", key.endsWith(".svg") ? "image/svg+xml" : key.endsWith(".mp3") ? "audio/mpeg" : key.endsWith(".ogg") ? "audio/ogg" : key.endsWith(".wav") ? "audio/wav" : "image/webp");
        res.setHeader("Content-Length", bytes.length);
        res.end(req.method === "HEAD" ? undefined : bytes);
      });
    },
  };
}
export default defineConfig(({ command, mode }) => {
  const chapterArtEnv=mode==="chapter-complete"?loadEnv(mode,process.cwd(),"VITE_"):{};
  const masteryQa=mode==="chapter-mastery-natural-qa"||mode==="chapter-complete";
  const chapterAudio=masteryQa||mode==="chapter-audio-qa"||mode===CHAPTER_V2_BUILD_MODE;
  const allPrivateArt=mode==="private-qa"||chapterAudio;
  const cavern = mode === "cavern-qa" || allPrivateArt;
  const luna = allPrivateArt;
  const garden = mode === "garden-qa" || allPrivateArt;
  const castle = mode === "castle-boss-qa" || allPrivateArt;
  const art = new Map<string, Buffer>();
  const pagesRoot = command === "build" && mode === "production" && isRogueLabPagesBuild();
  const localPlaylist=mode==="chapter-complete"&&!isRogueLabPagesBuild();
  if(localPlaylist)for(let i=1;i<=12;i++){const song="audio/battle-"+i+".mp3"; art.set(song,readFileSync(resolve(root,song)));}
  const pagesPublic = new Map<string, Buffer>();
  if (pagesRoot) {
    for (const file of assetFiles(root)) {
      const name = publicPath(file);
      if (!isLegacyTrack(name) && name !== "music-cache-sw.js") pagesPublic.set(name, readFileSync(file));
    }
    pagesPublic.set("music-cache-sw.js", readFileSync(new URL("./release/pages/music-cache-sw.js", import.meta.url)));
  }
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
  if(mode==="chapter-complete"){
    for(const file of assetFiles(resolve(qaRoot,"ost14"))){
      if(file.endsWith(".mp3"))art.set("ost/"+relative(resolve(qaRoot,"ost14"),file).split(sep).join("/"),readFileSync(file));
    }
    for(const file of assetFiles(resolve(qaRoot,"sfx13"))){
      if(file.endsWith(".wav"))art.set("sfx/"+relative(resolve(qaRoot,"sfx13"),file).split(sep).join("/"),readFileSync(file));
    }
    for(const key of ["common","charms"]){
      const path="assets/fx/"+key+".webp";
      art.set(path,readFileSync(resolve(qaRoot,path)));
    }
    // The ordinary edition keeps its loose, user-replaceable files.
    for(const name of art.keys())if(name.startsWith("assets/v1.9.0/effects/")&&name.endsWith(".webp"))art.delete(name);
    for(const file of assetFiles(resolve(qaRoot,"assets","v05")))
      if(file.endsWith(".webp"))art.set(relative(qaRoot,file).split(sep).join("/"),readFileSync(file));
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_LIBRARY_ART==="1") {
    for(const kind of ["prism","ward","bloom"]){
      art.set("assets/v04-library/"+kind+".svg",readFileSync(new URL("./art/v04/icons/"+kind+".svg",import.meta.url)));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_PORTRAIT_ART==="1") {
    for(const file of assetFiles(resolve(qaRoot,"assets","v04-portraits"))) {
      if(file.endsWith(".webp"))art.set(relative(qaRoot,file).split(sep).join("/"),readFileSync(file));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_TERRAIN_ART==="1") {
    for (const file of assetFiles(resolve(qaRoot,"assets","v04-terrain"))) {
      if(file.endsWith(".webp"))art.set(relative(qaRoot,file).split(sep).join("/"),readFileSync(file));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_BOSS_ART==="1") {
    for(const file of Object.values(v04BossPoseAssets)){
      const name="assets/"+file;art.set(name,readFileSync(resolve(qaRoot,name)));
    }
    for(const kind of ["witch","flora","alice","crystalQueen","mimi","pudding","aili","nicole","eina","shion","mia","selena","warden","wolfKing","titan","archer","seer","shaman","guard","bomber","butterfly","fairy","crab","splitter","ghost","mirror","protector","mimic-sleep","mimic-awake","summoner","hexer","alice-broken","queen-kaleidoscope","selena-pursuit","selena-finale"]){
      const name="assets/v04-bosses/"+kind+".webp";
      art.set(name,readFileSync(resolve(qaRoot,name)));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_CHARACTER_ART==="1") {
    for(const kind of ["ranger","warrior","forest-luna","forest-meilu","forest-feiye"]){
      const name="assets/v04-players/"+kind+".webp";
      art.set(name,readFileSync(resolve(qaRoot,name)));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_RANGER_GAIT_04==="1"){
    for(const role of V04_PLAYER_ROLES){
      const name="assets/v04-players/"+role+"-walk.webp";
      art.set(name,readFileSync(resolve(qaRoot,name)));
    }
  }
  if(mode==="chapter-complete"&&chapterArtEnv.VITE_CHAPTER_TWIN_ART==="1") {
    for(const kind of ["narlie","noya"]){
      const name="assets/v04-twins/"+kind+".webp";
      art.set(name,readFileSync(resolve(qaRoot,name)));
    }
  }
  if (castle && !chapterAudio) for (const file of assetFiles(resolve(qaRoot,"audio","sfx"))) {
    if (file.endsWith(".mp3")) art.set(relative(qaRoot,file).split(sep).join("/"),readFileSync(file));
  }
  return {
    ...(chapterAudio || pagesRoot ? {publicDir:false as const} : {}),
    ...(pagesRoot ? {resolve:{alias:[{
      find:/^\.{1,2}\/services\/musicPack$/,
      replacement:fileURLToPath(new URL("./src/services/pagesMusicNotice.ts", import.meta.url)),
    }]}} : {}),
    plugins: [...(pagesRoot ? [privateBuildAssets(pagesPublic)] : []), ...(art.size ? [privateBuildAssets(art)] : [])],
    define: {
      __LOCAL_PLAYLIST_06__: JSON.stringify(localPlaylist),
      __ROGUELAB_PAGES_WITHOUT_LEGACY_MUSIC__: JSON.stringify(pagesRoot),
      __RESOURCE_HASHES__: JSON.stringify(Object.fromEntries([
        ...(chapterAudio ? [] : publicFingerprints(pagesRoot)), ...Array.from(art, ([path, data]) => [path, fingerprint(data)]),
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
