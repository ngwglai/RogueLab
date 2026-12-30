import {readFileSync} from "node:fs";
import {chapterResultDetails} from "../src/ui/chapterResultDetails";
import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {GARDEN_MULTI_MODE,GARDEN_MULTI_STOP} from "../src/core/chapterRules";
import {chapterAvailable,chapterResult} from "../src/core/chapterProgress";
import {CHAPTER_REWRITE_COST,CHAPTER_TALENT_ROUTE} from "../src/core/chapterForestTalents";
import {buy,forge,price} from "../src/core/market";
import {tickRevival} from "../src/core/revival";
import {CHAPTER_GARDEN_KEY,canJoinGarden,gardenDust,gardenInProgress} from "../src/services/chapterGardenContinuation";
import {CHAPTER_CAVERN_KEY} from "../src/services/chapterCavernContinuation";
import {CHAPTER_FOREST_KEY,forestDust} from "../src/services/chapterForestContinuation";
import {CHAPTER_V2_DATABASE,decodeChapterRun,readChapterGardenPair,readChapterSharedWallet,updateChapterGardenPair,
 updateChapterSlot,updateChapterForestPair,updateChapterCavernPair,type ChapterSlot} from "../src/services/expeditionStorage";
import type {Run} from "../src/core/types";

const dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}},seed=2346,lane="chapters-v2" as const;
const clone=structuredClone,id=(x:string)=>x.repeat(32);
const sameRun=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)),lane);
const tally=()=>({steps:0,damage:0,heal:0,choice:0,buys:0,forges:0,chip:0});
function play(w:World,limit:number,until:()=>boolean,a:ReturnType<typeof tally>,kind:"garden-standard"|"other"="other",step=dt){
 for(let i=0;i<limit;i++){
  if(until())return;
  const s=w.s;
  while(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);a.choice++;}
  expect(s.phase).toBe("playing");
  if(kind==="garden-standard"){
   if(!a.forges&&s.journey!.gold>=price(s)&&forge(s,0))a.forges++;
   if(!a.buys&&s.journey!.gold>=price(s,"bow")&&buy(s,"bow"))a.buys++;
  }
  const near=kind==="garden-standard"&&s.wave?.number===20&&s.stats.bosses===4&&s.time>=s.wave.startedAt+s.wave.duration-.20;
  if(i%30===0&&s.player.hp<s.player.maxHp&&!near){w.heal(s.player.maxHp);a.heal++;}
  if(near&&!a.chip&&s.player.invincible<=0){const hp=s.player.hp;w.hurt(410);a.chip=hp-s.player.hp;}
  for(const e of s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget){
   w.damage(e,1e9,"lance",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});a.damage++;
  }
  w.step(step,input);a.steps++;
 }
 expect(until()).toBe(true);
}
function mockIDB(){
 const data=new Map<string,unknown>(),opens:string[]=[];
 let fail=false,tail=Promise.resolve(), active:{onversionchange?:()=>void}|undefined;
 vi.stubGlobal("indexedDB",{open(name:string){
  opens.push(name);
  const req={result:{onversionchange:undefined as (()=>void)|undefined,close(){active=undefined;},transaction(_store:string,mode:string){
   const prev=tail;let finish:()=>void=()=>{};
   tail=new Promise<void>(resolve=>{finish=resolve;});
   const reads:{key:string;req:{result:unknown;onsuccess?:()=>void}}[]=[];
   const writes=new Map<string,unknown>();let aborted=false;
   const tx={oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,abort(){aborted=true;},
    objectStore(){return {get(key:string){
      const req={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};reads.push({key,req});return req;
     },put(v:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,clone(v));}};},
   };
   void prev.then(()=>{
    for(const {key,req} of reads){req.result=clone(data.get(key));req.onsuccess?.();}
    if(!aborted&&!fail){for(const [k,v] of writes)data.set(k,v);tx.oncomplete?.();}else tx.onabort?.();
    finish();
   });
   return tx;
  }},onsuccess:undefined as (()=>void)|undefined};
  active=req.result;queueMicrotask(()=>req.onsuccess?.());return req;
 }});
 return {data,opens,reopen:()=>{expect(active?.onversionchange).toBeTypeOf("function");active?.onversionchange?.();}, fail:(v:boolean)=>{fail=v;}, snapshot:()=>new Map([...data].map(([k,v])=>[k,clone(v)])),
  replay:(s:Map<string,unknown>)=>{data.clear();for(const [k,v] of s)data.set(k,clone(v));}};
}
const start=(chapter:"forest"|"cavern"|"garden",who:string,hero="ranger")=>({kind:"start" as const,chapter,hero,mode:"standard" as const,seed,id:id(who)});

