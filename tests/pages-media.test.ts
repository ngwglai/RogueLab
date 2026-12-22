import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isLegacyTrack, verifyPagesMedia } from "../tools/pages-media.mjs";
import { readPagesRuntimeNotices, writePagesRuntimeNotices } from "../tools/pages-runtime-notices.mjs";

const scope = "https://example.invalid/RogueLab/";
const sibling = "https://example.invalid/GPT/RogueSurvivor/";
const local = (path: string) => new URL(path, scope).href;
const workerText = readFileSync("release/pages/music-cache-sw.js", "utf8");
const scopedMusic = "rogue-music-v1:" + scope, scopedPlayable = "rogue-playable-v1:" + scope;
const hash = encodeURIComponent("x".repeat(43)+"=");
const oldTrack = local("audio/battle-1.mp3?v="+hash);
const unversioned = local("audio/battle-2.mp3");
const unknown = local("audio/lab-sentinel.mp3");
const tagged = local("audio/battle-1.mp3?unrecognized=keep");
const sound = local("audio/sfx/attack.mp3");
const original = local("chapters/audio/loops/forest.ogg");
const other = new URL("audio/battle-1.mp3?v="+hash, sibling).href;

function workerFixture(failCache = false) {
  type Extendable = { waitUntil(p: Promise<unknown>): void };
  type Fetch = { request: Request; respondWith(r: Response | Promise<Response>): void };
  const handlers: Record<string, (event: Extendable | Fetch) => void> = {};
  const removedCaches: string[] = [], removedEntries: string[] = [], opens: string[] = [];
  const fake = new Map([
    [scopedMusic, new Set([oldTrack, unversioned, unknown, tagged, other])],
    [scopedPlayable, new Set([oldTrack, sound, original, unknown, tagged, other])],
    ["arbitrary-unknown-cache", new Set([oldTrack])],
    ["rogue-music-v1:" + sibling, new Set([other])],
    ["rogue-playable-v1:" + sibling, new Set([other])],
  ]);
  let skipped = 0, claimed = 0;
  const install = (text: string) => {
    for (const key of Object.keys(handlers)) delete handlers[key];
    runInNewContext(text,{
    self:{
      registration: { scope }, skipWaiting: async()=>{ skipped++; }, clients:{ claim:async()=>{ claimed++; } },
      addEventListener: (type:string,fn: typeof handlers[string]) => { handlers[type]=fn; },
    },
    caches: {
      delete: async (cache:string) => { if (failCache) throw Error("disabled"); removedCaches.push(cache); return fake.delete(cache); },
      has: async (cache:string) => { if (failCache) throw Error("disabled"); return fake.has(cache); },
      open: async (cache:string) => {
        opens.push(cache);
        return { keys:async()=>[...fake.get(cache)!].map(url=>new Request(url)),
          match:async(url:string)=>fake.get(cache)!.has(url)?
            new Response("original test media", {headers:{"Content-Length":"19","Content-Type":"audio/mpeg"}}):undefined,
          delete:async(r:Request)=>{ removedEntries.push(r.url);return fake.get(cache)!.delete(r.url); } };
      },
    },
    fetch: ()=> {throw Error("the worker never forwards or downloads media");},
    Response,Headers,URL,decodeURIComponent,
    });
  };
  install(workerText);
  const fire=async (kind:"activate"|"install")=>{
    let pending:Promise<unknown>|undefined;
    handlers[kind]({waitUntil(p){pending=p;}});
    expect(pending).toBeDefined();
    await pending;
  };
  const route=(url:string,method="GET",range?:string)=>{
    let observed:Response|Promise<Response>|undefined;
    handlers.fetch({request:new Request(url,{method,headers:range?{"Range":range}:undefined}),respondWith(r){observed=r;}});
    return observed;
  };
  return {handlers,fake,removedCaches,removedEntries,opens,install,fire,route,counters:()=>({skipped,claimed})};
}

it("retains old local music files, but replaces only owned optional media caching and never serves a previous Range body on Pages",async()=>{
  const f=workerFixture();
  f.install(readFileSync("public/music-cache-sw.js", "utf8"));
  expect(f.route(local("legacy.html"))).toBeUndefined(); // old worker never had an offline HTML shell
  const former=await f.route(oldTrack,"GET","bytes=0-3");
  expect(former?.status).toBe(206);
  expect(await former?.text()).toBe("orig");
  expect(f.handlers.message).toBeDefined();
  f.opens.length=0;
  f.install(workerText);
  await f.fire("install");await f.fire("activate");
  expect(f.counters()).toEqual({skipped:1,claimed:1});
  expect(f.removedCaches).toEqual([]);
  expect(f.opens).toEqual([scopedMusic,scopedPlayable]);
  expect(f.removedEntries).toEqual([oldTrack,unversioned,oldTrack]);
  expect(f.fake.get(scopedMusic)).toEqual(new Set([unknown,tagged,other]));
  expect(f.fake.get(scopedPlayable)).toEqual(new Set([sound,original,unknown,tagged,other]));
  expect(f.fake.get("arbitrary-unknown-cache")).toEqual(new Set([oldTrack]));
  expect(f.fake.get("rogue-music-v1:"+sibling)).toEqual(new Set([other]));
  expect(f.fake.get("rogue-playable-v1:"+sibling)).toEqual(new Set([other]));
  expect(f.handlers.message).toBeUndefined(); // no accepting the old offline downloader protocol
  for (const [url,method,range] of [
    [oldTrack,"GET","bytes=0-30"],[local("audio/battle-12.mp3"),"HEAD",undefined],
    [local("audio/%62attle-2.mp3"),"GET",undefined],
  ]) {
    const r=await f.route(url!,method,range);
    expect(r?.status).toBe(410);
    expect(r?.headers.get("Cache-Control")).toBe("no-store");
    expect(await r?.text()).toBe("");
  }
  for (const url of [sound,original,other,unknown,local("legacy.html"),local("ai.html"),local("chapters/chapters-qa.html")])
    expect(f.route(url)).toBeUndefined();
});

