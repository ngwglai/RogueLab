import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "");
const prefix = process.argv[3];
const executablePath = process.env.QA_CHROMIUM;
assert.ok(prefix && executablePath, "pass a private build, fresh output prefix, and QA_CHROMIUM");
const port = Number(process.env.QA_PORT ?? 4262);
assert.ok(port >= 1024 && port < 65536);
const baseUrl = "http://127.0.0.1:" + port + "/RogueLab/";
const url = baseUrl + "roles-qa.html";
const lock = JSON.parse(readFileSync(resolve(dist, "../reports/dist-sha.json"), "utf8"));
const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
assert.equal(head, lock.source);
function frozen() {
  for (const [p, expected] of Object.entries(lock.private))
    assert.equal(hash(readFileSync(resolve(dist, p))), expected, p);
}
frozen();
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--mode", "private-qa",
  "--base", "/RogueLab/", "--outDir", dist, "--host", "127.0.0.1", "--port", "" + port, "--strictPort"], { stdio: ["ignore", "pipe", "pipe"] });
const log = createWriteStream(prefix + ".vite.log", { flags: "wx" });
server.stdout.pipe(log, { end: false });
server.stderr.pipe(log, { end: false });
const receipt = { source: head, builds: lock, base: "/RogueLab/", cases: [], errors: [],
  controls: "Real built QA entry, natural time and first waves, native desktop keyboard/pointer. No fixtures, no in-app position/clock/health assignments." };
const nap = ms => new Promise(r => setTimeout(r, ms));
async function poll(fn, label, ms = 15000) {
  const end = Date.now() + ms;
  do { const v = await fn(); if (v) return v; await nap(55); } while (Date.now() < end);
  throw Error("Timed out waiting for " + label);
}
function observe() {
  const log = globalThis.__rolesQa = { row: null, rows: [], draw: {}, faults: [] };
  const native = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
    const result = Reflect.apply(native, this, [source, ...args]);
    if (source instanceof HTMLImageElement && this.canvas.parentElement?.id === "game" && this.globalAlpha > .1) {
      const found = /\/experimental-roles\/(meilu|feiye)\/([a-z]+)\.webp(?:[?#]|$)/.exec(source.src);
      if (found && source.naturalWidth === 256 && source.naturalHeight === 256) {
        const key = found[1] + "/" + found[2];
        log.draw[key] = (log.draw[key] ?? 0) + 1;
      }
    }
    return result;
  };
  let installed = false, prior, time;
  function hook(P) {
    if (installed || !P?.Game?.prototype?.step) return;
    installed = true;
    const real = P.Game.prototype.step;
    P.Game.prototype.step = function (...args) {
      const result = Reflect.apply(real, this, args);
      try {
        const sc = this.scene?.getScene("expedition"), w = sc?.world, s = w?.s;
        if (!s || sc.paused || !sc.showWorld ||
            !(s.character === "forest-meilu" || s.character === "forest-feiye") ||
            (w === prior && s.time === time)) return result;
        prior = w; time = s.time;
        const m = s.forestedCombat.meilu, f = s.forestedCombat.feiye;
        log.row = {
          role: s.character, seed: s.seed, stamp: s.time, wave: s.wave.number, phase: s.phase,
          p: { x: s.player.x, y: s.player.y, hp: s.player.hp, shield: s.player.shield, cd: [...s.player.cooldowns] },
          meilu: m && { q: m.qUntil, r: m.rUntil },
          feiye: f && { until: f.frenzyUntil, q: f.extra,
            fear: f.fear.map(pair => [...pair]),
            pits: f.pits.map(pit => ({ id: pit.id, x: pit.center.x, y: pit.center.y, ticks: pit.ticks, from: pit.from })) },
          effects: w.effects.filter(e => /^(?:meilu|feiye)/.test(e.kind)).map(e => e.kind),
          orbs: s.bullets.filter(b => b.forestProjectile?.credit === "feiye:auto").map(b => b.id),
          shot: w.feiyeCue && { ...w.feiyeCue },
          nativePose: this.canvas?.dataset.forestKeyPose,
          targets: s.enemies.filter(e => e.hp > 0).map(e => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, kind: e.kind })),
        };
        log.rows.push(log.row);
        if(log.rows.length > 1250) log.rows.shift();
      } catch (error) { log.faults.push(String(error)); }
      return result;
    };
  }
  if (globalThis.Phaser) hook(globalThis.Phaser);
  if (!installed) Object.defineProperty(globalThis,"Phaser",{configurable:true,get:()=>undefined,set(v){
    Object.defineProperty(globalThis,"Phaser",{value:v,writable:true,configurable:true});hook(v);
  }});
}
const signal = (p, predicate, label, ms) =>
  poll(async () => predicate(await p.evaluate(() => globalThis.__rolesQa)), label, ms);
