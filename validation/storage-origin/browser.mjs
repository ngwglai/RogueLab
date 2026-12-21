import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const legacy = "/GPT/RogueSurvivor/", own = "/RogueLab/";
const oldDB = "starfall-survivor", ownDB = "roguelab-starfall";
const oldAI = "rogue-survivor-ai-lab:v1", ownAI = "roguelab-release-ai-lab:v1";
const readout = "/__synthetic_storage_fixture__";
const slots = ["run","backup","forest-sample-run","forest-sample-backup","profile"];
const types = {".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".mp3":"audio/mpeg",".wav":"audio/wav",".ogg":"audio/ogg",".woff2":"font/woff2"};
const gpt = await realpath(process.env.QA_GPT_BUILD ?? "");
const released = await realpath(process.env.QA_RELEASE_BUILD ?? "");
const candidate = await realpath(process.env.QA_CANDIDATE_BUILD ?? "dist");
assert.equal(new Set([gpt,released,candidate]).size,3);
const report = {mode:"actual production-built apps, one loopback origin, isolated fresh Chromium contexts; no live user storage", observations:[], artifacts:{}};
const hash = data => createHash("sha256").update(data).digest("hex");
const canonicalHash = value => hash(JSON.stringify(value));
for (const [name, dir] of Object.entries({gpt,released,candidate})) {
  const home = await readFile(resolve(dir,"index.html")), ai = await readFile(resolve(dir,"ai.html"));
  report.artifacts[name] = {html:hash(home),aiHtml:hash(ai)};
  if (name === "gpt" || name === "released") {
    const expected = name === "gpt" ? "c771a7af8d623c7b1ce3dd837a41027fb720665ecf6eaa6d030b6c854dde8409" : "25968408eb6362ceaf41e609ae768c010105c797e8436eadd287dc8e29e89bce";
    assert.equal(hash(home),expected,"public control must match observed live HTML");
  }
}
let patched = false;
const server = createServer(async (req,res) => {
  try {
    const path = new URL(req.url,"http://127.0.0.1").pathname;
    if (path === readout) { res.writeHead(200,{"Content-Type":types[".html"]}); res.end("<!doctype html><title>Synthetic QA inspector</title>"); return; }
    const root = path.startsWith(legacy) ? gpt : path.startsWith(own) ? patched ? candidate : released : undefined;
    if (!root) throw new Error("unknown test path");
    const remainder = path.slice(path.startsWith(legacy) ? legacy.length : own.length);
    const file = await realpath(resolve(root,decodeURIComponent(remainder || "index.html")));
    if (!file.startsWith(root+sep)) throw new Error("uncontained file");
    const body = await readFile(file);
    res.writeHead(200,{"Content-Type":types[extname(file)] ?? "application/octet-stream"});
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const base = "http://127.0.0.1:"+server.address().port;
const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args:["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
report.browser=browser.version();
const action=(p,id)=>p.locator('[data-action="'+id+'"]');
const mark = (stage, facts={})=>{report.observations.push({stage,...facts}); console.log("PASS",stage,JSON.stringify(facts));};
const query=(p,id)=>p.locator("#"+id);
async function context() {
  const ctx=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true,serviceWorkers:"block"});
  ctx.setDefaultTimeout(24000);
  await ctx.addInitScript(()=>{
    const audit = window.__storageQA = [];
    const wrap=(prototype,key,tag)=>{const original=prototype[key]; prototype[key]=function(...args) {audit.push([tag,String(args[0])]);return Reflect.apply(original,this,args);};};
    wrap(IDBFactory.prototype,"open","idb");
    wrap(Storage.prototype,"getItem","local-read");
    wrap(Storage.prototype,"setItem","local-write");
    if (window.CacheStorage) wrap(CacheStorage.prototype,"open","cache");
  });
  return ctx;
}
async function snapshot(ctx, dbName, values) {
  const p=await ctx.newPage();
  try {
    await p.goto(base+readout);
    return await p.evaluate(async ({dbName,slots,values})=>{
      const db=await new Promise((ok,bad)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
      try {
        return await new Promise((ok,bad)=>{
          const tx=db.transaction("kv",values ? "readwrite" : "readonly"), store=tx.objectStore("kv"), result={};
          if (values) for (const [k,v] of Object.entries(values)) store.put(v,k);
          for (const k of slots) {const r=store.get(k);r.onsuccess=()=>{if(r.result!==undefined)result[k]=r.result;};}
          tx.oncomplete=()=>ok(result);tx.onabort=()=>bad(tx.error);
        });
      } finally { db.close(); }
    },{dbName,slots,values});
  } finally { await p.close(); }
}
async function names(p,name) {
  return [...new Set(await p.evaluate(n=>window.__storageQA.filter(([tag])=>tag===n).map(r=>r[1]),name))].sort();
}
async function open(ctx,path) {
  const p=await ctx.newPage();
  p.on("pageerror",e=>{report.pageErrors ||= []; report.pageErrors.push(String(e));});
  await p.goto(base+path,{waitUntil:"commit",timeout:15000});
  await action(p,"select").waitFor({state:"visible",timeout:45000});
  return p;
}
async function enter(p,role,kind="ordinary") {
  await action(p,kind==="forest" ? "forest-select" : "select").click();
  await action(p,kind==="forest" ? "forest-character:"+role : "character-"+role).click();
  await action(p,kind==="forest" ? "forest-launch" : "launch").click();
  await query(p,"clock").waitFor({state:"visible"});
}
async function save(p, key="d") {
  await p.keyboard.down(key);
  await p.waitForTimeout(425);
  await p.keyboard.up(key);
  await action(p,"pause").click();
  await action(p,"save").click();
  await p.getByText(/进度已保存/).waitFor({state:"visible"});
  await action(p,"save-home").click();
  await action(p,"continue").or(action(p,"forest-continue")).first().waitFor({state:"visible"});
}
async function lab(ctx,path,key,write,expected) {
  const p=await ctx.newPage();
  p.on("pageerror",e=>{report.pageErrors ||= []; report.pageErrors.push(String(e));});
  try {
    await p.goto(base+path+"ai.html",{waitUntil:"commit",timeout:15000});
    await p.waitForFunction(key=>window.__storageQA.some(([tag,x])=>tag==="local-read"&&x===key),key,{timeout:45000});
    const count=query(p,"history-count");
    await count.waitFor({state:"attached"});
    assert.equal(Number(await count.textContent()),expected);
    if (write) {
      await query(p,"start").click();
      await p.locator("#advance:enabled").waitFor();
      await query(p,"history-open").click();
      await p.waitForFunction(key=>window.__storageQA.some(([tag,x])=>tag==="local-write"&&x===key),key);
      assert.equal(Number(await count.textContent()),expected+1);
    }
    const log=await names(p,"local-write");
    if (write) assert.deepEqual(log,[key]);
  } finally { await p.close(); }
  // Active AI sessions produce a final interrupted checkpoint upon page close.
  // Snapshot after the same real page lifecycle has finished before comparing bytes.
  const inspector = await ctx.newPage();
  try {
    await inspector.goto(base+readout);
    return await inspector.evaluate(key=>localStorage.getItem(key),key);
  } finally { await inspector.close(); }
}
async function sees(p, message) {
  await p.waitForFunction(message=>document.querySelector("#save-backup-status")?.textContent?.includes(message),message);
}
function input(p,data) {
  return query(p,"save-backup-file").setInputFiles({name:"synthetic-roguelab-backup.json",mimeType:"application/json",buffer:Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data))});
}

try {
  const c=await context();
  let a=await open(c,legacy);
  await enter(a,"knight");
  await save(a);
  assert.deepEqual(await names(a,"idb"),[oldDB]);
  const gptOriginal=await snapshot(c,oldDB);
  assert.equal(gptOriginal.run.character,"knight");
  assert.ok(gptOriginal.backup);
  const gptCache=await names(a,"cache");
  assert.deepEqual(gptCache,["rogue-playable-v1:"+base+legacy]);
  await a.close();

  let b=await open(c,own);
  assert.equal(await action(b,"continue").count(),0);
  await enter(b,"mage");
  await save(b,"a");
  assert.deepEqual(await names(b,"idb"),[ownDB]);
  const releasedSave=await snapshot(c,ownDB);
  assert.ok(releasedSave.backup);
  assert.equal(releasedSave.run.character,"mage");
  assert.deepEqual(await snapshot(c,oldDB),gptOriginal);
  const ownCache=await names(b,"cache");
  assert.deepEqual(ownCache,["rogue-playable-v1:"+base+own]);
  mark("previous public gameplay reads and saves stay separated", {gptDb:oldDB,rogueLabDb:ownDB,distinctAssetCaches:gptCache[0]!==ownCache[0],preservedReleaseSaveHash:canonicalHash(releasedSave)});
  await b.close();
  const shared = await lab(c,legacy,oldAI,true,0);
  assert.ok(shared);
  assert.equal(await lab(c,own,oldAI,false,1),shared);
  mark("previous public AI Labs reproduce sharing using actual save and read controls",{key:oldAI,recordCount:1});

  patched=true;
  b=await open(c,own);
  assert.deepEqual(await names(b,"idb"),[ownDB]);
  await action(b,"continue").waitFor({state:"visible"});
  assert.deepEqual(await snapshot(c,ownDB),releasedSave);
  await action(b,"continue").click();
  await query(b,"clock").waitFor({state:"visible"});
  await save(b);
  const continued=await snapshot(c,ownDB);
  assert.equal(continued.run.seed,releasedSave.run.seed);
  assert.equal(continued.run.character,"mage");
  assert.ok(continued.run.time > releasedSave.run.time);
  await enter(b,"warrior","forest");
  await save(b);
  const present=await snapshot(c,ownDB);
  assert.equal(present["forest-sample-run"].character,"warrior");
  assert.ok(present["forest-sample-backup"]);
  assert.deepEqual(await snapshot(c,oldDB),gptOriginal);

  a=await open(c,legacy);
  await action(a,"continue").click();
  await query(a,"clock").waitFor({state:"visible"});
  await save(a,"a");
  assert.deepEqual(await names(a,"idb"),[oldDB]);
  assert.deepEqual(await snapshot(c,ownDB),present);
  const gptLater=await snapshot(c,oldDB);
  assert.notDeepEqual(gptLater,gptOriginal);
  await a.close();
  mark("candidate preserves and continues existing same-site save with no migration; both directions isolated",{ordinaryRole:"mage",forestRole:"warrior",gptRole:"knight",slots:Object.keys(present)});
  const privateAI=await lab(c,own,ownAI,true,0);
  assert.ok(privateAI && privateAI!==shared);
  assert.notEqual(await lab(c,legacy,oldAI,true,1),shared);
  const blankProbe=await c.newPage();
  await blankProbe.goto(base+readout);
  assert.equal(await blankProbe.evaluate(key=>localStorage.getItem(key),ownAI),privateAI);
  await blankProbe.close();
  mark("candidate AI history writes independent of old GPT AI writes",{newKey:ownAI,retainedOldKey:oldAI});

  await action(b,"save-backups").click();
  const [download]=await Promise.all([b.waitForEvent("download"),query(b,"save-backup-export").click()]);
  const bytes=await readFile(await download.path());
  const envelope=JSON.parse(bytes.toString("utf8"));
  assert.equal(envelope.project,"ngwglai/RogueLab");
  assert.equal(envelope.format,"roguelab-save-backup");
  assert.ok(envelope.slots.run && envelope.slots.backup && envelope.slots["forest-sample-run"] && envelope.slots["forest-sample-backup"]);
  assert.deepEqual(Object.keys(envelope.slots).sort(),Object.keys(present).sort());
  await input(b,gptLater.run);
  await sees(b,"没有可识别的 RogueLab");
  await input(b,{...envelope,project:"ngwglai/GPT"});
  await sees(b,"没有可识别的 RogueLab");
  await input(b,bytes);
  await sees(b,"校验通过");
  await query(b,"save-backup-cancel").click();
  await sees(b,"已取消预览");
  assert.deepEqual(await snapshot(c,ownDB),present);
  await input(b,bytes);
  await sees(b,"校验通过");
  await query(b,"save-backup-restore").click();
  await sees(b,"已有本地进度");
  assert.deepEqual(await snapshot(c,ownDB),present);
  assert.deepEqual(await snapshot(c,oldDB),gptLater);
  mark("actual tagged export and explicit preview; foreign/raw, cancel, and occupied restore never write",{exportedBytes:bytes.length,exportSHA256:hash(bytes),filename:download.suggestedFilename()});
  await c.close();

  const blank=await context();
  await snapshot(blank,oldDB,gptLater);
  b=await open(blank,own);
  assert.deepEqual(await names(b,"idb"),[ownDB]);
  assert.equal(await action(b,"continue").count(),0);
  assert.equal(await action(b,"forest-continue").count(),0);
  await action(b,"save-backups").click();
  await input(b,bytes);
  await sees(b,"校验通过");
  await query(b,"save-backup-cancel").click();
  await sees(b,"已取消预览");
  assert.deepEqual(await snapshot(blank,ownDB),{});
  await input(b,bytes);
  await sees(b,"校验通过");
  await query(b,"save-backup-restore").click();
  await sees(b,"已恢复本项目的进度");
  assert.deepEqual(await snapshot(blank,ownDB),envelope.slots);
  await query(b,"save-backup-reload").click();
  await action(b,"continue").waitFor({state:"visible",timeout:45000});
  await action(b,"forest-continue").waitFor({state:"visible"});
  await action(b,"continue").click();
  await query(b,"clock").waitFor({state:"visible"});
  await b.close();
  assert.deepEqual(await snapshot(blank,oldDB),gptLater);
  mark("successful blank-only restore through the real UI and a new load, ignoring same-origin GPT",{restoredSHA256:canonicalHash(envelope.slots),bothContinuesVisible:true});
  await blank.close();
  assert.deepEqual(report.pageErrors??[],[]);
  report.passed=true;
} catch(e) {
  report.error=String(e.stack??e);
  throw e;
} finally {
  await browser.close();
  server.close();
  const output=process.env.QA_STORAGE_REPORT;
  if (output) await writeFile(output,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}