it("does not prevent Pages startup when the optional media cache is unavailable",async()=>{
  const f=workerFixture(true);await f.fire("activate");
  expect(f.counters()).toEqual({skipped:0,claimed:1});
  expect(f.opens).toEqual([]);
  expect((await f.route(oldTrack))?.status).toBe(410);
  expect(f.route(sound)).toBeUndefined();
});

it("rejects old tracks, aliases, fingerprints and downloader code anywhere in the actual Pages artifact",async()=>{
  const root=await mkdtemp(join(tmpdir(),"roguelab-pages-media-test-")), old=join(root,"old"), dist=join(root,"dist");
  try {
    await mkdir(old);await mkdir(dist);await mkdir(join(dist,"nested/audio"),{recursive:true});
    const retired=Buffer.from("test-only old audio bytes: 8349b2376");
    await writeFile(join(old,"battle-1.mp3"),retired);
    await writeFile(join(dist,"music-cache-sw.js"),workerText);
    expect(isLegacyTrack("nested/audio/BATTLE-12.MP3")).toBe(true);
    for(const keep of ["audio/sfx/boss.mp3","chapters/audio/loops/forest.ogg","assets/audio.webp"])
      expect(isLegacyTrack(keep)).toBe(false);
    await expect(verifyPagesMedia(dist,old)).rejects.toThrow(/copyright notice is absent/);
    await writePagesRuntimeNotices(dist);
    const notices=await readPagesRuntimeNotices();
    expect([...notices.keys()].sort()).toEqual(["earcut.txt","eventemitter3.txt","matter-js.txt","phaser.txt","simplify-js.txt"]);
    expect(await readFile(join(dist,"licenses","phaser.txt"))).toEqual(await readFile("node_modules/phaser/LICENSE.md"));
    expect(await readFile(join(dist,"licenses","eventemitter3.txt"))).toEqual(await readFile("node_modules/eventemitter3/LICENSE"));
    for(const [name,raw] of notices){
      const dst=join(dist,"licenses",name);
      expect(await readFile(dst)).toEqual(raw);
      await writeFile(dst,"");
      await expect(verifyPagesMedia(dist,old)).rejects.toThrow(/copyright notice is absent or byte-mismatched/);
      await writeFile(dst,Buffer.concat([raw,Buffer.from(" ") ]));
      await expect(verifyPagesMedia(dist,old)).rejects.toThrow(/copyright notice is absent or byte-mismatched/);
      await writeFile(dst,raw);
    }
    expect(await verifyPagesMedia(dist,old)).toEqual({filesChecked:6,excludedSourceTracks:1});
    for(const [path,bytes] of [
      ["nested/audio/battle-9.mp3","invalid stub"],
      ["nested/repack.ogg",retired],
      ["nested/manifest.json",'{"audio/battle-1.mp3":"url"}'],
      ["nested/cache.js","postMessage({ type: 'pack-one' })"],
    ] as const){
      const file=join(dist,path);
      await writeFile(file,bytes);
      await expect(verifyPagesMedia(dist,old)).rejects.toThrow(/Legacy music|Duplicate legacy music/);
      await rm(file);
    }
    expect(await readFile(join(old,"battle-1.mp3"))).toEqual(retired);
  } finally {
    await rm(root,{recursive:true,force:true});
  }
});

it("a fresh visitor does not install a worker; only the exact former service updates and neither path accesses saves",async()=>{
  const openSave=vi.fn(()=>{throw Error("save unexpectedly touched");});
  const update=vi.fn(async()=>{});
  const register=vi.fn(async()=>{throw Error("must not register a new worker");});
  const script=local("music-cache-sw.js");
  const scenarios=[
    {name:"fresh", result:undefined, updates:0},
    {name:"unrelated scope",result:{scope:sibling,active:{scriptURL:script},update},updates:0},
    {name:"same scope, unrelated script",result:{scope,active:{scriptURL:local("other-sw.js")},update},updates:0},
    {name:"existing old music handler",result:{scope,active:{scriptURL:script},update},updates:1},
  ];
  try{
    for(const trial of scenarios){
      vi.resetModules();update.mockClear();
      let element: new () => {textContent:string;connectedCallback():void};
      const getRegistration=vi.fn(async()=>trial.result);
      vi.stubGlobal("navigator",{serviceWorker:{getRegistration,register}});
      vi.stubGlobal("document",{baseURI:local("legacy.html")});
      vi.stubGlobal("isSecureContext",true);
      vi.stubGlobal("indexedDB",{open:openSave});
      vi.stubGlobal("HTMLElement",class {textContent="";});
      vi.stubGlobal("customElements",{define(id:string,c:typeof element){
        expect(id).toBe("offline-music");element=c;
      }});
      await import("../src/services/pagesMusicNotice");
      const a=new element!(), b=new element!();
      a.connectedCallback();b.connectedCallback();
      await Promise.resolve();await Promise.resolve();
      expect(a.textContent,trial.name).toContain("战斗音效仍可用");
      expect(getRegistration).toHaveBeenCalledExactlyOnceWith(scope);
      expect(update).toHaveBeenCalledTimes(trial.updates);
    }
    expect(register).not.toHaveBeenCalled();
    expect(openSave).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals();}
});
