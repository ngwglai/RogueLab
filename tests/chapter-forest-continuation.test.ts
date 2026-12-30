import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {forgeForest,grantForestCard} from "../src/core/forestRewards";
import {tickRevival} from "../src/core/revival";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {chapterBest} from "../src/core/chapterProgress";
import {CHAPTER_V2_DATABASE,readChapterForestPair,updateChapterForestPair,updateChapterSlot,decodeChapterSlot,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {applyForestAction,CHAPTER_FOREST_KEY,decodeForestLedger,emptyForestLedger,forestDust,forestInProgress,transitionForestWithCampaign} from "../src/services/chapterForestContinuation";
import {decodeChapterRun} from "../src/services/expeditionStorage";
const start={kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:126,id:"1".repeat(32)} as const;
const other={...start,id:"2".repeat(32)};
const dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}};
function advance(w:World,until:()=>boolean){
 for(let i=0;i<60000&&!until();i++){
  while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
  if(i%20===0)w.heal(w.s.player.maxHp);
  for(const e of w.s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget)
   w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
  w.step(dt,input);
 }
 expect(until()).toBe(true);
}
function win(world:World){
 expect(grantForestCard(world.s,"golden_rule","positive")).toBe(true);
 expect(forgeForest(world.s,0)).toBe(true);
 advance(world,()=>world.s.phase==="victory");
 const {s}=world;const away={x:s.player.x+160,y:s.player.y+60};
 expect(spawn(world,"crawler",away)).toBeDefined();
 world.shoot(away,{x:1,y:0},9,"enemy","crawler",true);
 s.player.hp-=4;
 return s;
}
function mockIDB(){
 const committed=new Map<string,unknown>();
 const names:string[]=[];
 let fail=false, tail=Promise.resolve();
 vi.stubGlobal("indexedDB",{open(name:string){
  names.push(name);
  const req={result:{transaction(_store:string,mode:string){
   const prev=tail;let finish:()=>void=()=>{};
   tail=new Promise<void>(r=>{finish=r;});
   const gets:{key:string;req:{result:unknown;onsuccess?:()=>void}}[]=[];
   const writes=new Map<string,unknown>();let aborted=false;
   const tx={
    oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,
    abort(){aborted=true;},
    objectStore(){return {
     get(key:string){const req:{result:unknown;onsuccess?:()=>void}={result:undefined};gets.push({key,req});return req;},
     put(v:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,structuredClone(v));},
    };},
   };
   void prev.then(()=>{
    for(const {key,req} of gets){req.result=structuredClone(committed.get(key));req.onsuccess?.();}
    if(!aborted&&!fail){for(const [k,v] of writes)committed.set(k,v);tx.oncomplete?.();}else tx.onabort?.();
    finish();
   });
   return tx;
  }},onsuccess:undefined as (()=>void)|undefined};
  queueMicrotask(()=>req.onsuccess?.());return req;
 }});
 return {committed, names, fail:(value:boolean)=>{fail=value;}};
}
it("preserves the same-version v2 checkpoint and stars, serializes continue/settle across tabs and credits a real controlled World delta once",async()=>{
 const db=mockIDB();
 try {
  expect((await readChapterForestPair()).campaign).toEqual(emptyChapterSlot());
  const enrolled=await updateChapterForestPair(0,start);
  const won=win(new World(enrolled.campaign.current!));
  expect(enrolled.campaign.current?.chapterCardPool).toBe(CHAPTER_V2_CARD_POOL);
  expect(won.stats.bosses).toBe(4);
  db.fail(true);
  await expect(updateChapterForestPair(1,{kind:"settle",run:won})).rejects.toThrow();
  db.fail(false);
  const uncommitted=await readChapterForestPair();
  expect(uncommitted.campaign.progress.results).toHaveLength(0);
  expect(forestDust(uncommitted.continuation!)).toBe(0);
  const attempts=await Promise.allSettled([updateChapterForestPair(1,{kind:"settle",run:won}),updateChapterForestPair(1,{kind:"settle",run:won})]);
  expect(attempts.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const terminal=await readChapterForestPair(),basis=terminal.continuation!.standard[0];
  expect(chapterBest(terminal.campaign.progress,"forest")).toBe(3);
  expect(basis.dust).toBe(Math.floor(won.stats.kills/16+48)+315);
  const joins=await Promise.allSettled([updateChapterForestPair(2,{kind:"continue-forest"}),updateChapterForestPair(2,{kind:"continue-forest"})]);
  expect(joins.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const joined=await readChapterForestPair(), r=joined.continuation!.current!;
  expect(joined.campaign).toEqual({...terminal.campaign,revision:3});
  expect(decodeChapterSlot(db.committed.get("campaign"),"chapters-v2").current?.phase).toBe("victory");
  expect(forestInProgress(joined.continuation)).toBe(true);
  const expected=structuredClone(terminal.campaign.current!);
  expected.mode="endless";expected.phase="playing";expected.player.hp=expected.player.maxHp;
  expected.journey!.paidKills=basis.kills;expected.journey!.paidBosses=basis.bosses;
  expect(r).toEqual(expected);
  await expect(updateChapterForestPair(3,other)).rejects.toThrow();
  await expect(updateChapterForestPair(3,{kind:"restore-backup"})).rejects.toThrow();
  const preCamp=new World(structuredClone(r));
  advance(preCamp,()=>preCamp.s.wave!.number>=21);
  const camp=await updateChapterForestPair(3,{kind:"save-forest",run:preCamp.s});
  const reopened=await readChapterForestPair();
  expect(reopened).toEqual(camp);
  expect(reopened.campaign.current).toEqual(terminal.campaign.current);
  expect(reopened.campaign.backup).toEqual(terminal.campaign.backup);
  expect(reopened.continuation?.current?.wave?.number).toBe(21);
  expect(reopened.continuation?.current?.journey?.paidKills).toBe(basis.kills);
  await expect(updateChapterForestPair(3,{kind:"save-forest",run:r})).rejects.toThrow();
  await expect(updateChapterForestPair(4,{kind:"save-forest",run:r})).rejects.toThrow();
  const w=new World(structuredClone(reopened.continuation!.current!));advance(w,()=>w.s.stats.bosses===5);
  expect(w.s.wave?.number).toBe(25);
  while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
  w.s.player.invincible=0;w.hurt(1e9);
  for(let i=0;i<150&&w.s.phase==="dying";i++)tickRevival(w.s,dt);
  if(w.s.phase==="revive")w.declineRevival();
  expect(w.s.phase).toBe("dead");
  await expect(updateChapterForestPair(4,{kind:"save-forest",run:w.s})).rejects.toThrow();
  const settlement={kind:"settle-forest",run:w.s} as const;
  const endings=await Promise.allSettled([updateChapterForestPair(4,settlement),updateChapterForestPair(4,settlement)]);
  expect(endings.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const finished=await readChapterForestPair();
  expect(forestInProgress(finished.continuation)).toBe(false);
  expect(finished.continuation!.endless).toMatchObject([{id:start.id,starGain:0,dust:Math.floor((w.s.stats.kills-basis.kills)/16+12)}]);
  expect(finished.campaign.progress).toEqual(terminal.campaign.progress);
  expect(finished.campaign.current).toEqual(terminal.campaign.current);
  expect(finished.campaign.backup).toEqual(terminal.campaign.backup);
  await expect(updateChapterForestPair(5,settlement)).rejects.toThrow();
  const damaged={...finished.continuation,version:99};
  db.committed.set(CHAPTER_FOREST_KEY,damaged);
  const intactCampaign=structuredClone(db.committed.get("campaign"));
  await expect(readChapterForestPair()).rejects.toThrow();
  await expect(updateChapterForestPair(5,other)).rejects.toThrow();
  await expect(updateChapterSlot(5,other,"chapters-v2")).rejects.toThrow();
  expect(db.committed.get(CHAPTER_FOREST_KEY)).toEqual(damaged);
  expect(db.committed.get("campaign")).toEqual(intactCampaign);
  db.committed.delete(CHAPTER_FOREST_KEY);
  await expect(readChapterForestPair()).rejects.toThrow(/不完整/);
  await expect(updateChapterForestPair(5,other)).rejects.toThrow(/不完整/);
  expect(db.committed.get("campaign")).toEqual(intactCampaign);
  expect(db.committed.has(CHAPTER_FOREST_KEY)).toBe(false);
  expect(db.names).toEqual([CHAPTER_V2_DATABASE]);
 } finally {vi.unstubAllGlobals();}
});
it("never pays the same-version terminal without its earned eligibility",()=>{
 const old=nextChapterSlot(emptyChapterSlot(),0,start,"chapters-v2");
 const unmarked=emptyForestLedger(), r=structuredClone(old.current!);
 expect(()=>applyForestAction(old,unmarked,{kind:"continue-forest"},v=>decodeChapterRun(v,"chapters-v2"))).toThrow();
 const won=win(new World(r)),record=nextChapterSlot(old,1,{kind:"settle",run:won},"chapters-v2");
 expect(transitionForestWithCampaign(old,record,unmarked,"settle")).toEqual(unmarked);
 expect(forestDust(decodeForestLedger(record,undefined,v=>decodeChapterRun(v,"chapters-v2")))).toBe(0);
});
