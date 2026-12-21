import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile, realpath, writeFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const [dist,route,receipt,mode]=process.argv.slice(2);
const replay=mode==="native-checkpoint";assert.ok(mode===undefined||replay);
assert.ok(dist&&route&&receipt,"usage: node tools/qa-forest-card-browser.mjs DIST ROUTE_JSON RECEIPT");
const root=await realpath(dist),source=JSON.parse(await readFile(route,"utf8")),plan=source.archive;
assert.ok(plan.noInjectedLootOrState && Number.isSafeInteger(plan.seed) && plan.card);
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".mp3":"audio/mpeg"};
const report={plan,scope:replay
  ?"real /RogueLab/ continue from an unedited, naturally earned, unchosen native World checkpoint in an empty test profile; not browser play from zero"
  :"actual deployed-style /RogueLab/ entry, clean temporary profile; fixed normal new-run seed and only mouse/keyboard actions, no injected save, loot, player state or physics",
  errors:[],phases:[]};
const hash=x=>createHash("sha256").update(x).digest("hex");
const index=await readFile(resolve(root,"index.html"),"utf8");
const entry=index.match(/<script[^>]+src="\.\/([^"]+)"/)?.[1];
assert.ok(entry);
report.artifacts={index:hash(index),entry,entrySha256:hash(await readFile(resolve(root,entry)))};
const server=createServer(async(req,res)=>{
  try{
    if(req.method!=="GET")throw Error("GET only");
    const path=new URL(req.url,"http://127.0.0.1").pathname;
    if(!path.startsWith("/RogueLab/"))throw Error("mount");
    const rel=decodeURIComponent(path.slice("/RogueLab/".length))||"index.html";
    const file=await realpath(resolve(root,rel));
    if(!file.startsWith(root+sep))throw Error("scope");
    res.writeHead(200,{"Content-Type":types[extname(file)]||"application/octet-stream"});
    res.end(await readFile(file));
  }catch{res.writeHead(404).end();}
});
let browser,ctx;
const cleanup=async()=>{
  if(ctx)await ctx.close();
  if(browser)await browser.close();
  if(server.listening)await new Promise(done=>server.close(done));
};
const act=(p,k)=>p.locator('[data-action="'+k+'"]');
const waitUi=async(p,k)=>act(p,k).waitFor({state:"visible",timeout:26000});
const latest=p=>p.evaluate(()=>window.__forestCardProbe);
const store=p=>p.evaluate(async()=>{
  const db=await new Promise((done,fail)=>{const r=indexedDB.open("roguelab-starfall");r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error);});
  const keys=["run","backup","forest-sample-run","forest-sample-backup"];
  try{return Object.fromEntries(await Promise.all(keys.map(key=>new Promise((done,fail)=>{
    const r=db.transaction("kv","readonly").objectStore("kv").get(key);
    r.onsuccess=()=>done([key,r.result]);r.onerror=()=>fail(r.error);
  }))));}finally{db.close();}
});
try{
  await new Promise((done,fail)=>server.once("error",fail).listen(0,"127.0.0.1",done));
  const base="http://127.0.0.1:"+server.address().port+"/RogueLab/";
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  report.browser=browser.version();
  ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
  ctx.setDefaultTimeout(16000);
  await ctx.route("**/*",request=>request.request().url().startsWith(base)?request.continue():request.abort());
  await ctx.addInitScript(({seed})=>{
    const seen=new WeakSet();
    function install(){
      const proto=globalThis.Phaser?.Game?.prototype;
      if(!proto||seen.has(proto)){if(!proto)requestAnimationFrame(install);return;}
      seen.add(proto);
      const original=proto.step;
      if(typeof original!=="function")return;
      proto.step=function(...args){
        const result=Reflect.apply(original,this,args);
        const world=this.scene?.keys?.expedition?.world,s=world?.s;
        if(s?.ruleset==="forest-sample-v1"&&s.journey){
          const p=s.player,d=s.rewardDrops?.find(d=>d.kind==="positive");
          const target=s.enemies.filter(e=>e.hp>0&&!e.forestTarget).map(e=>({x:e.x,y:e.y,id:e.id,d:Math.hypot(p.x-e.x,p.y-e.y)})).sort((a,b)=>a.d-b.d)[0];
          window.__forestCardProbe={id:s.recordId,seed:s.seed,seconds:s.time,wave:s.wave.number,level:p.level,
            p:{x:p.x,y:p.y},drop:d?{x:d.x,y:d.y}:null,phase:s.phase,kills:s.stats.kills,cards:[...s.choices],
            earned:s.deck.earned.positive,source:s.journey.growth.offers?.source,
            qCasts:s.journey.growth.qCasts,cd:p.cooldowns[0],skillDamage:s.stats.bySource["lief:q"]||0,
            dashCd:p.dashCd,dashDamage:s.stats.bySource.star_dash||0,target,
            groundColours:document.querySelector("#game canvas")?.width??0};
        }
        return result;
      };
    }
    install();
    document.addEventListener("click",e=>{
      if(!(e.target instanceof Element)||!e.target.closest('[data-action="forest-launch"]'))return;
      const now=Date.now;
      const value=Math.floor(now()/4294967296)*4294967296+seed;
      Date.now=()=>value;
      setTimeout(()=>{Date.now=now;},0);
    },true);
  },{seed:plan.seed});
  let page=await ctx.newPage();
  const diagnostics=p=>p.on("pageerror",err=>report.errors.push(err.message));
  diagnostics(page);
  await page.goto(base,{waitUntil:"commit"});
  await waitUi(page,"select");
  await act(page,"select").click();await act(page,"character-knight").click();await act(page,"launch").click();
  await waitUi(page,"pause");await act(page,"pause").click();await act(page,"save-home").click();
  await waitUi(page,"continue");
  const ordinary=await store(page);
  assert.equal(ordinary.run.character,"knight");assert.equal(ordinary["forest-sample-run"],undefined);
  report.phases.push({ordinarySaved:true});
  let started,opened;
  if(replay){
    const native=source.preChoice;
    assert.equal(native.seed,plan.seed);
    assert.equal(native.phase,"upgrade");
    assert.equal(native.journey.growth.offers.source,"drop");
    assert.equal(native.deck.earned.positive,1);
    assert.equal(native.player.upgrades[plan.card],undefined);
    assert.deepEqual(native.choices,plan.choices);
    assert.ok(native.stats.kills>0 && native.time>0);
    report.nativeCheckpointSha256=hash(JSON.stringify(native));
    await page.evaluate(async snapshot=>{
      const db=await new Promise((done,fail)=>{
        const r=indexedDB.open("roguelab-starfall");r.onupgradeneeded=()=>r.transaction.abort();
        r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error);
      });
      try{await new Promise((done,fail)=>{
        const write=db.transaction("kv","readwrite"),os=write.objectStore("kv");
        write.oncomplete=done;write.onerror=()=>fail(write.error);
        // Deliberately reject anything except the clean test sample slot.
        const probe=os.get("forest-sample-run");
        probe.onsuccess=()=>probe.result===undefined?os.put(snapshot,"forest-sample-run"):write.abort();
        write.onabort=()=>fail(Error("sample slot is not empty"));
      });}finally{db.close();}
    },native);
    const replacement=await ctx.newPage();diagnostics(replacement);await page.close();page=replacement;
    await page.goto(base,{waitUntil:"commit"});await waitUi(page,"forest-continue");
    await act(page,"forest-continue").click();
    await act(page,"upgrade-"+plan.card).waitFor({state:"visible",timeout:20000});
    await page.waitForFunction(()=>window.__forestCardProbe?.phase==="upgrade");
    opened=await latest(page);
    started=opened;
    assert.deepEqual(opened.cards,plan.choices);
    assert.equal(opened.seconds,native.time);
    report.phases.push({nativeCheckpointResumed:{seconds:opened.seconds,qCasts:opened.qCasts,kills:opened.kills,earned:opened.earned}});
  }else{
  await act(page,"forest-select").click();await act(page,"forest-character:ranger").click();await act(page,"forest-launch").click();
  await waitUi(page,"pause");
  await page.waitForFunction(()=>window.__forestCardProbe?.seconds>0,null,{timeout:15000});
  started=await latest(page);
  assert.equal(started.seed,plan.seed);assert.equal(started.wave,1);assert.equal(started.earned,0);
  report.phases.push({fresh:started});
  await page.waitForFunction(()=>window.__forestCardProbe?.drop||window.__forestCardProbe?.phase==="upgrade"||
    window.__forestCardProbe?.seconds>21,null,{timeout:28000});
  const found=await latest(page);
  report.phases.push({found});
  const held=new Set();
  for(let i=0;i<50;i++){
    const a=await latest(page);
    if(a.phase==="upgrade"||a.seconds>24)break;
    assert.ok(a.drop,"natural reward is missing");
    const dx=a.drop.x-a.p.x,dy=a.drop.y-a.p.y;
    const keys=new Set([Math.abs(dx)>17?(dx>0?"d":"a"):"",Math.abs(dy)>17?(dy>0?"s":"w"):""].filter(Boolean));
    for(const key of held)if(!keys.has(key)){await page.keyboard.up(key);held.delete(key);}
    for(const key of keys)if(!held.has(key)){await page.keyboard.down(key);held.add(key);}
    await page.waitForTimeout(8*1000/60);
  }
  for(const key of held)await page.keyboard.up(key);
  opened=await latest(page);
  }
  report.phases.push({opened});
  assert.equal(opened.phase,"upgrade");assert.equal(opened.source,"drop");
  assert.equal(opened.earned,1);assert.ok(opened.kills>0);
  assert.ok(opened.cards.includes(plan.card));
  await act(page,"upgrade-"+plan.card).click();
  await waitUi(page,"pause");
  if(plan.card==="star_dash"){
    let uses=0;
    for(let i=0;i<62;i++){
      const a=await latest(page);
      if(a.dashDamage>0){report.phases.push({actualCardDamage:a.dashDamage,worldSeconds:a.seconds,dashes:uses});break;}
      if(a.target){
        const dx=a.target.x-a.p.x,dy=a.target.y-a.p.y;
        if(a.target.d<235 && a.dashCd<=0 && uses<3){
          const canvas=page.locator("#game canvas");
          const box=await canvas.boundingBox();
          if(box){
            await page.mouse.move(box.x+box.width/2+dx,box.y+box.height/2+dy);
            await page.keyboard.press("Space");uses++;
          }
        } else if(a.target.d>145) {
          const keys=[Math.abs(dx)>23?(dx>0?"d":"a"):"",Math.abs(dy)>23?(dy>0?"s":"w"):""].filter(Boolean);
          for(const k of keys)await page.keyboard.down(k);
          await page.waitForTimeout(120);
          for(const k of keys)await page.keyboard.up(k);
        }
      }
      await page.waitForTimeout(70);
    }
    assert.ok((await latest(page)).dashDamage>0,"no real browser Star Dash contact");
  }
  await page.keyboard.press("q");
  await page.waitForFunction(()=>window.__forestCardProbe?.qCasts===1);
  await act(page,"pause").click();await act(page,"save-home").click();
  await waitUi(page,"forest-continue");
  const saved=await store(page), forest=saved["forest-sample-run"];
  assert.equal(forest.recordId,started.id);
  assert.equal(forest.player.upgrades[plan.card],1);
  assert.equal(forest.journey.growth.qCasts,1);
  if(plan.card==="echo_q")assert.equal(forest.journey.growth.cooldownCards.echoCasts,1);
  if(plan.card==="final_overture")assert.equal(forest.journey.growth.cooldownCards.overtureCasts,1);
  assert.equal(forest.deck.earned.positive,1);
  assert.deepEqual(saved.run,ordinary.run);
  assert.deepEqual(saved.backup,ordinary.backup);
  report.phases.push({saved:{id:forest.recordId,card:plan.card,time:forest.time,qCasts:forest.journey.growth.qCasts,
    cooldowns:forest.player.cooldowns,ledger:forest.journey.growth.cooldownCards}});
  const newPage=await ctx.newPage();diagnostics(newPage);await page.close();page=newPage;
  await page.goto(base,{waitUntil:"commit"});await waitUi(page,"forest-continue");
  await act(page,"forest-continue").click();await waitUi(page,"pause");
  await page.waitForFunction((id)=>window.__forestCardProbe?.id===id,forest.recordId);
  const resumed=await latest(page);
  assert.equal(resumed.id,forest.recordId);assert.ok(resumed.seconds>=forest.time);
  const reopened=await store(page);
  assert.deepEqual(reopened["forest-sample-run"],forest);
  assert.deepEqual(reopened.run,ordinary.run);
  assert.deepEqual(reopened.backup,ordinary.backup);
  assert.deepEqual(report.errors,[]);
  report.resumed={seconds:resumed.seconds,qCasts:resumed.qCasts,cardOwned:true,ordinaryAndBackupUnchanged:true};
  report.passed=true;
  console.log(JSON.stringify({passed:true,seed:plan.seed,card:plan.card,draw:opened.seconds,kills:opened.kills,
    ordinaryAndBackupUnchanged:true,browser:report.browser}));
}catch(e){
  report.error=String(e.stack??e);
  throw e;
}finally{
  await cleanup();
  await writeFile(receipt,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}
