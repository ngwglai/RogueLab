import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, realpath, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root=await realpath(process.env.QA_CHAPTER_DIST ?? "../private-dist-r1");
const out=process.env.QA_CHAPTER_BROWSER_REPORT;
const digest=v=>createHash("sha256").update(v).digest("hex");
const report={scope:"actual private Vite menu, all five starts use real input and blank campaign; no prefilled result or simulated browser history",cases:[],scriptErrors:[],assets:{}};
for(const name of ["index.html","chapters-qa.html"])
  report.assets[name]=digest(await readFile(resolve(root,name)));
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".mp3":"audio/mpeg"};
const server=createServer(async(req,res)=>{
  try{
    const p=new URL(req.url,"http://127.0.0.1").pathname;
    if(p==="/__plain"){res.writeHead(200,{"Content-Type":types[".html"]});res.end("<!doctype html><title>Independent synthetic inspector</title>");return;}
    if(!p.startsWith("/RogueLab/"))throw 0;
    const child=decodeURIComponent(p.slice("/RogueLab/".length))||"index.html";
    const file=await realpath(resolve(root,child));
    if(!file.startsWith(root+sep))throw 0;
    res.writeHead(200,{"Content-Type":types[extname(file)]||"application/octet-stream"});res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
report.browser=browser.version();
const campaignDb="roguelab-private-four-chapters-v1", ordinaryDb="roguelab-starfall";
const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
ctx.setDefaultTimeout(25000);
await ctx.addInitScript(()=>{
  window.__dbNames=[];
  const open=IDBFactory.prototype.open;
  IDBFactory.prototype.open=function(name,...other){window.__dbNames.push(name);return Reflect.apply(open,this,[name,...other]);};
});
function q(p,k){return p.locator("#"+k);}
function a(p,k){return p.locator('[data-action="'+k+'"]');}
async function page(path){
  const p=await ctx.newPage();
  p.on("pageerror",e=>report.scriptErrors.push(String(e)));
  await p.goto(base+path,{waitUntil:"commit",timeout:15000});
  return p;
}
async function onlyDb(p,name){
  assert.deepEqual(await p.evaluate(()=>[...new Set(window.__dbNames)]),[name]);
}
async function snapshot(name,store,key){
  const p=await page("/__plain");
  try{return await p.evaluate(async ({name,store,key})=>{
    const db=await new Promise((ok,fail)=>{const r=indexedDB.open(name);r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
    try{return await new Promise((ok,fail)=>{const r=db.transaction(store,"readonly").objectStore(store).get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});}
    finally{db.close();}
  },{name,store,key});}finally{await p.close();}
}
async function waitText(p,id,part){await p.waitForFunction(({id,part})=>document.getElementById(id)?.textContent?.includes(part),{id,part},{timeout:40000});}
async function waitEnabled(p,id){await p.locator("#"+id+":enabled").waitFor({state:"visible",timeout:45000});}
async function playAndSave(p){
  await q(p,"chapter-runtime").waitFor({state:"visible"});
  const canvas=p.locator("#chapter-game canvas");
  await canvas.waitFor({state:"visible"});
  await canvas.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>{const a=document.querySelector("#chapter-game"),c=a?.querySelector("canvas");
    return !!c && c.width===a.clientWidth && c.height===a.clientHeight && c.width>100 && c.height>80;});
  const box=await canvas.boundingBox(); assert.ok(box && box.width>100 && box.height>80);
  await p.mouse.move(box.x+box.width*.70,box.y+box.height*.51);
  await p.keyboard.down("d");await p.waitForTimeout(420);await p.keyboard.up("d");
  await p.keyboard.press("q");await p.waitForTimeout(160);
  await q(p,"chapter-pause").click();
  await q(p,"chapter-save").click();
  await waitText(p,"chapter-notice","本私有四关档已保存");
  return await snapshot(campaignDb,"chapters","campaign");
}
try {
  const main=await page("/RogueLab/");
  await a(main,"select").waitFor({state:"visible",timeout:45000});
  assert.equal(await main.locator('a[href*="chapters-qa"]').count(),0);
  await a(main,"select").click();
  await a(main,"character-knight").click();
  await a(main,"launch").click();
  await q(main,"clock").waitFor({state:"visible"});
  await main.keyboard.down("a");await main.waitForTimeout(350);await main.keyboard.up("a");
  await a(main,"pause").click();await a(main,"save").click();
  await main.getByText(/进度已保存/).waitFor({state:"visible"});
  await a(main,"save-home").click();
  await onlyDb(main,ordinaryDb);
  const ordinary=await snapshot(ordinaryDb,"kv","run");
  assert.equal(ordinary.character,"knight");
  await main.close();

  let p=await page("/RogueLab/chapters-qa.html");
  await waitEnabled(p,"chapter-start");
  await onlyDb(p,campaignDb);
  assert.equal(await q(p,"chapter-continue").isDisabled(),true);
  assert.equal(await q(p,"chapter-map-forest").isEnabled(),true);
  for(const ch of ["cavern","garden","castle"])assert.equal(await q(p,"chapter-map-"+ch).isDisabled(),true);
  await q(p,"chapter-endless").click();
  assert.equal(await q(p,"chapter-start").isDisabled(),true);
  await q(p,"chapter-standard").click();
  assert.equal(await q(p,"chapter-start").isEnabled(),true);
  assert.equal(await q(p,"chapter-records").locator("li").count(),0);
  for(const [i,hero] of ["ranger","warrior","forest-luna","forest-meilu","forest-feiye"].entries()){
    if(i===2)await p.setViewportSize({width:390,height:844});
    if(i===3)await p.setViewportSize({width:1280,height:800});
    await q(p,"chapter-hero-"+hero).click();
    if(i)p.once("dialog",dialog=>dialog.accept());
    await q(p,"chapter-start").click();
    await waitText(p,"chapter-notice","从已认领");
    const initial=await snapshot(campaignDb,"chapters","campaign");
    assert.equal(initial.current.character,hero);
    assert.equal(initial.current.time,0);
    assert.equal(initial.current.wave.number,1);
    assert.equal(initial.progress.results.length,0);
    assert.equal(initial.current.environment.mapId,"forest");
    const actual=await playAndSave(p);
    assert.equal(actual.current.recordId,initial.current.recordId);
    assert.equal(actual.current.character,hero);
    assert.equal(actual.current.wave.number,1);
    assert.ok(actual.current.time>0);
    assert.ok(actual.current.player.x-initial.current.player.x>35);
    assert.equal(actual.progress.results.length,0);
    assert.deepEqual(await snapshot(ordinaryDb,"kv","run"),ordinary);
    report.cases.push({hero,map:"forest",wave:1,time:actual.current.time,dx:actual.current.player.x-initial.current.player.x,
      surface:await p.locator("#chapter-game canvas").evaluate(c=>[c.width,c.height]),cooldown:actual.current.player.cooldowns[0],actualQState:!!actual.current.forestedCombat?.luna?.q,realFresh:true});
    console.log("PASS actual start, movement and save",hero,actual.current.time);
    await q(p,"chapter-home").click();
    await waitEnabled(p,"chapter-start");
  }
  const fresh=await snapshot(campaignDb,"chapters","campaign");
  await p.close();
  p=await page("/RogueLab/chapters-qa.html");
  await waitEnabled(p,"chapter-continue");
  await onlyDb(p,campaignDb);
  await q(p,"chapter-continue").click();
  await waitText(p,"chapter-notice","从已认领");
  assert.deepEqual(await snapshot(campaignDb,"chapters","campaign"),fresh);
  assert.deepEqual(await snapshot(ordinaryDb,"kv","run"),ordinary);
  assert.deepEqual(report.scriptErrors,[]);
  report.actualReopen=true;report.passed=true;report.finalRole=fresh.current.character;
} catch(err) {
 report.error=String(err.stack??err);
 throw err;
} finally {
 await ctx.close();await browser.close();server.close();
 if(out)await writeFile(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}
