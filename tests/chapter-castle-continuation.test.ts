import {expect,it,vi} from "vitest";
import {chapterResultDetails} from "../src/ui/chapterResultDetails";
import {World} from "../src/core/world";
import {CASTLE_MULTI_MODE,CASTLE_MULTI_STOP} from "../src/core/chapterRules";
import {chapterAvailable,chapterResult} from "../src/core/chapterProgress";
import {buy,forge,price} from "../src/core/market";
import {ENEMIES} from "../src/data/content";
import {castleBellView} from "../src/core/castleBells";
import {CHAPTER_V2_DATABASE,decodeChapterRun,readChapterCastlePair,readChapterSharedWallet,updateChapterSlot,
 updateChapterCastlePair,updateChapterCavernPair,updateChapterGardenPair,updateChapterForestPair,updateChapterEditionPair} from "../src/services/expeditionStorage";
import {CHAPTER_CASTLE_KEY,canJoinCastle,castleInProgress,type CastleLedger} from "../src/services/chapterCastleContinuation";
import {CHAPTER_FOREST_KEY} from "../src/services/chapterForestContinuation";
import {CHAPTER_CAVERN_KEY} from "../src/services/chapterCavernContinuation";
import {CHAPTER_GARDEN_KEY} from "../src/services/chapterGardenContinuation";
import {chapterTalentPath, CHAPTER_ARMAMENT_TALENTS, CHAPTER_EXPEDITION_TALENTS, CHAPTER_GUARDIAN_TALENTS} from "../src/core/chapterForestTalents";
import {talents} from "../src/core/campaign";
import {tickRevival} from "../src/core/revival";
import type {Run} from "../src/core/types";
const clone=structuredClone;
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

const lane="chapters-v2" as const, dt=1/60,seed=2346;
const input={x:0,y:0,aim:{x:1800,y:1800}};
const read=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)),lane);
function play(w:World,until:()=>boolean,t:any,standard=false,targetable:(e:Run["enemies"][number])=>boolean=()=>true){
 const seen=new Set<number>();
 for(let i=0;i<100000&&!until();i++){
  const s=w.s;
  while(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);t.choices++;}
  if(standard&&!t.buy&&s.journey!.gold>=price(s,"bow")&&buy(s,"bow"))t.buy++;
  if(standard&&!t.forge&&s.journey!.gold>=price(s)&&forge(s,0))t.forge++;
  const near=standard&&s.wave?.number===20&&s.stats.bosses===4&&s.time>=s.wave.startedAt+s.wave.duration-.20;
  if(i%30===0&&s.player.hp<s.player.maxHp&&!near&&!t.chip){w.heal(s.player.maxHp);t.heals++;}
  if(standard&&!t.chip&&s.wave?.number===20&&s.stats.bosses===4&&s.time>=s.wave.startedAt+s.wave.duration-2&&s.player.invincible<=0){const hp=s.player.hp;w.hurt(410);t.chip=hp-s.player.hp;}
  for(const e of s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget&&targetable(e)){
    if(ENEMIES[e.kind].boss&&!seen.has(e.id)){seen.add(e.id);t.spawn.push([s.wave?.number,e.kind,e.id,s.time]);}
    w.damage(e,1e9,"lance",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});t.damage++;
  }
  w.step(dt,input);t.steps++;
 }
 expect(until(),JSON.stringify({phase:w.s.phase,wave:w.s.wave?.number,time:w.s.time})).toBe(true);
}
const tally=()=>({steps:0,heals:0,damage:0,choices:0,buy:0,forge:0,chip:0,spawn:[] as [number|undefined,string,number,number][]});

