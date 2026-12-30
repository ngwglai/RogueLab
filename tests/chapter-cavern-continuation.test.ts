import {readFileSync} from "node:fs";
import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {CAVERN_MULTI_MODE,CAVERN_MULTI_STOP} from "../src/core/chapterRules";
import {chapterAvailable,chapterResult} from "../src/core/chapterProgress";
import {CHAPTER_REWRITE_COST,CHAPTER_TALENT_ROUTE} from "../src/core/chapterForestTalents";
import {buy,forge,price} from "../src/core/market";
import {tickRevival} from "../src/core/revival";
import {CHAPTER_CAVERN_KEY,cavernDust,cavernInProgress} from "../src/services/chapterCavernContinuation";
import {CHAPTER_FOREST_KEY,forestDust} from "../src/services/chapterForestContinuation";
import {CHAPTER_V2_DATABASE,decodeChapterRun,readChapterCavernPair,readChapterSharedWallet,updateChapterCavernPair,
 updateChapterSlot,updateChapterForestPair,type ChapterSlot} from "../src/services/expeditionStorage";
import type {Run} from "../src/core/types";
import {chapterResultDetails} from "../src/ui/chapterResultDetails";

const dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}},seed=2346,lane="chapters-v2" as const;
const clone=structuredClone,id=(x:string)=>x.repeat(32);
const sameRun=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)),lane);
const tally=()=>({steps:0,damage:0,heal:0,choice:0,buys:0,forges:0,chip:0});
function play(w:World,limit:number,until:()=>boolean,a:ReturnType<typeof tally>,kind:"cavern-standard"|"other"="other",step=dt){
 for(let i=0;i<limit;i++){
  if(until())return;
  const s=w.s;
  while(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);a.choice++;}
  expect(s.phase).toBe("playing");
  if(kind==="cavern-standard"){
   if(!a.forges&&s.journey!.gold>=price(s)&&forge(s,0))a.forges++;
   if(!a.buys&&s.journey!.gold>=price(s,"bow")&&buy(s,"bow"))a.buys++;
  }
  const near=kind==="cavern-standard"&&s.wave?.number===20&&s.stats.bosses===4&&s.time>=s.wave.startedAt+s.wave.duration-.20;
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
const start=(chapter:"forest"|"cavern",who:string,hero="ranger")=>({kind:"start" as const,chapter,hero,mode:"standard" as const,seed,id:id(who)});

it("atomically pays new Cavern standard and continuation at real death/cap once into the shared wallet",async()=>{
 const db=mockIDB();
 try {
  const empty=await readChapterCavernPair();
  expect(empty.cavern).toEqual({version:2,standard:[],receipts:[]});
  await expect(updateChapterCavernPair(0,{kind:"continue-cavern"})).rejects.toThrow();
  await expect(updateChapterSlot(0,start("cavern","2"),lane)).rejects.toThrow();
  const forest=await updateChapterSlot(0,start("forest","1"),lane);
  const w0=new World(clone(forest.current!)),f=tally();
  play(w0,80000,()=>w0.s.phase==="victory",f);
  const open=await updateChapterSlot(forest.revision,{kind:"settle",run:w0.s},lane);
  expect(chapterAvailable(open.progress,"cavern","standard")).toBe(true);
  const wrong=await updateChapterSlot(open.revision,start("cavern","a","warrior"),lane);
  expect((await readChapterCavernPair()).cavern.enrolled).toBeUndefined();
  await expect(updateChapterCavernPair(wrong.revision,{kind:"continue-cavern"})).rejects.toThrow();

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
   const st=await updateChapterSlot(revision,start("cavern",tag),lane);
   const run=new World(clone(st.current!));
   if(kill)play(run,5000,()=>run.s.stats.kills>=32,tally());
   fall(run);
   const out=await updateChapterSlot(st.revision,{kind:"settle",run:run.s},lane);
   const p=(await readChapterCavernPair()).cavern.standard.at(-1)!;
   expect(p).toEqual({id:id(tag),reason:"death",kills:run.s.stats.kills,bosses:0,starGain:0,
    dust:Math.floor(run.s.stats.kills/16*1.35)});
   expect(p.dust>0).toBe(kill);
   await expect(updateChapterCavernPair(out.revision,{kind:"continue-cavern"})).rejects.toThrow();
   expect(await updateChapterSlot(out.revision,{kind:"settle",run:run.s},lane)).toEqual(out);
   return out;
  };
  const zero=await deadRun("4",false,wrong.revision);
  await deadRun("5",true,zero.revision);
  db.replay(priorStandard);
  // Forest alone falls four dust short of the existing six-node route.
  let spendRevision=wrong.revision;
  for(const talent of CHAPTER_TALENT_ROUTE.slice(0,-1))
   spendRevision=(await updateChapterForestPair(spendRevision,{kind:"train-forest-talent",talent})).campaign.revision;
  await expect(updateChapterForestPair(spendRevision,{kind:"train-forest-talent",talent:"rewrite"})).rejects.toThrow();
  db.replay(priorStandard);
  const r=await updateChapterSlot(wrong.revision,start("cavern","2"),lane);
  await expect(updateChapterCavernPair(r.revision,{kind:"continue-cavern"})).rejects.toThrow();
  const standard=new World(clone(r.current!)),s=tally();
  play(standard,80000,()=>standard.s.phase==="victory",s,"cavern-standard");
  expect(chapterResult(standard.s)).toMatchObject({stars:3,bosses:4,deaths:0});
  expect(standard.s.player.hp).toBeLessThan(standard.s.player.maxHp);
  expect(s).toMatchObject({steps:47776,damage:1807,heal:42,choice:11,buys:1,forges:1});
  const beforeSettle=db.snapshot();
  const pendingStandard=await readChapterCavernPair();
  expect(chapterResultDetails(pendingStandard.campaign,pendingStandard.continuation,standard.s,false,
    {ledger:pendingStandard.cavern})).toBeUndefined();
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
  const twoView=await readChapterCavernPair();
  const twoDetails=chapterResultDetails(twoView.campaign,twoView.continuation,twoRun.s,false,{ledger:twoView.cavern})!;
  expect(twoDetails).toMatchObject({stars:2,best:2});
  expect(twoDetails.conditions.map(x=>x.earned)).toEqual([true,true,false]);
  expect(twoDetails.unlocks.find(x=>x.key==="cavern-continue")?.detail).toContain("未达3星");
  await expect(updateChapterCavernPair(two.revision,{kind:"continue-cavern"})).rejects.toThrow();
  db.replay(beforeSettle);
  // Prior stars are derived from real terminal Worlds. Combine their existing records only in disconnected
  // disposable history snapshots, simulating a pre-payment cohort, not awarding them or mutating a real profile.
  for(const [prior,amount] of [[chapterResult(twoRun.s)!,389],[chapterResult(standard.s)!,299]] as const){
   const archive=clone(db.data.get("campaign") as ChapterSlot);
   archive.progress.results.push({...prior,id:id("6")});
   db.data.set("campaign",archive);
   const alt=await updateChapterSlot(r.revision,{kind:"settle",run:standard.s},lane);
   const rem=(await readChapterCavernPair()).cavern.standard;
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
  const won=(await readChapterCavernPair()).campaign;
  expect((await readChapterCavernPair()).cavern.standard).toEqual([{id:id("2"),reason:"victory",kills:2251,bosses:4,starGain:3,dust:569}]);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:569,spent:0,balance:1045});
  const beforeJoin=db.snapshot();
  const wonView=await readChapterCavernPair();
  const wonDetails=chapterResultDetails(wonView.campaign,wonView.continuation,standard.s,false,{ledger:wonView.cavern})!;
  expect(wonDetails).toMatchObject({stars:3,previousBest:0,best:3});
  expect(wonDetails.conditions.map(x=>x.earned)).toEqual([true,true,true]);
  expect(wonDetails.unlocks.find(x=>x.key==="cavern-continue")?.detail).toContain("满血继续");
  expect(chapterResultDetails(wonView.campaign,wonView.continuation,undefined,false,{ledger:wonView.cavern})).toEqual(wonDetails);
  for(const mode of ["missing","wrongAmount"] as const){
   const corrupted=clone((await readChapterCavernPair()).cavern);
   if(mode==="missing")corrupted.standard=[];
   else corrupted.standard[0].dust+=1;
   db.data.set(CHAPTER_CAVERN_KEY,corrupted);
   await expect(updateChapterCavernPair(won.revision,{kind:"continue-cavern"})).rejects.toThrow();
   expect(db.data.get("campaign")).toEqual(won);
   db.replay(beforeJoin);
  }
  const oldWallet=forestDust((await readChapterCavernPair()).continuation);
  expect(oldWallet).toBe(476); // independently paid by the real initial Forest run
  db.data.delete(CHAPTER_CAVERN_KEY);
  await expect(updateChapterCavernPair(won.revision,{kind:"continue-cavern"})).rejects.toThrow();
  db.replay(beforeJoin); // source has freshly generated same-version cohort; old detached projection above did not
  expect((await readChapterCavernPair()).cavern.baseline).toEqual({id:id("2"),kills:2251,bosses:4});
  await expect(updateChapterCavernPair(r.revision,{kind:"continue-cavern"})).rejects.toThrow();
  db.fail(true);
  await expect(updateChapterCavernPair(won.revision,{kind:"continue-cavern"})).rejects.toThrow();
  expect(db.data).toEqual(beforeJoin);
  db.fail(false);
  const race=await Promise.allSettled([1,2].map(()=>updateChapterCavernPair(won.revision,{kind:"continue-cavern"})));
  expect(race.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  let pair=await readChapterCavernPair(),now=pair.cavern.current!;
  const expected=clone(won.current!);
  expected.mode="endless";expected.phase="playing";expected.chapterRoundMode=CAVERN_MULTI_MODE;
  expected.player.hp=expected.player.maxHp;
  expect(now).toEqual(expected);
  expect(chapterResultDetails(pair.campaign,pair.continuation,now,false,{ledger:pair.cavern,carrying:true})).toBeUndefined();
  const whilePlaying=chapterResultDetails(pair.campaign,pair.continuation,undefined,false,{ledger:pair.cavern})!;
  expect(whilePlaying.stars).toBe(3);
  expect(whilePlaying.unlocks.find(x=>x.key==="cavern-continue")?.detail).toContain("接续已开始");
  const ordinary=(c:ChapterSlot)=>({...c,revision:won.revision});
  expect(ordinary(pair.campaign)).toEqual(won);
  expect(db.data.get(CHAPTER_FOREST_KEY)).toEqual(beforeJoin.get(CHAPTER_FOREST_KEY));
  expect(forestDust(pair.continuation)).toBe(oldWallet);
  await expect(updateChapterCavernPair(pair.campaign.revision,{kind:"continue-cavern"})).rejects.toThrow();
  await expect(updateChapterSlot(pair.campaign.revision,start("forest","b"),lane)).rejects.toThrow();
  await expect(updateChapterSlot(pair.campaign.revision,{kind:"restore-backup"},lane)).rejects.toThrow();
  await expect(updateChapterForestPair(pair.campaign.revision,{kind:"train-forest-talent",talent:"root" as never})).rejects.toThrow(/洞窟/);
  await expect(updateChapterSlot(pair.campaign.revision,{kind:"save",run:now},lane)).rejects.toThrow();
  await expect(updateChapterCavernPair(pair.campaign.revision,{kind:"save-cavern",run:{...now,seed:42}})).rejects.toThrow();
  await expect(updateChapterCavernPair(pair.campaign.revision,{kind:"save-cavern",run:{...now,character:"warrior"}})).rejects.toThrow();
  const v=new World(sameRun(now)),later=tally();
  play(v,1000,()=>v.s.wave?.number===21,later);
  await updateChapterCavernPair(pair.campaign.revision,{kind:"save-cavern",run:v.s});
  pair=await readChapterCavernPair();now=pair.cavern.current!;
  expect(now.wave?.number).toBe(21);
  const w=new World(sameRun(now));
  play(w,18000,()=>!!w.s.cavernMulti?.schedule.active,later);
  expect(w.s.wave?.number).toBe(25);
  expect(w.s.cavernMulti?.schedule.active).toEqual({ordinal:5,encounter:"warden",actors:[{id:6701,kind:"warden"}]});
  await updateChapterCavernPair(pair.campaign.revision,{kind:"save-cavern",run:w.s});
  db.reopen();
  pair=await readChapterCavernPair();now=pair.cavern.current!;
  expect(now.cavernMulti?.schedule.active).toEqual(w.s.cavernMulti?.schedule.active);
  expect(now.rng).toBe(w.s.rng);
  const branch=db.snapshot();
  const dying=new World(sameRun(now));
  for(let i=0;i<30&&dying.s.player.invincible>0;i++)dying.step(dt,input);
  expect(dying.s.player.invincible).toBeLessThanOrEqual(0);
  dying.hurt(1e8); // Actual hit → down → optional prompt → decline. Not a phase patch.
  for(let i=0;i<250&&dying.s.phase==="dying";i++)tickRevival(dying.s,dt);
  if(dying.s.phase==="revive")dying.declineRevival();
  expect(dying.s.phase).toBe("dead");
  await expect(updateChapterCavernPair(pair.campaign.revision,{kind:"save-cavern",run:dying.s})).rejects.toThrow();
  const commands=[1,2].map(()=>updateChapterCavernPair(pair.campaign.revision,{kind:"settle-cavern",run:dying.s}));
  expect((await Promise.allSettled(commands)).map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const dead=await readChapterCavernPair();
  const deadUi=chapterResultDetails(dead.campaign,dead.continuation,dying.s,false,{ledger:dead.cavern,carrying:true})!;
  expect(deadUi).toMatchObject({headline:"洞窟同局无尽已结束",stars:0,previousBest:3,best:3,conditions:[]});
  expect(deadUi.unlocks.find(x=>x.key==="cavern-continue")?.detail).toContain("不能重复");
  expect(chapterResultDetails(dead.campaign,dead.continuation,dying.s,false,{ledger:dead.cavern})).toBeUndefined();
  expect(cavernInProgress(dead.cavern)).toBe(false);
  expect(dead.cavern.receipts).toEqual([{id:id("2"),reason:"death",kills:dying.s.stats.kills,bosses:4,
   deltaKills:dying.s.stats.kills-standard.s.stats.kills,deltaBosses:0,dust:69}]);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:638,spent:0,balance:1114});
  await expect(updateChapterCavernPair(dead.campaign.revision,{kind:"settle-cavern",run:dying.s})).rejects.toThrow();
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
  expect(spent).toMatchObject({forest:476,cavern:638,spent:CHAPTER_REWRITE_COST,balance:1114-CHAPTER_REWRITE_COST});
  expect(cavernDust((await readChapterCavernPair()).cavern)).toBe(638);
  await expect(updateChapterForestPair(spent.revision,{kind:"train-forest-talent",talent:"rewrite"})).rejects.toThrow();
  const ordinaryNew=await updateChapterSlot(spent.revision,{kind:"start",chapter:"cavern",mode:"endless",hero:"ranger",
   id:id("3"),seed,roundMode:CAVERN_MULTI_MODE},lane);
  expect(ordinaryNew.current!.wave!.number).toBe(1);
  expect((await readChapterCavernPair()).cavern.receipts).toEqual(dead.cavern.receipts);
  await expect(updateChapterCavernPair(ordinaryNew.revision,{kind:"continue-cavern"})).rejects.toThrow();

  // A separately cloned, legitimately saved W25 branch reaches cap through chronological World steps.
  db.replay(branch);
  const cap=new World(sameRun(now)),long=tally(),ids:string[]=[];
  let rev=pair.campaign.revision;
  for(let wave=25;wave<=70;wave+=5){
   if(wave>25)play(cap,30000,()=>cap.s.wave!.number===wave&&!!cap.s.cavernMulti?.schedule.active,long,"other",.05);
   const active=cap.s.cavernMulti!.schedule.active!;
   expect(active.ordinal).toBe(wave/5);ids.push(active.encounter);
   const saved=await updateChapterCavernPair(rev,{kind:"save-cavern",run:cap.s});
   rev=saved.campaign.revision;
   cap.s=sameRun((await readChapterCavernPair()).cavern.current!);
  }
  play(cap,15000,()=>cap.s.chapterFence===CAVERN_MULTI_STOP,long,"other",.05);
  expect(cap.s.phase).toBe("playing");
  expect(cap.s.stats.bosses).toBe(14);
  expect(cap.s.cavernMulti!.history).toHaveLength(8);
  await expect(updateChapterCavernPair(rev,{kind:"save-cavern",run:cap.s})).rejects.toThrow();
  const beforeCap=db.snapshot();db.fail(true);
  await expect(updateChapterCavernPair(rev,{kind:"settle-cavern",run:cap.s})).rejects.toThrow();
  expect(db.data).toEqual(beforeCap);db.fail(false);
  const finish=await updateChapterCavernPair(rev,{kind:"settle-cavern",run:cap.s});
  db.reopen();
  const closed=await readChapterCavernPair();
  const capUi=chapterResultDetails(closed.campaign,closed.continuation,cap.s,false,{ledger:closed.cavern,carrying:true})!;
  expect(capUi).toMatchObject({headline:"洞窟同局第70波挑战已完成",stars:0,previousBest:3,best:3,conditions:[]});
  expect(capUi.detail).toContain("第71波");
  expect(chapterResultDetails(closed.campaign,closed.continuation,undefined,false,{ledger:closed.cavern})).toEqual(capUi);
  expect(finish).toEqual(closed);expect(cavernInProgress(closed.cavern)).toBe(false);
  expect(ordinary(closed.campaign)).toEqual(won);
  expect(closed.cavern.receipts).toEqual([{id:id("2"),reason:"wave70",kills:cap.s.stats.kills,bosses:14,
   deltaKills:cap.s.stats.kills-standard.s.stats.kills,deltaBosses:10,dust:1440}]);
  expect(await readChapterSharedWallet()).toMatchObject({forest:476,cavern:2009,spent:0,balance:2485});
  expect(closed.cavern.current?.journey?.paidKills).toBe(0);
  expect(closed.cavern.current?.journey?.paidBosses).toBe(0);
  expect(forestDust(closed.continuation)).toBe(oldWallet);
  await expect(updateChapterCavernPair(closed.campaign.revision,{kind:"settle-cavern",run:cap.s})).rejects.toThrow();
  expect(db.opens).toEqual(Array(3).fill(CHAPTER_V2_DATABASE));
  const wrongAux={...closed.cavern,receipts:closed.cavern.receipts.map(x=>({...x,dust:x.dust+1}))};
  db.data.set(CHAPTER_CAVERN_KEY,wrongAux);
  await expect(updateChapterSlot(closed.campaign.revision,start("forest","c"),lane)).rejects.toThrow();
  expect(db.data.get(CHAPTER_CAVERN_KEY)).toEqual(wrongAux);
  expect(db.data.get("campaign")).toEqual(closed.campaign);
  console.log(JSON.stringify({seed,controls:"fixed-step World, no clock/phase jumps; explicit high damage / heal helpers",f,s,later,long,ids,
   joined:{hp:expected.player.hp,beforeHp:standard.s.player.hp,rng:expected.rng,level:expected.player.level,gold:expected.journey!.gold},
   standardPayment:closed.cavern.standard[0],sharedWalletAfterDeathAndSpend:spent,death:dead.cavern.receipts[0],cap:closed.cavern.receipts[0]}));
 }finally{vi.unstubAllGlobals();}
},180_000);


it("keeps one terminal field, with the existing short HUD and 44px Cavern result actions",()=>{
 const read=(f:string)=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
 const code=read("src/expeditionMain.ts"),html=read("expedition.html");
 // The real complete-edition result dialog contains the shared Cavern actions;
 // legacy rendering retains the same outer result host and short HUD reserve.
 expect(code).toContain('if(!box.isConnected)(liveResult.querySelector("[data-cp-result-extra]")??liveResult).append(box)');
 expect(read("src/ui/chapterProgressOverlay.ts")).toContain("cpResultExtra");
 expect(code).not.toContain("choices.append(box)");
 expect(code).toContain("drawChoices(s);drawShop(s);showLiveResult(s)");
 const returned=code.slice(code.indexOf("function returnCamp"),code.indexOf("async function adopt"));
 expect(returned).toContain("caveCarrying=false;caveStandard=false");
 expect(returned).toContain("showLiveResult();play.hidden=true;camp.hidden=false");
 expect(html).toContain("#chapter-live-result #chapter-cavern-result button{min-block-size:44px");
 expect(html).toContain("--chapter-result-hud-reserve:2.25rem");
 expect(html).toContain('id="chapter-home"');
});
