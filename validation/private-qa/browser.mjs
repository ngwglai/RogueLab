import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const dist=resolve(process.argv[2]??"");
const output=process.argv[3];
const executablePath=process.env.QA_CHROMIUM;
const port=Number(process.env.QA_PORT??4257);
assert.ok(output&&executablePath&&port>=1024&&port<65536,"pass build path and new receipt prefix + a local Chromium");
const H=x=>createHash("sha256").update(x).digest("hex");
const lock=JSON.parse(readFileSync(resolve(dist,"../reports/dist-sha.json"),"utf8"));
const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
assert.equal(lock.source,head);
const origin="http://127.0.0.1:"+port, path="/RogueLab/", base=origin+path;
function frozen(){
  for(const [name,sha] of Object.entries(lock.private))assert.equal(H(readFileSync(resolve(dist,name))),sha,name);
}
frozen();
const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--mode","private-qa","--base",path,"--outDir",dist,"--host","127.0.0.1","--port",""+port,"--strictPort"],
  {stdio:["ignore","pipe","pipe"]});
const serverLog=createWriteStream(output+".vite.log",{flags:"wx"});
server.stdout.pipe(serverLog,{end:false});
server.stderr.pipe(serverLog,{end:false});
const ordinaryKeys=["run","backup","forest-sample-run","forest-sample-backup","profile","settings","assets","cavern-qa-v1-run","cavern-qa-v1-backup"];
const privateKeys=["current","backup"];
const product="starfall-survivor", luna="roguelab-private-luna-qa-v1", cavern="roguelab-private-cavern-qa-v1";
const receipt={source:head,inputs:lock,base:path,sourceFixtures:"Cave explicit previous-wave UI fixtures; Luna and both release lanes start fresh by real UI. No state injection, no scripted invulnerability or wave manipulation outside the private Cavern menu.",
  cases:[],errors:[]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function poll(fn,message,ms=18000){
  const stop=Date.now()+ms;
  do{const value=await fn();if(value)return value;await sleep(65);}while(Date.now()<stop);
  throw new Error(message);
}
async function read(p,name,store,keys){
  return p.evaluate(({name,store,keys})=>new Promise((ok,no)=>{
    const req=indexedDB.open(name,1);
    req.onupgradeneeded=()=>req.transaction.abort();
    req.onerror=()=>no(req.error);
    req.onsuccess=()=>{
      const db=req.result,t=db.transaction(store,"readonly"),os=t.objectStore(store),result={};
      for(const key of keys){const r=os.get(key);r.onsuccess=()=>result[key]=r.result;}
      t.oncomplete=()=>{db.close();ok(result);};
      t.onabort=()=>{db.close();no(t.error);};
    };
  }),{name,store,keys});
}
function observe(){
  // Observe the original native call first, then copy scalar evidence. No input,
  // state, clock, save or engine implementation is replaced by this monitor.
  const log=globalThis.__qaAccept={rows:[],draw:{},problems:[]};
  const native=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
    const result=Reflect.apply(native,this,[source,...args]);
    if(source instanceof HTMLImageElement&&this.canvas.parentElement?.id==="game"&&this.globalAlpha>.1){
      const p=/\/(?:experimental-roles\/luna\/|cavern-qa\/enemies\/)([a-z_]+)\.webp(?:[?#]|$)/.exec(source.src)?.[1];
      if(p&&source.naturalWidth>2)log.draw[p]=(log.draw[p]??0)+1;
    }
    return result;
  };
  let hooked=false, last, time;
  function hook(P){
    if(hooked||!P?.Game?.prototype?.step)return;
    hooked=true;
    const real=P.Game.prototype.step;
    P.Game.prototype.step=function(...args){
      const result=Reflect.apply(real,this,args);
      try{
        const sc=this.scene?.getScene("expedition"), w=sc?.world, s=w?.s;
        if(!s||sc.paused||!sc.showWorld||!(s.cavernQa||s.character==="forest-luna")||(w===last&&s.time===time))return result;
        last=w;time=s.time;
        const lu=s.forestedCombat?.luna;
        log.rows.push({stamp:s.time,seed:s.seed,wave:s.wave.number,phase:s.phase,x:s.player.x,y:s.player.y,
          cd:[...s.player.cooldowns],hp:s.player.hp,
          q:lu?.q&&{...lu.q},r:lu?.r&&{at:lu.r.at,center:{...lu.r.center}},
          amp:lu?.ampUntil,
          fx:w.effects.filter(e=>e.kind.startsWith("luna")).map(e=>[e.kind,e.x,e.y]),
          bosses:s.enemies.filter(e=>e.bossOrdinal!==undefined).map(e=>({id:e.id,kind:e.kind,ordinal:e.bossOrdinal,twin:e.cavernTwin?.partner,shield:e.cavernBoss?.shield?.durability,queen:e.cavernQueen?.phase}))});
        if(log.rows.length>1000)log.rows.shift();
      }catch(e){log.problems.push(String(e));}
      return result;
    };
  }
  if(globalThis.Phaser)hook(globalThis.Phaser);
  if(!hooked)Object.defineProperty(globalThis,"Phaser",{configurable:true,get:()=>undefined,set(v){
    Object.defineProperty(globalThis,"Phaser",{value:v,writable:true,configurable:true});hook(v);
  }});
}
const market=id=>'[data-action="'+id+'"]';
const ready=async(p,file,selector)=>{await p.goto(base+file,{waitUntil:"domcontentloaded",timeout:55000});await p.locator(selector).waitFor({timeout:55000});};
const text=async(p,fragment)=>poll(()=>p.locator("#status").textContent().then(x=>x?.includes(fragment)&&x),fragment);
const watch=p=>p.evaluate(()=>globalThis.__qaAccept);
let browser,context;
try{
  await poll(async()=>{try{const r=await fetch(base,{signal:AbortSignal.timeout(1300)});return r.ok&&H(Buffer.from(await r.arrayBuffer()))===lock.private["index.html"];}catch{return false;}}, "local build identity",15000);
  for(const [name,sha] of Object.entries(lock.private)){
    const r=await fetch(base+name);
    assert.equal(r.status,200,name);
    assert.equal(H(Buffer.from(await r.arrayBuffer())),sha,name);
  }
  receipt.chromiumDigest=H(readFileSync(executablePath));
  browser=await chromium.launch({executablePath,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  receipt.chromium=browser.version();
  context=await browser.newContext({viewport:{width:1320,height:900}});
  await context.addInitScript(observe);
  const responses=new Set();
  const page=async()=>{
    const p=await context.newPage();
    p.on("pageerror",e=>receipt.errors.push(e.message));
    p.on("response",r=>{if(r.ok()&&/\/assets\/(?:experimental-roles|cavern-qa)\//.test(r.url()))responses.add(new URL(r.url()).pathname);});
    return p;
  };
  const ordinary=await page();
  await ready(ordinary,"",market("select"));
  await ordinary.locator(market("select")).click();
  assert.equal(await ordinary.locator(market("character-mage")).count(),1);
  assert.equal(await ordinary.locator(market("character-forest-luna")).count(),0);
  await ordinary.locator(market("launch")).click();
  await ordinary.locator("#clock").waitFor();
  await ordinary.keyboard.down("KeyD");await ordinary.waitForTimeout(260);await ordinary.keyboard.up("KeyD");
  await ordinary.locator(market("pause")).click();
  await ordinary.locator(market("save")).click();
  await ordinary.locator(market("save-home")).click();
  await ordinary.locator(market("forest-select")).click();
  assert.equal(await ordinary.locator('[data-action^="forest-character:"]').count(),2);
  await ordinary.locator(market("forest-character:ranger")).click();
  await ordinary.locator(market("forest-launch")).click();
  await ordinary.locator("#clock").waitFor();
  await ordinary.keyboard.press("KeyQ");
  await ordinary.locator(market("pause")).click();
  await ordinary.locator(market("save")).click();
  await ordinary.locator(market("save-home")).click();
  const protectedRuns=await read(ordinary,product,"kv",ordinaryKeys);
  for(const key of ordinaryKeys.slice(0,4))assert.ok(protectedRuns[key],key);
  assert.ok(!protectedRuns.run.ruleset&&protectedRuns["forest-sample-run"].ruleset==="forest-sample-v1");
  assert.equal(responses.size,0,"ordinary and Forest startup must never request private art");
  assert.equal((await ordinary.evaluate(()=>indexedDB.databases())).some(x=>x.name.startsWith("roguelab-private-")),false);
  receipt.cases.push({lane:"ordinary + two-role forest",roles:[protectedRuns.run.character,protectedRuns["forest-sample-run"].character],productSlots:4,privateRequests:0});
  await ordinary.close();

  let lp=await page();
  await ready(lp,"luna-qa.html","#new:enabled");
  await lp.locator("#new").click();
  await text(lp,"全新露娜验收对局");
  await poll(async()=> (await watch(lp)).draw.base,"Luna actual base art drawn");
  const box=await lp.locator("#game canvas").boundingBox();assert.ok(box);
  await lp.keyboard.down("KeyD");await lp.waitForTimeout(290);await lp.keyboard.up("KeyD");
  await lp.mouse.move(box.x+box.width*.80,box.y+box.height*.50);
  await lp.keyboard.press("KeyQ");
  const firstQ=await poll(async()=> (await watch(lp)).rows.find(x=>x.q),"Luna Q charge");
  await lp.mouse.move(box.x+box.width*.50,box.y+box.height*.15);
  await lp.keyboard.press("KeyE");
  const steered=await poll(async()=> (await watch(lp)).rows.find(x=>x.q&&Math.abs(Math.sin(x.q.angle-firstQ.q.angle))>.55),"Luna Q actual corrected angle");
  await poll(async()=> (await watch(lp)).rows.some(x=>x.fx.some(f=>f[0]==="lunaFocus")),"Luna Q actual release FX");
  await lp.mouse.move(box.x+box.width*.66,box.y+box.height*.42);
  await lp.keyboard.press("KeyR");
  const lockRow=await poll(async()=> (await watch(lp)).rows.find(x=>x.r),"Luna R actual lock");
  await lp.mouse.move(box.x+box.width*.25,box.y+box.height*.2);
  const impact=await poll(async()=> (await watch(lp)).rows.find(x=>x.fx.some(f=>f[0]==="lunaImpact")),"Luna R actual impact");
  const landed=impact.fx.find(f=>f[0]==="lunaImpact");
  assert.deepEqual(landed.slice(1),[lockRow.r.center.x,lockRow.r.center.y]);
  const lseen=await watch(lp);
  assert.ok(lseen.draw.base&&lseen.draw.prepare&&lseen.draw.release&&lseen.problems.length===0,JSON.stringify(lseen.draw));
  assert.ok(lseen.rows.some(x=>x.amp>x.stamp)&&steered.x!==1800);
  await lp.locator("#save").click();await text(lp,"已保存露娜验收档");
  const l1=await read(lp,luna,"runs",privateKeys);
  await lp.locator("#pause").click();await lp.waitForTimeout(300);
  await lp.locator("#save").click();await text(lp,"已保存露娜验收档");
  const l2=await read(lp,luna,"runs",privateKeys);
  assert.deepEqual(l2.backup,l1.current);
  assert.ok(l2.current.time>l1.current.time&&l2.current.character==="forest-luna"&&l2.current.cavernQa===undefined);
  await lp.close();lp=await page();
  await ready(lp,"luna-qa.html","#load:enabled");await lp.locator("#load").click();
  await text(lp,"露娜验收当前档");
  const resume=await poll(async()=> (await watch(lp)).rows.find(x=>x.seed===l2.current.seed&&x.stamp>=l2.current.time),"Luna native new-tab continue");
  assert.deepEqual(await read(lp,product,"kv",ordinaryKeys),protectedRuns);
  receipt.cases.push({lane:"fresh Luna",seed:l2.current.seed,realX:steered.x,qAngle:[firstQ.q.angle,steered.q.angle],eAmplify:true,lockedR:lockRow.r.center,landedAt:impact.stamp,nativeDraw:lseen.draw,restoredStamp:resume.stamp,backup:true});
  await lp.close();

  let cp=await page();
  await ready(cp,"cavern-qa.html",'[data-wave="0"]:enabled');
  const summaries=[];
  for(const [wave,ids] of [[5,["titan"]],[10,["alice"]],[15,["narlie","noya"]],[20,["crystalQueen"]]]){
    await cp.locator('[data-wave="'+wave+'"]').click();
    await text(cp,"第 "+wave+" 波");
    const live=await poll(async()=> (await watch(cp)).rows.find(x=>x.wave===wave&&ids.every(id=>x.bosses.some(e=>e.kind===id))),"Cavern real World spawns "+ids.join("+"));
    await cp.locator("#save").click();await text(cp,"已保存隔离档");
    const current=await read(cp,cavern,"runs",privateKeys);
    assert.ok(current.current.cavernQa===1&&current.current.wave.number===wave&&!current.current.ruleset);
    const actual=current.current.enemies.filter(e=>e.bossOrdinal===wave/5).map(e=>e.kind).sort();
    assert.deepEqual(actual,[...ids].sort());
    if(summaries.length)assert.equal(current.backup.wave.number,summaries.at(-1).wave);
    summaries.push({wave,ids:actual,firstStamp:live.stamp,source:"explicit previous-wave QA fixture → real World wave advance"});
  }
  const cavDraw=(await watch(cp)).draw,c2=await read(cp,cavern,"runs",privateKeys);
  assert.deepEqual(await read(cp,luna,"runs",privateKeys),l2);
  await cp.close();cp=await page();
  await ready(cp,"cavern-qa.html","#load:enabled");await cp.locator("#load").click();
  await text(cp,"独立当前档");await text(cp,"第 20 波");
  await cp.locator("#backup").click();await text(cp,"独立备份");await text(cp,"第 15 波");
  assert.deepEqual(await read(cp,cavern,"runs",privateKeys),c2);
  assert.deepEqual(await read(cp,product,"kv",ordinaryKeys),protectedRuns);
  assert.deepEqual(await read(cp,luna,"runs",privateKeys),l2);
  assert.deepEqual(receipt.errors,[]);
  receipt.cases.push({lane:"cavern",waves:summaries,actualDraws:cavDraw,currentAndBackupReopen:true,productAndLunaUnchanged:true,privateRequests:[...responses]});
  await cp.close();
  frozen();
  receipt.passed=true;
} catch(error) {
  receipt.failure=String(error);
  throw error;
} finally {
  if(context)await context.close();
  if(browser)await browser.close();
  server.kill("SIGTERM");
  serverLog.end();
  writeFileSync(output+".json",JSON.stringify(receipt,null,2)+"\n",{flag:"wx"});
}