const status = (p, token) =>
  poll(() => p.locator("#status").textContent().then(v=>v?.includes(token)&&v), token);
const current = (p) => p.evaluate(() => globalThis.__rolesQa?.row);
const names = (p) => p.evaluate(async () => (await indexedDB.databases()).map(x => x.name).sort());
const storeNames = { meilu:"roguelab-private-meilu-qa-v1", feiye:"roguelab-private-feiye-qa-v1" };
async function saved(p, lane) {
  return p.evaluate(name => new Promise((ok,no)=>{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.transaction.abort();
    request.onerror=()=>no(request.error);
    request.onsuccess=()=>{
      const d=request.result, t=d.transaction("runs","readonly"), s=t.objectStore("runs"), out={};
      for(const key of ["current","backup"]){const r=s.get(key);r.onsuccess=()=>out[key]=r.result;}
      t.oncomplete=()=>{d.close();ok(out);};
      t.onabort=()=>{d.close();no(t.error);};
    };
  }), storeNames[lane]);
}
async function hold(p, key, ms) {
  await p.keyboard.down(key);await p.waitForTimeout(ms);await p.keyboard.up(key);
}
const distTo = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
async function approach(p, radius, ms) {
  // Only actual key input; live positions are feedback, never assignments.
  const end=Date.now()+ms;
  let last;
  for (;Date.now()<end;) {
    const w=await current(p);
    if(!w||w.phase!=="playing")break;
    const target=w.targets.slice().sort((a,b)=>distTo(a,w.p)-distTo(b,w.p))[0];
    if(!target){await nap(120);continue;}
    last=distTo(target,w.p);
    if(last<radius)return {row:w,id:target.id,distance:last};
    const x=target.x-w.p.x,y=target.y-w.p.y;
    const keys=Math.abs(x)>Math.abs(y)*1.45?[x<0?"KeyA":"KeyD"]:
      Math.abs(y)>Math.abs(x)*1.45?[y<0?"KeyW":"KeyS"]:[x<0?"KeyA":"KeyD",y<0?"KeyW":"KeyS"];
    for(const k of keys)await p.keyboard.down(k);
    await p.waitForTimeout(220);
    for(const k of keys)await p.keyboard.up(k);
  }
  return {distance:last};
}
let browser, ctx;
try {
  await poll(async()=>{
    try{const r=await fetch(url,{signal:AbortSignal.timeout(1400)});return r.ok&&hash(Buffer.from(await r.arrayBuffer()))===lock.private["roles-qa.html"];}
    catch{return false;}
  },"same compiled QA route",16000);
  for(const [name,expected] of Object.entries(lock.private)){
    if(!name.endsWith(".js")&&!name.startsWith("assets/experimental-roles/"))continue;
    if(name.startsWith("assets/experimental-roles/luna/"))continue;
    const res=await fetch(baseUrl+name);
    assert.equal(res.status,200,name);
    assert.equal(hash(Buffer.from(await res.arrayBuffer())),expected,name);
  }
  receipt.binary=hash(readFileSync(executablePath));
  browser=await chromium.launch({executablePath,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  receipt.chromium=browser.version();
  ctx=await browser.newContext({viewport:{width:1290,height:890}});
  await ctx.addInitScript(observe);
  async function open(lane) {
    const p=await ctx.newPage();
    p.on("pageerror",e=>receipt.errors.push(e.message));
    await p.goto(url,{waitUntil:"domcontentloaded",timeout:55000});
    await p.locator("#"+lane+"-role:enabled").click({timeout:55000});
    assert.equal(await p.locator("#"+lane+"-role").getAttribute("aria-pressed"),"true");
    return p;
  }
  let p=await open("meilu");
  assert.deepEqual(await names(p),[]);
  await p.locator("#new").click();await status(p,"全新莓露验收档");
  await signal(p,g=>g.draw["meilu/base"],"draw the actual Meilu base pose");
  await hold(p,"KeyD",340);
  await p.keyboard.press("KeyQ");
  const ward=await signal(p,g=>g.rows.find(w=>w.meilu?.q>w.stamp&&w.effects.includes("meiluWard")),"real Meilu ward");
  await p.keyboard.press("KeyE");
  const bloom=await signal(p,g=>g.rows.find(w=>w.p.cd[1]>0&&w.effects.includes("meiluBloom")),"real Meilu full-health E ripple");
  await p.keyboard.press("KeyR");
  const guard=await signal(p,g=>g.rows.find(w=>w.meilu?.r>w.stamp&&w.effects.includes("meiluReverse")),"real Meilu conversion window");
  assert.ok(ward.p.x>1810&&bloom.p.cd[1]>10&&guard.p.cd[2]>70);
  const mDraw=await signal(p,g=>g.draw["meilu/prepare"]&&g.draw["meilu/bloom"]&&g.draw,"Meilu preparation and E artwork");
  const m1t=await current(p);
  await p.locator("#save").click();await status(p,"已保存莓露验收档");
  const m1=await saved(p,"meilu");
  await p.locator("#pause").click();await p.waitForTimeout(320);
  await p.locator("#save").click();await status(p,"已保存莓露验收档");
  const m2=await saved(p,"meilu");
  assert.equal(m2.current.character,"forest-meilu");
  assert.ok(m2.current.time>=m1t.stamp&&m2.current.time>m1.current.time);
  assert.deepEqual(m2.backup,m1.current);
  assert.deepEqual(await names(p),[storeNames.meilu]);
  assert.deepEqual((await p.evaluate(()=>globalThis.__rolesQa.faults)),[]);
  receipt.cases.push({lane:"meilu",seed:m2.current.seed,x:ward.p.x,realQ:{stamp:ward.stamp,ends:ward.meilu.q},realE:{stamp:bloom.stamp,hp:bloom.p.hp},
    realR:{stamp:guard.stamp,ends:guard.meilu.r},nativeDraw:mDraw,backup:true,
    observedConversionHit:false,limit:"Natural hit→healing and retaliatory damage were not part of this short browser arm; separately checked by deterministic source tests."});
  await p.close();

  p=await open("feiye");
  await p.locator("#load").click();await status(p,"没有绯夜验收档");
  assert.deepEqual(await saved(p,"meilu"),m2);
  await p.locator("#new").click();await status(p,"全新绯夜验收档");
  await signal(p,g=>g.draw["feiye/base"],"draw the actual Feiye base pose");
  const box=await p.locator("#game canvas").boundingBox();assert.ok(box);
  const aim=async(x,y)=>p.mouse.move(box.x+box.width*x,box.y+box.height*y);
  await aim(.73,.50);await p.keyboard.press("KeyQ");
  const first=await signal(p,g=>g.rows.find(w=>w.feiye?.pits.length===1&&w.p.cd[0]>0),"normal Feiye Q still has ordinary cooldown");
  await p.keyboard.press("KeyR");
  const armed=await signal(p,g=>g.rows.find(w=>w.feiye?.q===3&&w.p.cd[0]>0),"real R grants exactly three separate Q casts");
  const armingHud=await p.locator('[data-skill-slot="0"] [data-cooldown]').textContent();
  const sequence=[];
  for (const [i,xy] of [[.5,.20],[.23,.49],[.5,.8]].entries()) {
    await aim(...xy);await p.keyboard.press("KeyQ");
    const z=await signal(p,g=>g.rows.find(w=>w.stamp>=armed.stamp&&w.feiye?.q===2-i&&w.feiye.pits.length===2+i),
      "real extra Q " + (i+1));
    assert.ok(z.p.cd[0]>0&&z.p.cd[0]<=armed.p.cd[0]);
    sequence.push({extra:z.feiye.q,cd:z.p.cd[0],pit:z.feiye.pits.at(-1)});
  }
  assert.ok(new Set([first.feiye.pits[0],...sequence.map(x=>x.pit)].map(x=>x.x+":"+x.y)).size===4);
  const last=await current(p);await p.keyboard.press("KeyQ");
  const denied=await signal(p,g=>g.rows.find(w=>w.stamp>last.stamp+.12),"observe cooldown after fourth attempted bonus cast");
  assert.equal(denied.feiye.pits.length,4);assert.ok(denied.p.cd[0]>0);
  assert.equal(denied.feiye.q,0);
  await signal(p,g=>g.rows.some(w=>w.feiye?.pits.some(pit=>pit.ticks>0)),"actual half second fire-pit pulse");
  const near=await approach(p,178,11500);
  let fear=null;
  if(near.id!==undefined){
    await p.keyboard.press("KeyE");
    const actual=await signal(p,g=>g.rows.find(w=>w.stamp>=near.row.stamp&&w.feiye?.fear.some(pair=>pair[0]===near.id)&&w.effects.includes("feiyeDread")),"Feiye actual E target",2100).catch(()=>null);
    if(actual){
      const departed=await signal(p,g=>g.rows.find(w=>w.stamp>actual.stamp+.17&&w.targets.some(o=>o.id===near.id)),"Feiye live post-fear actor",2200).catch(()=>null);
      const a=actual.targets.find(e=>e.id===near.id), b=departed?.targets.find(e=>e.id===near.id);
      fear={id:near.id,stamp:actual.stamp,deadline:actual.feiye.fear.find(x=>x[0]===near.id)[1],
        before:a?distTo(a,actual.p):null,after:b?distTo(b,departed.p):null};
    }
  }
  const fDraw=(await p.evaluate(()=>globalThis.__rolesQa.draw));
  assert.ok(fDraw["feiye/base"]&&fDraw["feiye/prepare"]);
  const shot=await signal(p,g=>g.rows.find(w=>w.orbs.length&&w.shot?.kind==="throw"),"new Feiye projectile uses real attack ledger",2800).catch(()=>null);
  await p.locator("#save").click();await status(p,"已保存绯夜验收档");
  const f1=await saved(p,"feiye");
  await p.locator("#pause").click();await p.waitForTimeout(300);
  await p.locator("#save").click();await status(p,"已保存绯夜验收档");
  const f2=await saved(p,"feiye");
  assert.ok(f2.current.time>f1.current.time);
  assert.deepEqual(f2.backup,f1.current);
  assert.deepEqual(await saved(p,"meilu"),m2);
  assert.deepEqual(await names(p),Object.values(storeNames).sort());
  assert.deepEqual((await p.evaluate(()=>globalThis.__rolesQa.faults)),[]);
  receipt.cases.push({lane:"feiye",seed:f2.current.seed,regularCooldown:first.p.cd[0],rArm:armed.stamp,
    hudAtR:armingHud,extraSequence:sequence,extraFourthDenied:true,nativeDraw:fDraw,
    bodyFear:fear,newProjectile:shot?{stamp:shot.stamp,ids:shot.orbs}:null,
    noOtherDatabaseOpened:true,backup:true});
  await p.close();

  p=await open("meilu");
  await p.locator("#load").click();await status(p,"已读回当前 · 莓露验收档");
  await signal(p,g=>g.row?.seed===m2.current.seed&&g.row.stamp>=m2.current.time,"reopened actual Meilu activity");
  await p.locator("#feiye-role").click();
  await p.locator("#backup").click();await status(p,"已读回备份 · 绯夜验收档");
  await signal(p,g=>g.row?.seed===f2.backup.seed&&g.row.stamp>=f2.backup.time,"reopened actual Feiye backup activity");
  assert.deepEqual(await saved(p,"meilu"),m2);
  assert.deepEqual(await saved(p,"feiye"),f2);
  assert.deepEqual(await names(p),Object.values(storeNames).sort());
  assert.deepEqual(receipt.errors,[]);
  receipt.final={meiluCurrent:true,feiyeBackup:true,lunaCavernAndProductDatabaseNotOpened:true};
  frozen();
  receipt.passed=true;
} catch(error) {
  receipt.failure=String(error);
  throw error;
} finally {
  if(ctx)await ctx.close();
  if(browser)await browser.close();
  server.kill("SIGTERM");
  log.end();
  writeFileSync(prefix+".json",JSON.stringify(receipt,null,2)+"\n",{flag:"wx"});
}
