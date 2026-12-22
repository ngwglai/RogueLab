// Run against two complete-release / complete-preview Pages builds mounted within
// one loopback origin. The 40 configurations use only visible game controls.
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin=process.env.ROGUELAB_V04_ORIGIN??"http://127.0.0.1:18941";
const preview=process.env.ROGUELAB_V04_PREVIEW??"/preview-pages/";
const release=process.env.ROGUELAB_V04_RELEASE??"/release-pages/";
const evidence=process.env.ROGUELAB_V04_EVIDENCE??"../evidence";
const full=process.argv.includes("--matrix");
const dbs={preview:"roguelab-four-chapters-04-rooms-v1-preview",release:"roguelab-four-chapters-04-rooms-v1"};
const heroes=["ranger","warrior","forest-luna","forest-feiye","forest-meilu"];
const maps=["forest","cavern","garden","castle"];
const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{channel:"chromium"}),
  headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--no-zygote","--mute-audio"],
});
await mkdir(evidence,{recursive:true});
const outputs=[],errors=[],confirms=new WeakMap(),touches=new WeakMap();
const action=(p,id)=>p.locator('[data-battle-action="'+id+'"]');
const paused=(p,id)=>p.locator('[data-battle-pause-action="'+id+'"]');
const named=(p,name)=>p.getByRole("button",{name,exact:true});
const click=async(p,b)=>{await (touches.get(p.context())?b.tap():b.click());};
const homeReady=p=>named(p,"开始冒险").waitFor({state:"visible",timeout:35000});
const shopReady=p=>action(p,"shop").and(p.locator(":enabled")).waitFor({state:"visible",timeout:20000});
async function ctx(width,height,touch=false){
  const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,serviceWorkers:"block"});
  touches.set(c,touch);
  await c.route("**/*",r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());
  return c;
}
const Q=(p,id)=>p.locator("#"+id), ready=(p,id)=>p.locator("#"+id+":enabled").waitFor({state:"visible",timeout:35000});
async function page(c){
  const p=await c.newPage();
  p.on("pageerror",e=>errors.push(String(e)));
  p.on("dialog",d=>confirms.get(p)===false?d.dismiss():d.accept());
  return p;
}
async function load(p,path){
  await p.goto(origin+path,{waitUntil:"domcontentloaded",timeout:30000});
  await p.waitForURL("**/chapters/chapters-qa.html");
  await homeReady(p);
}
async function read(p,edition){
  return p.evaluate(async db=>{
    if(!(await indexedDB.databases()).some(rec=>rec.name===db))return;
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(db);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const d=req.result, tx=d.transaction("chapters","readonly"),store=tx.objectStore("chapters");
        const campaign=store.get("campaign"),forest=store.get("forest-continuation-v1");
        tx.oncomplete=()=>{const out={campaign:campaign.result,forest:forest.result};d.close();resolve(out);};
        tx.onerror=()=>reject(tx.error);
      };
    });
  },dbs[edition]);
}
async function shot(c,p,name){
  const cdp=await c.newCDPSession(p);
  try{
    const out=await Promise.race([cdp.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false,fromSurface:true}),
      new Promise((_,no)=>setTimeout(()=>no(Error("screenshot timeout "+name)),10000).unref())]);
    await writeFile(evidence+"/"+name+".png",Buffer.from(out.data,"base64"));
  }finally{await cdp.detach();}
}
async function start(p,map,hero,mode){
  await homeReady(p);
  await click(p,named(p,"开始冒险"));
  await click(p,Q(p,"chapter-"+mode));
  await click(p,Q(p,"chapter-map-"+map));
  await click(p,named(p,"选择角色"));
  await click(p,Q(p,"chapter-hero-"+hero));
  await click(p,Q(p,"chapter-start"));
  await Q(p,"chapter-play").waitFor({state:"visible",timeout:35000});
}
async function unseal(p,touch=false){
  const a=p.locator("#chapter-choice dialog[open] [data-card-id]:not([data-card-id=star_cut]) .cp-choice-button:enabled").first();
  await a.waitFor({state:"visible",timeout:14000});
  await click(p,a);
  await shopReady(p);
}
async function home(p){
  await click(p,action(p,"pause"));
  await click(p,paused(p,"home"));
  await homeReady(p);
}
async function abandon(p){
  await click(p,action(p,"pause"));
  await click(p,paused(p,"abandon"));
  await click(p,Q(p,"chapter-abandon"));
}
async function pack(p,name){
  return p.evaluate(kind=>{
    const box=e=>{const r=e?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height];};
    const data={
      physical:[innerWidth,innerHeight,window.visualViewport?.width,window.visualViewport?.height],
      surface:box(document.querySelector("dialog[open].cp-surface")),
      card:[...document.querySelectorAll("#chapter-choice .cp-card")].map(e=>({
        id:e.dataset.cardId,tone:e.dataset.cardTone,rect:box(e),pick:box(e.querySelector(".cp-choice-button")),reroll:box(e.querySelector(".cp-reroll")),
        art:box(e.querySelector(".cp-art")),crest:box(e.querySelector(".cp-insignia")),name:box(e.querySelector(".cp-card-name")),
        artClip:getComputedStyle(e.querySelector(".cp-art")).overflowY,
      })),
      shopTabs:[...document.querySelectorAll(".cp-shop-tab")].map(e=>({label:e.textContent,rect:box(e)})),
      inside:document.querySelector("#cp-shop-body")?.scrollTop,
      active:document.activeElement?.id, text:document.querySelector("dialog[open].cp-surface")?.innerText,
      page:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
    };
    return {kind,...data};
  },name);
}
async function releaseGate(p){
  await click(p,named(p,"开始冒险"));
  await Q(p,"chapter-map-forest").waitFor();
  await click(p,Q(p,"chapter-standard"));
  for(const map of ["cavern","garden","castle"])
    assert.equal(await Q(p,"chapter-map-"+map).isDisabled(),true,"release "+map+" locked");
  await click(p,Q(p,"chapter-endless")); // Browsing a locked mode remains allowed.
  assert.equal(await named(p,"选择角色").isDisabled(),true);
  for(const map of maps)assert.equal(await Q(p,"chapter-map-"+map).isDisabled(),true,"release endless "+map+" locked");
  await click(p,Q(p,"chapter-standard"));
  assert.equal(await Q(p,"chapter-map-forest").isDisabled(),false);
  await click(p,named(p,"返回"));
  await homeReady(p);
}
async function smoke(width,height){
  const c=await ctx(width,height,width<900),p=await page(c),touch=width<900,tag=width+"x"+height;
  try{
    await load(p,preview);
    await click(p,named(p,"开始冒险"));
    assert.equal(await Q(p,"chapter-map-castle").isDisabled(),false);
    await click(p,named(p,"返回"));
    await click(p,named(p,"星轨天赋"));
    const atlas=Q(p,"cp-atlas-graph");
    await atlas.waitFor({state:"visible"});
    assert.equal(await p.locator(".cp-atlas-node-hit").count(),27);
    assert.equal(await p.locator(".cp-atlas-edges [data-edge]").count(),9);
    await Q(p,"cp-atlas-zoom-in").click();
    await Q(p,"cp-atlas-tab-guardian").click();
    assert.equal(await p.locator(".cp-atlas-edges [data-edge]").count(),6);
    await Q(p,"cp-node-arsenalSlots").click();
    assert.match(await Q(p,"cp-atlas-detail").innerText(),/已满|满级/);
    assert.equal(await Q(p,"chapter-talent-arsenalSlots").isDisabled(),true);
    if(!touch)await shot(c,p,"C-v04-atlas-"+tag);
    await click(p,named(p,"返回"));
    await start(p,"forest","ranger","standard");
    const initial=(await read(p,"preview")).campaign.current;
    assert.equal(initial.journey.gold,325);
    await p.locator(".cp-draw[open]").waitFor();
    const measure=await pack(p,"draw-"+tag);
    for(const card of measure.card){
      assert.ok(card.pick[3]>=43&&card.reroll[3]>=43,"44px card controls");
      assert.ok(card.pick[1]>=0&&card.reroll[1]+card.reroll[3]<=height,"card picks and redraws inside short viewport "+tag);
      if(touch){
        const [,artY,,artH]=card.art,[,crestY,crestW,crestH]=card.crest,[,nameY]=card.name;
        assert.equal(card.artClip,"clip");
        assert.ok(crestW>=38&&crestW<=56&&Math.abs(crestW-crestH)<.5,"crest has its own square");
        assert.ok(crestY>=artY&&crestY+crestH<=artY+artH&&artY+artH<=nameY-1,"art never enters the title");
      }
    }
    outputs.push(measure);await shot(c,p,"C-v04-draw-"+tag);
    const redrawBefore=await p.locator("[data-card-id]").evaluateAll(rows=>rows.map(row=>row.dataset.cardId));
    const reroll=Q(p,"chapter-draw-reroll-0");
    if(touch)await reroll.tap();else await reroll.click();
    await p.waitForFunction(()=>document.querySelector("#chapter-draw-reroll-0")?.disabled===true);
    const redrawAfter=await p.locator("[data-card-id]").evaluateAll(rows=>rows.map(row=>row.dataset.cardId));
    assert.notEqual(redrawAfter[0],redrawBefore[0]);assert.deepEqual(redrawAfter.slice(1),redrawBefore.slice(1));
    const opened=(await read(p,"preview")).campaign;
    assert.equal(opened.current.journey.gold,325);assert.deepEqual(opened.current.journey.rerolled,[0]);
    if(!touch){
      await p.keyboard.press("Escape");
      assert.equal(await p.locator(".cp-draw[open]").count(),1);
      const idx=redrawAfter.findIndex(x=>x!=="star_cut");
      await p.keyboard.press("Digit"+(idx+1));await shopReady(p);
    }else await unseal(p,true);
    await click(p,action(p,"shop"));
    await p.locator(".cp-shop[open]").waitFor();
    const timing=await Q(p,"chapter-runtime").innerText();
    await p.waitForTimeout(1130);
    assert.equal(await Q(p,"chapter-runtime").innerText(),timing,"visible world continues during shop");
    const balance0=Number(await p.locator(".cp-shop-cash").getAttribute("data-balance"));
    const buy=Q(p,"chapter-forge-pick-0");
    await buy.scrollIntoViewIfNeeded();
    if(touch)await buy.tap();else await buy.click();
    await p.locator(".cp-shop-receipt").filter({hasText:"已存档"}).waitFor();
    const purchased=(await read(p,"preview")).campaign;
    assert.equal(purchased.current.journey.rolls,1);
    const balance1=purchased.current.journey.gold;
    assert.ok(balance1<=balance0);assert.equal(Number(await p.locator(".cp-shop-cash").getAttribute("data-balance")),balance1);
    assert.equal(await Q(p,"cp-shop-tab-forge").getAttribute("aria-selected"),"true");
    const wallet=(await pack(p,"shop-"+tag));
    for(const tab of wallet.shopTabs)assert.ok(tab.rect[3]>=43);
    outputs.push(wallet);await shot(c,p,"C-v04-shop-"+tag);
    await Q(p,"cp-shop-tab-class").click();
    assert.equal(await Q(p,"cp-shop-tab-class").getAttribute("aria-selected"),"true");
    await Q(p,"cp-shop-close").click();
    assert.equal(await p.locator(".cp-shop[open]").count(),0);
    await home(p);await ready(p,"chapter-continue");await Q(p,"chapter-continue").click();
    await Q(p,"chapter-play").waitFor({state:"visible"});
    const resumed=(await read(p,"preview")).campaign;
    assert.equal(resumed.current.recordId,initial.recordId);
    assert.equal(resumed.current.journey.rolls,1);
    assert.equal(resumed.current.journey.gold,balance1);
    const formal=await page(c);
    await load(formal,release);
    await releaseGate(formal);
    assert.equal((await read(formal,"release"))?.campaign,undefined);
    const stillPreview=(await read(formal,"preview")).campaign;
    assert.deepEqual(stillPreview,resumed);
    await start(formal,"forest","ranger","standard");
    const formalRun=(await read(formal,"release")).campaign.current;
    assert.equal(formalRun.journey.gold,150);assert.deepEqual(formalRun.journey.ranks,{});
    assert.equal((await read(formal,"preview")).campaign.current.recordId,initial.recordId);
    await home(formal);
    await start(formal,"forest","ranger","standard");
    const prior=(await read(formal,"release")).campaign;
    assert.equal(prior.backup.recordId,formalRun.recordId);
    confirms.set(formal,false);
    await abandon(formal); // Cancel is a genuine native dialog action.
    assert.equal((await read(formal,"release")).campaign.revision,prior.revision);
    confirms.delete(formal);
    await click(formal,Q(formal,"chapter-abandon"));
    await homeReady(formal);
    const removed=(await read(formal,"release")).campaign;
    assert.equal(removed.current,undefined);
    assert.equal(removed.backup.recordId,formalRun.recordId);
    assert.deepEqual(removed.progress,prior.progress);
    assert.equal(await Q(formal,"chapter-continue").isDisabled(),true);
    await click(formal,named(formal,"远征记录"));
    await Q(formal,"chapter-restore").click();
    await Q(formal,"chapter-play").waitFor({state:"visible"});
    const restored=(await read(formal,"release")).campaign;
    assert.equal(restored.current.recordId,formalRun.recordId);
    assert.notEqual(restored.current.recordId,prior.current.recordId);
    outputs.push({kind:"same-origin-isolation-"+tag,preview:initial.recordId,release:formalRun.recordId,
      actualForge:balance0-balance1,reroll:opened.current.journey.rerolled,abandon:prior.current.recordId,
      oldBackupResumed:restored.current.recordId});
  }finally{await c.close();}
}
async function matrix(){
  const c=await ctx(1024,768),p=await page(c);
  try{
    await load(p,preview);
    const original=(await read(p,"preview"))?.campaign;
    assert.equal(original,undefined);
    for(const map of maps) for(const mode of ["standard","endless"]) for(const hero of heroes){
      await start(p,map,hero,mode);
      const launched=(await read(p,"preview")).campaign;
      const r=launched.current;
      assert.equal(r.character,hero);assert.equal(r.mode,mode);assert.equal(r.environment.mapId,map);
      assert.equal(r.journey.gold,325);assert.equal(r.player.shield,24);assert.equal(r.revival.remaining,1);
      assert.equal(Object.keys(r.journey.ranks).length,27);
      assert.equal(Object.values(r.journey.ranks).reduce((sum,v)=>sum+v,0),79);
      assert.equal(r.journey.growth.offers.source,"talent");
      assert.equal(Object.values(r.player.weapons)[0],2);
      assert.equal(launched.progress.results.length,0,"dev preview cannot invent a star");
      await unseal(p);
      await home(p);
      const saved=(await read(p,"preview")).campaign;
      assert.equal(saved.current.recordId,r.recordId);
      assert.ok(saved.revision>launched.revision);
      assert.notEqual(saved.current.journey.growth.offers?.source,"talent");
      await Q(p,"chapter-continue").click();
      await Q(p,"chapter-play").waitFor({state:"visible"});
      await shopReady(p);
      assert.match(await Q(p,"chapter-runtime").innerText(),/第 1 波/);
      await home(p);
      const verified=(await read(p,"preview")).campaign;
      assert.equal(verified.current.recordId,r.recordId);
      assert.ok(verified.revision>saved.revision);
      outputs.push({kind:"matrix",map,mode,hero,id:r.recordId,revisions:[launched.revision,saved.revision,verified.revision]});
      console.log("PASS",map,mode,hero,verified.revision);
    }
    assert.equal(outputs.filter(row=>row.kind==="matrix").length,40);
  }finally{await c.close();}
}