const stable=(x:string)=>x.repeat(32);
const start=(chapter:"forest"|"cavern"|"garden"|"castle",x:string,hero="ranger")=>({kind:"start" as const,chapter,mode:"standard" as const,hero,seed,id:stable(x)});
function fall(w:World) {
  while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
  for(let i=0;i<600&&w.s.player.invincible>0;i++)w.step(dt,input);
  expect(w.s.player.invincible).toBeLessThanOrEqual(0);
  w.hurt(1e9);
  for(let i=0;i<250&&w.s.phase==="dying";i++)tickRevival(w.s,dt);
  if(w.s.phase==="revive")w.declineRevival();
  expect(w.s.phase).toBe("dead");
}
it("pays Castle on its own qualified W20 and death/35 receipts without changing the three existing sources",async()=>{
  const db=mockIDB();
  try {
    const cleared=await readChapterCastlePair();
    await expect(updateChapterCastlePair(0,{kind:"continue-castle"})).rejects.toThrow();
    expect(cleared.castle).toEqual({version:2,standard:[],receipts:[]});
    await expect(updateChapterSlot(0,start("castle","7"),lane)).rejects.toThrow();
    let revision=0;
    // Unlock via actual controlled standard Worlds, in the normal chapter sequence.
    for(const [chapter,id] of [["forest","1"],["cavern","2"],["garden","3"]] as const){
      const a=await updateChapterSlot(revision,start(chapter,id),lane);
      const w=new World(read(a.current!));
      play(w,()=>w.s.phase==="victory",tally());
      expect(chapterResult(w.s)).toMatchObject({stars:3});
      revision=(await updateChapterSlot(a.revision,{kind:"settle",run:w.s},lane)).revision;
    }
    const prior=await readChapterSharedWallet();
    expect(prior).toMatchObject({forest:476,cavern:572,garden:642,castle:0,balance:1690});
    const peers=()=>[CHAPTER_FOREST_KEY,CHAPTER_CAVERN_KEY,CHAPTER_GARDEN_KEY].map(k=>clone(db.data.get(k)));
    const previousPeers=peers();
    const unlocked=db.snapshot();
    const gardenActive=await updateChapterGardenPair(revision,{kind:"continue-garden"});
    const occupied=db.snapshot();
    await expect(updateChapterCastlePair(gardenActive.campaign.revision,{kind:"continue-castle"})).rejects.toThrow(/其他接续/);
    await expect(updateChapterSlot(gardenActive.campaign.revision,start("castle","7"),lane)).rejects.toThrow(/庭院无尽/);
    await expect(updateChapterEditionPair(gardenActive.campaign.revision,{kind:"reset-forest-talents"})).rejects.toThrow(/庭院无尽/);
    expect(db.snapshot()).toEqual(occupied);
    db.replay(unlocked);
    const wrong=await updateChapterSlot(revision,start("castle","a","warrior"),lane);
    expect((await readChapterCastlePair()).castle.enrolled).toBeUndefined();
    await expect(updateChapterCastlePair(wrong.revision,{kind:"continue-castle"})).rejects.toThrow();
    db.replay(unlocked);
    // Real early death, zero dust, still a unique record and not eligible to join.
    const noKill=await updateChapterSlot(revision,start("castle","b"),lane);
    const lost=new World(read(noKill.current!));fall(lost);
    const zero=await updateChapterSlot(noKill.revision,{kind:"settle",run:lost.s},lane);
    expect((await readChapterCastlePair()).castle.standard).toEqual([
      {id:stable("b"),reason:"death",kills:0,bosses:0,starGain:0,dust:0},
    ]);
    expect(await updateChapterSlot(zero.revision,{kind:"settle",run:lost.s},lane)).toEqual(zero);
    db.replay(unlocked);
    const a=await updateChapterSlot(revision,start("castle","7"),lane);
    const initialPeers=peers();
    // The pre-existing ordinary start transition removes the previous Garden enrollment
    // but retains its paid history. Compare raw peer keys across Castle actions only.
    expect(initialPeers.slice(0,2)).toEqual(previousPeers.slice(0,2));
    expect(initialPeers[2]).toMatchObject({standard:(previousPeers[2] as {standard:unknown[]}).standard,receipts:[]});
    expect(await readChapterSharedWallet()).toMatchObject({...prior,revision:a.revision});

    const t=tally(),w=new World(read(a.current!));
    play(w,()=>w.s.phase==="victory",t,true);
    expect(t.spawn.map(x=>x[1])).toEqual(["eina","shion","mia","selena"]);
    expect(t).toMatchObject({steps:47776,damage:1830,choices:11,buy:1,forge:1});
    expect(chapterResult(w.s)).toMatchObject({stars:3,bosses:4,deaths:0});
    const std=read(w.s);
    expect(std.player.hp).toBeLessThan(std.player.maxHp);
    const open=db.snapshot();
    const previousVictoryTime=std.time;
    expect(previousVictoryTime).toBeGreaterThan(796);
    // Isolate the pre-release no-cohort path; real outcome is identical, but no new declaration was written.
    db.data.delete(CHAPTER_CASTLE_KEY);
    const old=await updateChapterSlot(a.revision,{kind:"settle",run:std},lane);
    expect((await readChapterCastlePair()).castle.standard).toEqual([]);
    const oldDetails=chapterResultDetails(old,undefined,std,false,undefined,undefined,{ledger:(await readChapterCastlePair()).castle})!;
    expect(oldDetails.stars).toBe(3);
    expect(oldDetails.unlocks.some(x=>x.key==="castle-continue")).toBe(false);
    await expect(updateChapterCastlePair(old.revision,{kind:"continue-castle"})).rejects.toThrow();
    db.replay(open);
    const withRevival=new World(read(a.current!));
    play(withRevival,()=>withRevival.s.stats.bosses===1,tally());
    while(withRevival.s.phase==="upgrade")expect(withRevival.choose(withRevival.s.choices[0])).toBe(true);
    for(let i=0;i<600&&withRevival.s.player.invincible>0;i++)withRevival.step(dt,input);
    expect(withRevival.s.player.invincible).toBeLessThanOrEqual(0);
    withRevival.hurt(1e9);
    for(let i=0;i<250&&withRevival.s.phase==="dying";i++)tickRevival(withRevival.s,dt);
    expect(withRevival.s.phase).toBe("revive");expect(withRevival.revive()).toBe(true);
    for(let i=0;i<250&&withRevival.s.phase==="reviving";i++)tickRevival(withRevival.s,dt);
    play(withRevival,()=>withRevival.s.phase==="victory",tally());
    const two=chapterResult(withRevival.s)!;
    expect(two).toMatchObject({stars:2,deaths:1,bosses:4});
    const lawfulTwo=await updateChapterSlot(a.revision,{kind:"settle",run:withRevival.s},lane);
    expect(canJoinCastle(lawfulTwo,(await readChapterCastlePair()).castle)).toBe(false);
    db.replay(open);
    const twoArchive=clone(a);twoArchive.progress.results.push({...two,id:stable("f")});db.data.set("campaign",twoArchive);
    await updateChapterSlot(a.revision,{kind:"settle",run:std},lane);
    expect((await readChapterCastlePair()).castle.standard[0]).toMatchObject({dust:467,starGain:1});
    db.replay(open);
    // Genuine test histories can contain only validated standard results. Check the previously
    // attained higher rank case with the actual same three-star outcome, no credit for old record.
    const historical=(id:string)=>({...chapterResult(std)!,id});
    const archive=clone(a);archive.progress.results.push(historical(stable("c")));db.data.set("campaign",archive);
    await updateChapterSlot(a.revision,{kind:"settle",run:std},lane);
    expect((await readChapterCastlePair()).castle.standard[0]).toMatchObject({dust:377,starGain:0});
    db.replay(open);
    db.fail(true);
    await expect(updateChapterSlot(a.revision,{kind:"settle",run:std},lane)).rejects.toThrow();
    expect(db.snapshot()).toEqual(open);
    db.fail(false);
    const stdRace=await Promise.allSettled([1,2].map(()=>updateChapterSlot(a.revision,{kind:"settle",run:std},lane)));
    expect(stdRace.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const authorized=await readChapterCastlePair();
    expect(canJoinCastle(authorized.campaign,authorized.castle)).toBe(true);
    const view=chapterResultDetails(authorized.campaign,authorized.continuation,std,false,undefined,undefined,{ledger:authorized.castle});
    expect(view?.unlocks.find(x=>x.key==="castle-continue")?.detail).toContain("第35波止");
    expect(view).toMatchObject({stars:3,best:3});
    expect(authorized.castle.standard).toEqual([{id:std.recordId,reason:"victory",kills:1830,bosses:4,starGain:3,dust:647}]);
    expect(await readChapterSharedWallet()).toMatchObject({...prior,revision:authorized.campaign.revision,castle:647,balance:2337});
    const paid=db.snapshot();
    // Bad amount or absent earlier proof cannot manufacture an available continuation or balance.
    const broken=clone(authorized.castle);broken.standard[0].dust++;
    db.data.set(CHAPTER_CASTLE_KEY,broken);
    await expect(readChapterSharedWallet()).rejects.toThrow();
    db.replay(paid);
    const missing:{standard:unknown[]}=clone(authorized.castle);missing.standard=[];
    db.data.set(CHAPTER_CASTLE_KEY,missing);
    await expect(updateChapterCastlePair(authorized.campaign.revision,{kind:"continue-castle"})).rejects.toThrow();
    db.replay(paid);
    const joining=await Promise.allSettled([1,2].map(()=>updateChapterCastlePair(authorized.campaign.revision,{kind:"continue-castle"})));
    expect(joining.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const live=await readChapterCastlePair();
    expect(castleInProgress(live.castle)).toBe(true);
    expect(live.campaign).toEqual({...authorized.campaign,revision:authorized.campaign.revision+1});
    const expected=clone(std);
    expected.mode="endless";expected.phase="playing";expected.chapterRoundMode=CASTLE_MULTI_MODE;expected.player.hp=expected.player.maxHp;
    expect(live.castle.current).toEqual(read(expected));
    expect(peers()).toEqual(initialPeers);
    const protectedCopy=db.snapshot();
    for(const operation of [
      ()=>updateChapterSlot(live.campaign.revision,start("garden","d"),lane),
      ()=>updateChapterSlot(live.campaign.revision,{kind:"restore-backup"},lane),
      ()=>updateChapterCavernPair(live.campaign.revision,{kind:"continue-cavern"}),
      ()=>updateChapterGardenPair(live.campaign.revision,{kind:"continue-garden"}),
      ()=>updateChapterForestPair(live.campaign.revision,{kind:"continue-forest"}),
      ()=>updateChapterCastlePair(live.campaign.revision,{kind:"continue-castle"}),
    ])await expect(operation()).rejects.toThrow();
    expect(db.snapshot()).toEqual(protectedCopy);
    const next=new World(read(live.castle.current!)), c=tally();
    play(next,()=>next.s.wave?.number===21,c);
    let handoff=await updateChapterCastlePair(live.campaign.revision,{kind:"save-castle",run:next.s});
    const mismatch=read(next.s);mismatch.recordId=stable("e");
    await expect(updateChapterCastlePair(handoff.campaign.revision,{kind:"save-castle",run:mismatch})).rejects.toThrow();
    db.reopen();
    expect((await readChapterCastlePair()).castle.current).toEqual(read(next.s));
    play(next,()=>next.s.castleMulti?.schedule.active?.ordinal===5,c);
    expect(next.s.castleMulti?.schedule.active?.encounter).toBe("eina");
    handoff=await updateChapterCastlePair(handoff.campaign.revision,{kind:"save-castle",run:next.s});
    const near25=db.snapshot();
    const dead=new World(read(next.s));fall(dead);
    expect(dead.s.stats.bosses).toBe(4);
    const deathRace=await Promise.allSettled([1,2].map(()=>updateChapterCastlePair(handoff.campaign.revision,{kind:"settle-castle",run:dead.s})));
    expect(deathRace.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const finalDeath=await readChapterCastlePair();
    const delta=dead.s.stats.kills-1830, deathDust=Math.floor(delta*41/320);
    expect(finalDeath.castle.receipts).toEqual([{id:std.recordId,reason:"death",kills:dead.s.stats.kills,bosses:4,deltaKills:delta,deltaBosses:0,dust:deathDust}]);
    expect(await readChapterSharedWallet()).toMatchObject({castle:647+deathDust,balance:2337+deathDust});
    await expect(updateChapterCastlePair(finalDeath.campaign.revision,{kind:"settle-castle",run:dead.s})).rejects.toThrow();
    expect(peers()).toEqual(initialPeers);
    const deathView=chapterResultDetails(finalDeath.campaign,finalDeath.continuation,dead.s,false,undefined,undefined,{ledger:finalDeath.castle,carrying:true});
    expect(deathView).toMatchObject({stars:0,best:3,headline:"城堡同局无尽已结束"});
    db.replay(near25);
    play(next,()=>next.s.castleMulti?.schedule.active?.ordinal===6,c);
    expect(next.s.castleMulti?.schedule.active?.encounter).toBe("pudding");
    play(next,()=>next.s.castleMulti?.schedule.active?.ordinal===7,c);
    const twins=next.s.castleMulti!.schedule.active!;
    expect(twins.encounter).toBe("twins");expect(twins.actors.map(z=>z.kind)).toEqual(["narlie","noya"]);
    const first=twins.actors[0].id, second=twins.actors[1].id;
    play(next,()=>next.s.castleMulti!.defeated.includes(first),c,false,e=>e.id!==second);
    expect(next.s.stats.bosses).toBe(6);
    expect(next.s.enemies.some(e=>e.id===second&&e.hp>0)).toBe(true);
    handoff=await updateChapterCastlePair(handoff.campaign.revision,{kind:"save-castle",run:next.s});
    db.reopen();
    const again=new World(read((await readChapterCastlePair()).castle.current!));
    expect(again.s.castleMulti!.schedule.active).toEqual(twins);
    expect(again.s.castleMulti!.defeated).toEqual([first]);
    play(again,()=>again.s.chapterFence===CASTLE_MULTI_STOP,c);
    const limit=read(again.s);
    expect(limit.phase).toBe("playing");expect(limit.wave?.number).toBe(35);expect(limit.stats.bosses).toBe(7);
    for(let i=0;i<100;i++)again.step(dt,input);
    expect(read(again.s)).toEqual(limit);
    await expect(updateChapterCastlePair(handoff.campaign.revision,{kind:"save-castle",run:limit})).rejects.toThrow();
    const end=await updateChapterCastlePair(handoff.campaign.revision,{kind:"settle-castle",run:limit});
    const payment=end.castle.receipts[0],dk=limit.stats.kills-1830;
    expect(payment).toEqual({id:std.recordId,reason:"wave35",kills:limit.stats.kills,bosses:7,deltaKills:dk,deltaBosses:3,dust:Math.floor((dk+576)*41/320)});
    expect(end.campaign.progress.results).toEqual(authorized.campaign.progress.results);
    const capView=chapterResultDetails(end.campaign,end.continuation,limit,false,undefined,undefined,{ledger:end.castle,carrying:true});
    expect(capView).toMatchObject({stars:0,best:3,headline:"城堡同局第35波挑战已完成"});
    expect(capView?.detail).toContain("第36波及之后未开放");
    expect(chapterResultDetails(end.campaign,end.continuation,limit,false,undefined,undefined,{ledger:end.castle})).toBeUndefined();
    expect(chapterResultDetails(end.campaign,end.continuation,undefined,false,undefined,undefined,{ledger:end.castle})).toEqual(capView);
    expect(peers()).toEqual(initialPeers);
    db.reopen();
    expect((await readChapterCastlePair()).castle).toEqual(end.castle);
    const bad=clone(end.castle) as unknown as {receipts:{reason:string}[]};bad.receipts[0].reason="wave70";
    db.data.set(CHAPTER_CASTLE_KEY,bad);
    await expect(readChapterCastlePair()).rejects.toThrow();
    db.data.set(CHAPTER_CASTLE_KEY,end.castle);
    const wallet=await readChapterSharedWallet();
    const plan=chapterTalentPath({},wallet.balance)[0];
    const trainRace=await Promise.allSettled([1,2].map(()=>updateChapterEditionPair(wallet.revision,{kind:"train-forest-talent",talent:plan.key})));
    expect(trainRace.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const spent=await readChapterSharedWallet();
    expect(spent.castle).toBe(647+payment.dust);
    expect(spent.spent).toBe(plan.fee);
    expect(spent.balance).toBe(wallet.balance-plan.fee);
    const sourceEnd=await readChapterCastlePair();
    const regular=await updateChapterSlot(sourceEnd.campaign.revision,{kind:"start",chapter:"castle",hero:"ranger",mode:"endless",roundMode:CASTLE_MULTI_MODE,seed,id:stable("d")},lane);
    expect(regular.current?.wave?.number).toBe(1);
    const afterNew=await readChapterCastlePair();
    expect(afterNew.castle.current).toBeUndefined();
    expect(afterNew.castle.receipts).toEqual(sourceEnd.castle.receipts);
    expect(await readChapterSharedWallet()).toEqual({...spent,revision:regular.revision});

    // Four genuine paid ledgers provide the budget. Leave both current and backup
    // of a native Forest attempt in storage; refund only changes the camp ledger.
    let profile=await readChapterCastlePair();
    for(const talent of ["bounty","study","draw","magnet","rewrite","capital","bounty"] as const)
      profile=await updateChapterEditionPair(profile.campaign.revision,{kind:"train-forest-talent",talent});
    const high={capital:5,bounty:5,interest:1,trophy:1,discount:5,fortune:1,study:5,draw:3,magnet:1,rewrite:1};
    for(const talent of CHAPTER_EXPEDITION_TALENTS)
      for(let n=profile.continuation.talents?.[talent]??0;n<high[talent];n++)
        profile=await updateChapterEditionPair(profile.campaign.revision,{kind:"train-forest-talent",talent});
    expect(profile.continuation.talents).toEqual(high);
    const current=await updateChapterSlot(profile.campaign.revision,start("forest","f"),lane);
    const native=new World(read(current.current!));
    native.step(1/60,{x:0,y:0});
    const checkpoint=await updateChapterSlot(current.revision,{kind:"save",run:native.s},lane);
    const previouslyPaid=await readChapterSharedWallet(), snapshots=await readChapterCastlePair();
    expect(previouslyPaid.spent).toBe(2235);
    expect(previouslyPaid.balance).toBe(wallet.balance-2235);
    expect(checkpoint.current?.journey?.ranks).toEqual(high);
    expect(checkpoint.backup?.journey?.ranks).toEqual(checkpoint.current?.journey?.ranks);
    const reset={kind:"reset-forest-talents"} as const;
    const preReset=db.snapshot(),writeRev=checkpoint.revision;
    db.fail(true);
    await expect(updateChapterEditionPair(writeRev,reset)).rejects.toThrow();
    expect(db.snapshot()).toEqual(preReset);
    db.fail(false);
    const resets=await Promise.allSettled([updateChapterEditionPair(writeRev,reset),updateChapterEditionPair(writeRev,reset)]);
    expect(resets.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const resetState=await readChapterCastlePair();
    expect(resetState.campaign).toEqual({...snapshots.campaign,revision:writeRev+1});
    expect(resetState.continuation).toEqual({...snapshots.continuation,talents:{}});
    expect([resetState.cavern,resetState.garden,resetState.castle]).toEqual([snapshots.cavern,snapshots.garden,snapshots.castle]);
    db.reopen();
    const reloaded=await readChapterSharedWallet();
    expect(reloaded).toEqual({...previouslyPaid,revision:writeRev+1,spent:0,balance:wallet.balance});
    const afterReset=db.snapshot();
    expect(await updateChapterEditionPair(reloaded.revision,reset)).toEqual(resetState);
    expect(db.snapshot()).toEqual(afterReset);
    const back=await updateChapterSlot(reloaded.revision,{kind:"restore-backup"},lane);
    expect(back.current?.journey?.ranks).toEqual(checkpoint.backup?.journey?.ranks);
    expect(await readChapterSharedWallet()).toEqual({...reloaded,revision:back.revision});
    const freshAfterReset=await updateChapterSlot(back.revision,start("forest","e"),lane);
    expect(freshAfterReset.current?.journey).toMatchObject({gold:150,ranks:{}});
    expect(await readChapterSharedWallet()).toEqual({...reloaded,revision:freshAfterReset.revision});
    console.info("FOREST_TALENT_SHARED_RESET",JSON.stringify({paid:previouslyPaid,refunded:reloaded,
      retained:back.current?.journey?.ranks,fresh:freshAfterReset.current?.journey?.ranks}));

    // Exercise both branches and the original CAS on all four real receipts, not a fabricated dust balance.
    const original=await readChapterCastlePair();
    const oldSnapshot=original.campaign.current;
    let armed=await updateChapterEditionPair(original.campaign.revision,{kind:"train-forest-talent",talent:"capital"});
    const arm={power:5,rapid:5,smith:5,arsenal:1,salvage:1,omen:1,crit:5,speed:5,haste:1,precision:5};
    for(const talent of CHAPTER_ARMAMENT_TALENTS)
      for(let rank=0;rank<arm[talent];rank++)
        armed=await updateChapterEditionPair(armed.campaign.revision,{kind:"train-forest-talent",talent});
    expect(armed.continuation.talents).toEqual({capital:1,...arm});
    expect(armed.campaign.current).toEqual(oldSnapshot);
    const purchased=await readChapterSharedWallet();
    expect(purchased).toEqual({...reloaded,revision:armed.campaign.revision,spent:2550,balance:242});
    expect([armed.cavern,armed.garden,armed.castle]).toEqual([original.cavern,original.garden,original.castle]);
    expect([armed.continuation.standard,armed.continuation.endless]).toEqual([original.continuation.standard,original.continuation.endless]);
    const newArmed=await updateChapterSlot(armed.campaign.revision,start("forest","6"),lane);
    expect(newArmed.current?.journey).toMatchObject({gold:185,ranks:{capital:1,...arm},growth:{offers:{source:"talent"}}});
    expect(newArmed.current?.player.weapons.bow).toBe(2);
    const keep=await readChapterCastlePair();
    const armWash=await Promise.allSettled([updateChapterEditionPair(newArmed.revision,reset),updateChapterEditionPair(newArmed.revision,reset)]);
    expect(armWash.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    db.reopen();
    const lastWallet=await readChapterSharedWallet(),last=await readChapterCastlePair();
    expect(lastWallet).toEqual({...purchased,revision:newArmed.revision+1,spent:0,balance:2792});
    expect(last.campaign.current).toEqual(keep.campaign.current);
    expect(last.campaign.backup).toEqual(keep.campaign.backup);
    expect(last.campaign.progress).toEqual(keep.campaign.progress);
    expect([last.cavern,last.garden,last.castle]).toEqual([keep.cavern,keep.garden,keep.castle]);
    expect(await updateChapterEditionPair(lastWallet.revision,reset)).toEqual(last);
    console.info("ARMAMENT_SHARED_WALLET",JSON.stringify({before:purchased,after:lastWallet,
      openingRetained:last.campaign.current?.journey?.growth?.offers?.source}));
    // Live-settled four-map receipts are sufficient for Guardian and a cross-branch portion.
    let guarded=last;
    for(const talent of CHAPTER_GUARDIAN_TALENTS)
      for(let rank=0;rank<talents[talent][1];rank++)
        guarded=await updateChapterEditionPair(guarded.campaign.revision,{kind:"train-forest-talent",talent});
    for(const talent of ["capital","power"] as const)
      guarded=await updateChapterEditionPair(guarded.campaign.revision,{kind:"train-forest-talent",talent});
    expect(guarded.campaign.current).toEqual(last.campaign.current);
    const guardWallet=await readChapterSharedWallet();
    expect(guardWallet).toEqual({...lastWallet,revision:guarded.campaign.revision,spent:1515,balance:1277});
    const freshGuard=await updateChapterSlot(guarded.campaign.revision,start("forest","8"),lane);
    expect(freshGuard.current?.journey?.ranks).toEqual(guarded.continuation.talents);
    expect(freshGuard.current?.player.shield).toBe(24);
    expect(freshGuard.current?.revival).toMatchObject({remaining:1,earned:1,deaths:0});
    const guardWash=await Promise.allSettled([1,2].map(()=>updateChapterEditionPair(freshGuard.revision,reset)));
    expect(guardWash.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    const guardFinal=await readChapterCastlePair(), refunded=await readChapterSharedWallet();
    expect(guardFinal.campaign.current).toEqual(freshGuard.current);
    expect(guardFinal.campaign.backup).toEqual(freshGuard.backup);
    expect(guardFinal.continuation).toEqual({...guarded.continuation,eligible:freshGuard.current!.recordId,talents:{}});
    expect([guardFinal.cavern,guardFinal.garden,guardFinal.castle]).toEqual([last.cavern,last.garden,last.castle]);
    expect(refunded).toEqual({...lastWallet,revision:freshGuard.revision+1});
    console.info("GUARDIAN_SHARED_WALLET",JSON.stringify({paid:guardWallet,refunded,retained:guardFinal.campaign.current?.journey?.ranks}));

    // Separate controlled history fixture hits exactly 6210 without sixteen extra playthroughs.
    // The appended rows are synthetic and are not used as player or naturally earned evidence.
    const guardHistoryFixture=Array.from({length:16},(_,i)=>{
      const dust=i===15?223:213;
      return {id:(900+i).toString(16).padStart(32,"0"),kills:16*(dust-93),bosses:4,starGain:0,dust};
    });
    const persisted=db.snapshot();
    const fullCampaign={...guardFinal.campaign,progress:{...guardFinal.campaign.progress,results:[
      ...guardFinal.campaign.progress.results,...guardHistoryFixture.map(x=>({
        id:x.id,chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.25,
      } as const)),
    ]}};
    db.data.set("campaign",fullCampaign);
    db.data.set(CHAPTER_FOREST_KEY,{...guardFinal.continuation,standard:[...guardFinal.continuation.standard,...guardHistoryFixture]});
    const exact=await readChapterSharedWallet();
    expect(exact.balance).toBe(6210);
    let all=await readChapterCastlePair();
    for(const talent of [...CHAPTER_EXPEDITION_TALENTS,...CHAPTER_ARMAMENT_TALENTS,...CHAPTER_GUARDIAN_TALENTS])
      for(let rank=0;rank<talents[talent][1];rank++)
        all=await updateChapterEditionPair(all.campaign.revision,{kind:"train-forest-talent",talent});
    const fullyPaid=await readChapterSharedWallet();
    expect(fullyPaid).toEqual({...exact,revision:all.campaign.revision,spent:6210,balance:0});
    expect(Object.values(all.continuation.talents!).reduce((n,rank)=>n+rank,0)).toBe(79);
    expect(await readChapterCastlePair()).toEqual(all);
    const allReset=await Promise.allSettled([1,2].map(()=>updateChapterEditionPair(fullyPaid.revision,reset)));
    expect(allReset.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
    db.reopen();
    const resetWallet=await readChapterSharedWallet(),resetFull=await readChapterCastlePair();
    expect(resetWallet).toEqual({...exact,revision:fullyPaid.revision+1});
    expect(resetFull.campaign).toEqual({...all.campaign,revision:fullyPaid.revision+1});
    expect(resetFull.continuation).toEqual({...all.continuation,talents:{}});
    expect([resetFull.cavern,resetFull.garden,resetFull.castle]).toEqual([all.cavern,all.garden,all.castle]);
    expect(await updateChapterEditionPair(resetWallet.revision,reset)).toEqual(resetFull);
    console.info("GUARDIAN_FULL_TREE_BOUNDARY_FIXTURE",JSON.stringify({paid:fullyPaid,reset:resetWallet,rankCount:79,addedSyntheticSettlements:guardHistoryFixture.length}));
    db.replay(persisted);
    expect(new Set(db.opens)).toEqual(new Set([CHAPTER_V2_DATABASE]));
    // Evidence is emitted to the test log, not an out-of-tree location or a fixture served by Pages.
    console.info("CASTLE_PAID_RECEIPTS",JSON.stringify({standard:authorized.castle.standard[0],death:finalDeath.castle.receipts[0],cap:payment,sharedBefore:wallet,sharedSpent:spent,owners:limit.castleMulti!.history.map(x=>x.receipt)}));
  } finally {vi.unstubAllGlobals();}
},300000);