it("atomically pays new Garden standard and continuation at real death/cap once into the shared wallet",async()=>{
 const db=mockIDB();
 try {
  const empty=await readChapterGardenPair();
  expect(empty.garden).toEqual({version:2,standard:[],receipts:[]});
  await expect(updateChapterGardenPair(0,{kind:"continue-garden"})).rejects.toThrow();
  await expect(updateChapterSlot(0,start("garden","2"),lane)).rejects.toThrow();
  const forest=await updateChapterSlot(0,start("forest","1"),lane);
  const w0=new World(clone(forest.current!)),f=tally();
  play(w0,80000,()=>w0.s.phase==="victory",f);
  const forestRank=await updateChapterSlot(forest.revision,{kind:"settle",run:w0.s},lane);
  const forestOnly=db.snapshot();
  const forestActive=await updateChapterForestPair(forestRank.revision,{kind:"continue-forest"});
  await expect(updateChapterGardenPair(forestActive.campaign.revision,{kind:"continue-garden"})).rejects.toThrow(/其他接续/);
  // Restoring independent synthetic histories is a test-only adapter operation.
  db.replay(forestOnly);
  const caveStart=await updateChapterSlot(forestRank.revision,start("cavern","c"),lane);
  const cave=new World(clone(caveStart.current!)), cc=tally();
  play(cave,80000,()=>cave.s.phase==="victory",cc);
  const open=await updateChapterSlot(caveStart.revision,{kind:"settle",run:cave.s},lane);
  const caveOnly=db.snapshot();
  const caveActive=await updateChapterCavernPair(open.revision,{kind:"continue-cavern"});
  await expect(updateChapterGardenPair(caveActive.campaign.revision,{kind:"continue-garden"})).rejects.toThrow(/其他接续/);
  db.replay(caveOnly);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:572,garden:0,balance:1048});
  expect(chapterAvailable(open.progress,"garden","standard")).toBe(true);
  const wrong=await updateChapterSlot(open.revision,start("garden","a","warrior"),lane);
  expect((await readChapterGardenPair()).garden.enrolled).toBeUndefined();
  await expect(updateChapterGardenPair(wrong.revision,{kind:"continue-garden"})).rejects.toThrow();

  const priorStandard=db.snapshot();
  // Genuine early standard deaths on independent new runs: zero and combat income; no victory bonus.
  const fall=(w:World)=>{
   while(w.s.player.invincible>0)w.step(dt,input);
   w.hurt(1e8);
   for(let i=0;i<250&&w.s.phase==="dying";i++)tickRevival(w.s,dt);
   if(w.s.phase==="revive")w.declineRevival();
   expect(w.s.phase).toBe("dead");
  };
  const deadRun=async (tag:string,kill:boolean,revision:number)=>{
   const st=await updateChapterSlot(revision,start("garden",tag),lane);
   const run=new World(clone(st.current!));
   if(kill)play(run,5000,()=>run.s.stats.kills>=32,tally());
   fall(run);
   const out=await updateChapterSlot(st.revision,{kind:"settle",run:run.s},lane);
   const p=(await readChapterGardenPair()).garden.standard.at(-1)!;
   expect(p).toEqual({id:id(tag),reason:"death",kills:run.s.stats.kills,bosses:0,starGain:0,
    dust:Math.floor(run.s.stats.kills/16*1.7)});
   expect(p.dust>0).toBe(kill);
   await expect(updateChapterGardenPair(out.revision,{kind:"continue-garden"})).rejects.toThrow();
   expect(await updateChapterSlot(out.revision,{kind:"settle",run:run.s},lane)).toEqual(out);
   return out;
  };
  const zero=await deadRun("4",false,wrong.revision);
  await deadRun("5",true,zero.revision);
  db.replay(priorStandard);
  const r=await updateChapterSlot(wrong.revision,start("garden","2"),lane);
  await expect(updateChapterGardenPair(r.revision,{kind:"continue-garden"})).rejects.toThrow();
  const standard=new World(clone(r.current!)),s=tally();
  play(standard,80000,()=>standard.s.phase==="victory",s,"garden-standard");
  expect(chapterResult(standard.s)).toMatchObject({stars:3,bosses:4,deaths:0});
  expect(standard.s.player.hp).toBeLessThan(standard.s.player.maxHp);
  expect(s).toMatchObject({steps:47776,damage:1806,heal:67,choice:14,buys:1,forges:1});
  const beforeSettle=db.snapshot();
  // Independent genuine two-star run: first boss permits actual revival, then finish normally.
  const twoRun=new World(clone(r.current!)),twoCounts=tally();
  play(twoRun,20000,()=>twoRun.s.stats.bosses===1,twoCounts,"other",.05);
  while(twoRun.s.phase==="upgrade")expect(twoRun.choose(twoRun.s.choices[0])).toBe(true);
  while(twoRun.s.player.invincible>0)twoRun.step(dt,input);
  twoRun.hurt(1e8);
  for(let i=0;i<250&&twoRun.s.phase==="dying";i++)tickRevival(twoRun.s,dt);
  expect(twoRun.s.phase).toBe("revive");expect(twoRun.revive()).toBe(true);
  for(let i=0;i<250&&twoRun.s.phase==="reviving";i++)tickRevival(twoRun.s,dt);
  expect(twoRun.s.phase).toBe("playing");
  play(twoRun,60000,()=>twoRun.s.phase==="victory",twoCounts,"other",.05);
  expect(chapterResult(twoRun.s)).toMatchObject({stars:2,bosses:4,deaths:1});
  const two=await updateChapterSlot(r.revision,{kind:"settle",run:twoRun.s},lane);
  await expect(updateChapterGardenPair(two.revision,{kind:"continue-garden"})).rejects.toThrow();
  db.replay(beforeSettle);
  // Prior stars are derived from real terminal Worlds. Combine their existing records only in disconnected
  // disposable history snapshots, simulating a pre-payment cohort, not awarding them or mutating a real profile.
  for(const [prior,amount] of [[chapterResult(twoRun.s)!,456],[chapterResult(standard.s)!,366]] as const){
   const archive=clone(db.data.get("campaign") as ChapterSlot);
   archive.progress.results.push({...prior,id:id("6")});
   db.data.set("campaign",archive);
   const alt=await updateChapterSlot(r.revision,{kind:"settle",run:standard.s},lane);
   const rem=(await readChapterGardenPair()).garden.standard;
   expect(rem).toHaveLength(1);expect(rem[0]).toMatchObject({id:id("2"),dust:amount,starGain:3-prior.stars});
   expect(alt.progress.results.map(x=>x.id)).toContain(id("6"));
   db.replay(beforeSettle);
  }
  db.fail(true);
  await expect(updateChapterSlot(r.revision,{kind:"settle",run:standard.s},lane)).rejects.toThrow();
  expect(db.data).toEqual(beforeSettle);
  db.fail(false);
  const standardRace=await Promise.allSettled([1,2].map(()=>updateChapterSlot(r.revision,{kind:"settle",run:standard.s},lane)));
  expect(standardRace.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const won=(await readChapterGardenPair()).campaign;
  expect((await readChapterGardenPair()).garden.standard).toEqual([{id:id("2"),reason:"victory",kills:2254,bosses:4,starGain:3,dust:636}]);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:572,garden:636,spent:0,balance:1684});
  const beforeJoin=db.snapshot();
  const joinedDetails=chapterResultDetails(won,(await readChapterGardenPair()).continuation,standard.s,false,undefined,
   {ledger:(await readChapterGardenPair()).garden})!;
  expect(joinedDetails.stars).toBe(3);
  expect(joinedDetails.unlocks.find(x=>x.key==="garden-continue")?.detail).toContain("满血继续");
  expect(canJoinGarden(won,(await readChapterGardenPair()).garden)).toBe(true);
  for(const mode of ["missing","wrongAmount"] as const){
   const corrupted=clone((await readChapterGardenPair()).garden);
   if(mode==="missing")corrupted.standard=[];
   else corrupted.standard[0].dust+=1;
   db.data.set(CHAPTER_GARDEN_KEY,corrupted);
   await expect(updateChapterGardenPair(won.revision,{kind:"continue-garden"})).rejects.toThrow();
   expect(db.data.get("campaign")).toEqual(won);
   db.replay(beforeJoin);
  }
  const oldWallet=forestDust((await readChapterGardenPair()).continuation);
  expect(oldWallet).toBe(476); // independently paid by the real initial Forest run
  db.data.delete(CHAPTER_GARDEN_KEY);
  await expect(updateChapterGardenPair(won.revision,{kind:"continue-garden"})).rejects.toThrow();
  db.replay(beforeJoin); // source has freshly generated same-version cohort; old detached projection above did not
  expect((await readChapterGardenPair()).garden.baseline).toEqual({id:id("2"),kills:2254,bosses:4});
  await expect(updateChapterGardenPair(r.revision,{kind:"continue-garden"})).rejects.toThrow();
  db.fail(true);
  await expect(updateChapterGardenPair(won.revision,{kind:"continue-garden"})).rejects.toThrow();
  expect(db.data).toEqual(beforeJoin);
  db.fail(false);
  const race=await Promise.allSettled([1,2].map(()=>updateChapterGardenPair(won.revision,{kind:"continue-garden"})));
  expect(race.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  let pair=await readChapterGardenPair(),now=pair.garden.current!;
  const expected=clone(won.current!);
  expected.mode="endless";expected.phase="playing";expected.chapterRoundMode=GARDEN_MULTI_MODE;
  expected.player.hp=expected.player.maxHp;
  expect(now).toEqual(expected);
  const ordinary=(c:ChapterSlot)=>({...c,revision:won.revision});
  expect(ordinary(pair.campaign)).toEqual(won);
  expect(db.data.get(CHAPTER_FOREST_KEY)).toEqual(beforeJoin.get(CHAPTER_FOREST_KEY));
  expect(forestDust(pair.continuation)).toBe(oldWallet);
  await expect(updateChapterGardenPair(pair.campaign.revision,{kind:"continue-garden"})).rejects.toThrow();
  await expect(updateChapterSlot(pair.campaign.revision,start("forest","b"),lane)).rejects.toThrow();
  await expect(updateChapterSlot(pair.campaign.revision,{kind:"restore-backup"},lane)).rejects.toThrow();
  await expect(updateChapterCavernPair(pair.campaign.revision,{kind:"continue-cavern"})).rejects.toThrow(/庭院/);
  await expect(updateChapterForestPair(pair.campaign.revision,{kind:"continue-forest"})).rejects.toThrow(/庭院/);
  expect(db.data.get(CHAPTER_CAVERN_KEY)).toEqual(beforeJoin.get(CHAPTER_CAVERN_KEY));
  await expect(updateChapterForestPair(pair.campaign.revision,{kind:"train-forest-talent",talent:"root" as never})).rejects.toThrow(/庭院/);
  await expect(updateChapterSlot(pair.campaign.revision,{kind:"save",run:now},lane)).rejects.toThrow();
  await expect(updateChapterGardenPair(pair.campaign.revision,{kind:"save-garden",run:{...now,seed:42}})).rejects.toThrow();
  await expect(updateChapterGardenPair(pair.campaign.revision,{kind:"save-garden",run:{...now,character:"warrior"}})).rejects.toThrow();
  const v=new World(sameRun(now)),later=tally();
  play(v,1000,()=>v.s.wave?.number===21,later);
  await updateChapterGardenPair(pair.campaign.revision,{kind:"save-garden",run:v.s});
  pair=await readChapterGardenPair();now=pair.garden.current!;
  expect(now.wave?.number).toBe(21);
  const w=new World(sameRun(now));
  play(w,18000,()=>!!w.s.gardenMulti?.schedule.active,later);
  expect(w.s.wave?.number).toBe(25);
  expect(w.s.gardenMulti?.schedule.active).toEqual({ordinal:5,encounter:"witch",actors:[{id:6932,kind:"witch"}]});
  await updateChapterGardenPair(pair.campaign.revision,{kind:"save-garden",run:w.s});
  db.reopen();
  pair=await readChapterGardenPair();now=pair.garden.current!;
  expect(now.gardenMulti?.schedule.active).toEqual(w.s.gardenMulti?.schedule.active);
  expect(now.rng).toBe(w.s.rng);
  const branch=db.snapshot();
  const dying=new World(sameRun(now));
  for(let i=0;i<30&&dying.s.player.invincible>0;i++)dying.step(dt,input);
  expect(dying.s.player.invincible).toBeLessThanOrEqual(0);
  dying.hurt(1e8); // Actual hit → down → optional prompt → decline. Not a phase patch.
  for(let i=0;i<250&&dying.s.phase==="dying";i++)tickRevival(dying.s,dt);
  if(dying.s.phase==="revive")dying.declineRevival();
  expect(dying.s.phase).toBe("dead");
  await expect(updateChapterGardenPair(pair.campaign.revision,{kind:"save-garden",run:dying.s})).rejects.toThrow();
  const commands=[1,2].map(()=>updateChapterGardenPair(pair.campaign.revision,{kind:"settle-garden",run:dying.s}));
  expect((await Promise.allSettled(commands)).map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const dead=await readChapterGardenPair();
  expect(gardenInProgress(dead.garden)).toBe(false);
  const deadDetails=chapterResultDetails(dead.campaign,dead.continuation,dying.s,false,undefined,{ledger:dead.garden,carrying:true})!;
  expect(deadDetails).toMatchObject({headline:"庭院同局无尽已结束",stars:0,previousBest:3,best:3,conditions:[]});
  expect(chapterResultDetails(dead.campaign,dead.continuation,dying.s,false,undefined,{ledger:dead.garden})).toBeUndefined();
  expect(dead.garden.receipts).toEqual([{id:id("2"),reason:"death",kills:dying.s.stats.kills,bosses:4,
   deltaKills:dying.s.stats.kills-standard.s.stats.kills,deltaBosses:0,dust:91}]);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:572,garden:727,spent:0,balance:1775});
  await expect(updateChapterGardenPair(dead.campaign.revision,{kind:"settle-garden",run:dying.s})).rejects.toThrow();
  expect(ordinary(dead.campaign)).toEqual(won);
  let spend=dead.campaign.revision;
  for(const talent of CHAPTER_TALENT_ROUTE.slice(0,-1))
   spend=(await updateChapterForestPair(spend,{kind:"train-forest-talent",talent})).campaign.revision;
  db.fail(true);
  await expect(updateChapterForestPair(spend,{kind:"train-forest-talent",talent:"rewrite"})).rejects.toThrow();
  db.fail(false);
  const unlock=await Promise.allSettled([1,2].map(()=>updateChapterForestPair(spend,{kind:"train-forest-talent",talent:"rewrite"})));
  expect(unlock.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const spent=await readChapterSharedWallet();
  expect(CHAPTER_REWRITE_COST).toBeGreaterThan(oldWallet);
  expect(spent).toMatchObject({forest:476,cavern:572,garden:727,spent:CHAPTER_REWRITE_COST,balance:1775-CHAPTER_REWRITE_COST});
  expect(gardenDust((await readChapterGardenPair()).garden)).toBe(727);
  await expect(updateChapterForestPair(spent.revision,{kind:"train-forest-talent",talent:"rewrite"})).rejects.toThrow();
  const ordinaryNew=await updateChapterSlot(spent.revision,{kind:"start",chapter:"garden",mode:"endless",hero:"ranger",
   id:id("3"),seed,roundMode:GARDEN_MULTI_MODE},lane);
  expect(ordinaryNew.current!.wave!.number).toBe(1);
  expect((await readChapterGardenPair()).garden.receipts).toEqual(dead.garden.receipts);
  await expect(updateChapterGardenPair(ordinaryNew.revision,{kind:"continue-garden"})).rejects.toThrow();

  // A separately cloned, legitimately saved W25 branch reaches cap through chronological World steps.
  db.replay(branch);
  const cap=new World(sameRun(now)),long=tally(),ids:string[]=[];
  let rev=pair.campaign.revision;
  for(let wave=25;wave<=70;wave+=5){
   expect(cap.s.rocks.filter(x=>!x.cavernObstacle)).toEqual(standard.s.rocks);
   if(wave>25)play(cap,30000,()=>cap.s.wave!.number===wave&&!!cap.s.gardenMulti?.schedule.active,long,"other",.05);
   const active=cap.s.gardenMulti!.schedule.active!;
   expect(active.ordinal).toBe(wave/5);ids.push(active.encounter);
   const saved=await updateChapterGardenPair(rev,{kind:"save-garden",run:cap.s});
   rev=saved.campaign.revision;
   cap.s=sameRun((await readChapterGardenPair()).garden.current!);
  }
  play(cap,15000,()=>cap.s.chapterFence===GARDEN_MULTI_STOP,long,"other",.05);
  expect(cap.s.phase).toBe("playing");
  expect(cap.s.stats.bosses).toBe(14);
  expect(cap.s.gardenMulti!.history).toHaveLength(8);
  await expect(updateChapterGardenPair(rev,{kind:"save-garden",run:cap.s})).rejects.toThrow();
  const beforeCap=db.snapshot();db.fail(true);
  await expect(updateChapterGardenPair(rev,{kind:"settle-garden",run:cap.s})).rejects.toThrow();
  expect(db.data).toEqual(beforeCap);db.fail(false);
  const finish=await updateChapterGardenPair(rev,{kind:"settle-garden",run:cap.s});
  db.reopen();
  const closed=await readChapterGardenPair();
  const capDetails=chapterResultDetails(closed.campaign,closed.continuation,cap.s,false,undefined,{ledger:closed.garden,carrying:true})!;
  expect(capDetails).toMatchObject({headline:"庭院同局第70波挑战已完成",stars:0,previousBest:3,best:3,conditions:[]});
  expect(capDetails.detail).toContain("第71波及之后未开放");
  expect(chapterResultDetails(closed.campaign,closed.continuation,undefined,false,undefined,{ledger:closed.garden})).toEqual(capDetails);
  expect(finish).toEqual(closed);expect(gardenInProgress(closed.garden)).toBe(false);
  expect(ordinary(closed.campaign)).toEqual(won);
  expect(closed.garden.receipts).toEqual([{id:id("2"),reason:"wave70",kills:cap.s.stats.kills,bosses:14,
   deltaKills:cap.s.stats.kills-standard.s.stats.kills,deltaBosses:10,dust:Math.floor(((cap.s.stats.kills-standard.s.stats.kills)/16+120)*1.7)}]);
  const capDust=closed.garden.receipts[0].dust;
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:572,garden:636+capDust,spent:0,balance:1684+capDust});
  expect(db.data.get(CHAPTER_CAVERN_KEY)).toEqual(beforeJoin.get(CHAPTER_CAVERN_KEY));
  expect(db.data.get(CHAPTER_FOREST_KEY)).toEqual(beforeJoin.get(CHAPTER_FOREST_KEY));
  expect(closed.garden.current?.journey?.paidKills).toBe(0);
  expect(closed.garden.current?.journey?.paidBosses).toBe(0);
  expect(forestDust(closed.continuation)).toBe(oldWallet);
  await expect(updateChapterGardenPair(closed.campaign.revision,{kind:"settle-garden",run:cap.s})).rejects.toThrow();
  expect(db.opens).toEqual(Array(3).fill(CHAPTER_V2_DATABASE));
  const wrongAux={...closed.garden,receipts:closed.garden.receipts.map(x=>({...x,dust:x.dust+1}))};
  db.data.set(CHAPTER_GARDEN_KEY,wrongAux);
  await expect(updateChapterSlot(closed.campaign.revision,start("forest","c"),lane)).rejects.toThrow();
  expect(db.data.get(CHAPTER_GARDEN_KEY)).toEqual(wrongAux);
  expect(db.data.get("campaign")).toEqual(closed.campaign);
  console.log(JSON.stringify({seed,controls:"fixed-step World, no clock/phase jumps; explicit high damage / heal helpers",f,s,later,long,ids,
   joined:{hp:expected.player.hp,beforeHp:standard.s.player.hp,rng:expected.rng,level:expected.player.level,gold:expected.journey!.gold},
   standardPayment:closed.garden.standard[0],sharedWalletAfterDeathAndSpend:spent,death:dead.garden.receipts[0],cap:closed.garden.receipts[0]}));
 }finally{vi.unstubAllGlobals();}
},180_000);


it("routes Garden actions to the same terminal pane without restyling the short HUD",()=>{
 const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const code=read("src/expeditionMain.ts"),html=read("expedition.html");
 // The complete edition nests the same action node in its result dialog; older chapter
 // presentation still mounts into the shared live-result container itself.
 expect(code).toContain('if(!box.isConnected)(liveResult.querySelector("[data-cp-result-extra]")??liveResult).append(box)');
 expect(read("src/ui/chapterProgressOverlay.ts")).toContain("cpResultExtra");
 expect(code).not.toContain("choices.append(box)");
 expect(code).toContain("drawChoices(s);drawShop(s);showLiveResult(s)");
 expect(code).toContain('showLiveResult();play.hidden=true;camp.hidden=false');
 expect(code).toContain('gardenEarned>0?');
 expect(html).toContain("#chapter-live-result #chapter-garden-result button{min-block-size:44px");
 expect(html).toContain("--chapter-result-hud-reserve:2.25rem");
 expect(html.match(/id="chapter-live-result"/g)).toHaveLength(1);
});