async function outcomes(file){
  const earned=JSON.parse(await readFile(file,"utf8"));
  for(const label of ["win","loss"]){
    const c=await ctx(1366,768),p=await page(c);
    try{
      // Exact pre-terminal checkpoints validated by the canonical codec. No
      // replacement of browser World or reward functions, all final effects
      // are triggered by the normal live continue button.
      await p.goto(origin+"/qa-witness-empty.html");
      await p.evaluate(({db,raw})=>new Promise((ok,no)=>{
        const req=indexedDB.open(db,1);
        req.onupgradeneeded=()=>req.result.createObjectStore("chapters");
        req.onerror=()=>no(req.error);
        req.onsuccess=()=>{
          const d=req.result,tx=d.transaction("chapters","readwrite"),store=tx.objectStore("chapters");
          for(const [k,v] of Object.entries(raw))store.put(v,k);
          tx.oncomplete=()=>{d.close();ok();};tx.onerror=()=>no(tx.error);
        };
      }),{db:dbs.release,raw:earned[label]});
      await load(p,release);await ready(p,"chapter-continue");await Q(p,"chapter-continue").click();
      const terminalDialog=p.locator(".cp-result[open]");
      if(label==="loss"&&earned[label].campaign.current.phase==="dying"){
        const decline=named(p,"结束远征");
        // A true no-revive checkpoint may complete without offering a decision.
        await terminalDialog.or(decline).first().waitFor({state:"visible",timeout:35000});
        if(!await terminalDialog.isVisible()) await click(p,decline);
      }
      await terminalDialog.waitFor({timeout:35000});
      const value=await read(p,"release");
      const result=value.campaign.progress.results[0],receipt=value.forest.standard[0];
      assert.equal(value.campaign.progress.results.length,1);
      assert.equal(value.forest.standard.length,1);
      assert.equal(receipt.id,result.id);assert.equal(result.victory,label==="win");
      assert.equal(result.stars,label==="win"?3:0);
      assert.equal(await p.locator(".cp-result[open]").getAttribute("data-outcome"),label==="win"?"victory":"defeat");
      assert.ok((await p.locator(".cp-result[open] .cp-result-numbers").innerText()).includes("+"+receipt.dust));
      assert.equal(await Q(p,"cp-result-continue").count(),label==="win"?1:0);
      await shot(c,p,"C-v04-result-"+label);
      await Q(p,"cp-result-menu").click();await homeReady(p);
      await p.reload({waitUntil:"domcontentloaded"});await homeReady(p);
      assert.deepEqual((await read(p,"release")).campaign.progress.results,[result]);
      assert.deepEqual((await read(p,"release")).forest.standard,[receipt]);
      if(label==="win"){
        await click(p,named(p,"星轨天赋"));
        await Q(p,"cp-node-capital").click();await Q(p,"chapter-talent-capital").click();
        await ready(p,"chapter-talent-confirm");await Q(p,"chapter-talent-confirm").click();
        await p.waitForFunction(()=>document.querySelector("#chapter-talent-balance")?.textContent.includes("已投入 30"));
        const upgraded=(await read(p,"release")).forest;
        assert.equal(upgraded.talents.capital,1);
        assert.equal(upgraded.standard[0].dust,receipt.dust);
        await click(p,p.locator("#chapter-talent-reset"));
        await ready(p,"chapter-talent-confirm");await Q(p,"chapter-talent-confirm").click();
        await p.waitForFunction(()=>!document.querySelector("#chapter-talent-balance")?.textContent.includes("已投入 30"));
        const reset=(await read(p,"release")).forest;
        assert.deepEqual(reset.talents,{});
        assert.deepEqual(reset.standard,[receipt]);
      }
      outputs.push({kind:"terminal",label,checkpoint:earned[label].campaign.current.phase,stars:result.stars,
        seconds:result.seconds,receipt,actualPlayerProgress:value.campaign.revision});
    }finally{await c.close();}
  }
}

const witness=process.env.ROGUELAB_V04_WITNESSES;
try{
  if(witness)await outcomes(witness);
  else if(full)await matrix();
  else {await smoke(1366,768);await smoke(844,390);await smoke(667,375);}
  assert.deepEqual(errors,[]);
}catch(e){console.error(e);process.exitCode=1;}
finally{
  await writeFile(evidence+"/C-v04-"+(witness?"terminal":full?"matrix":"browser")+".json",JSON.stringify({browser:browser.version(),origin,errors,outputs},null,2));
  await browser.close();
}
