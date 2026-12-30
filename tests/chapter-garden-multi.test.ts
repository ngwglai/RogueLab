import { describe,expect,it } from "vitest";
import { chapterBest,readChapterProgress,type ChapterResult } from "../src/core/chapterProgress";
import { CAVERN_MULTI_MODE,CAVERN_MULTI_STOP,GARDEN_25_FENCE,GARDEN_MULTI_MODE,GARDEN_MULTI_STOP,chapterModeScope,gardenRecurringEligible } from "../src/core/chapterRules";
import { gardenBorrowedCavern,gardenMultiRoute } from "../src/core/cavern25Context";
import { encounterPool } from "../src/data/endlessEncounterRoster";
import { selectEncounter } from "../src/core/endlessEncounterSchedule";
import { activeForestSolids } from "../src/core/forestGeometry";
import { ENEMIES } from "../src/data/content";
import { World } from "../src/core/world";
import { newWave } from "../src/core/waves";
import { decodeGardenQa } from "../src/services/gardenQaStorage";
import { decodeCavernQa } from "../src/services/cavernQaStorage";
import { decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot } from "../src/services/expeditionStorage";
import { saveRun,validateRun } from "../src/services/storage";
import { createRun } from "../src/core/create";
import type { Input,Run } from "../src/core/types";

const seed=476, dt=1/60, input:Input={x:0,y:0,aim:{x:1800,y:1800}};
const id=(n:number)=>n.toString(16).padStart(32,"0");
const read=(r:unknown)=>decodeChapterRun(JSON.parse(JSON.stringify(r)));
function allowed(stars:2|3=3){
 const entry=(chapter:ChapterResult["chapter"],n:number,score=3):ChapterResult=>({id:id(n),chapter,hero:"ranger",
   mode:"standard",victory:true,stars:score,bosses:4,deaths:score===2?1:0,seconds:797});
 return {...emptyChapterSlot(),progress:readChapterProgress({version:1,results:[entry("forest",1),entry("cavern",2),entry("garden",3,stars)]})};
}
const start=(slot=allowed(),series=true)=>nextChapterSlot(slot,slot.revision,{kind:"start",chapter:"garden",hero:"ranger",
 mode:"endless",seed,id:id(9),...(series?{roundMode:GARDEN_MULTI_MODE}:{})});
const save=(slot:ChapterSlot,s:Run)=>decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(slot,slot.revision,{kind:"save",run:s}))));
function before24(s:Run){
 const w=s.wave=newWave(24,0);w.status="active";w.announced=true;w.processed=w.spawned=w.budget;
 s.time=w.duration-.12;s.bossIndex=4;s.stats.bosses=4;s.player.weaponTimers.bow=1000;
 return s;
}
function choose(w:World){
 for(let i=0;w.s.phase==="upgrade";i++) {expect(i).toBeLessThan(30);expect(w.choose(w.s.choices[0])).toBe(true);}
}
function hit(w:World,id:number){
 const e=w.s.enemies.find(x=>x.id===id)!;
 expect(e?.hp).toBeGreaterThan(0);
 w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
}
function seek(w:World,f:()=>boolean,limit=1000){
 for(let i=0;i<limit&&!f();i++){choose(w);if(i%25===0)w.heal(w.s.player.maxHp);w.step(dt,input);}
 expect(f()).toBe(true);
}
describe("Garden recurring chapter authority",()=>{
 it("requires earned route eligibility and creates only a separate new Garden campaign at wave 1",()=>{
  expect(gardenRecurringEligible("garden","ranger","endless")).toBe(true);
  expect(chapterModeScope("garden","ranger","endless",true,GARDEN_MULTI_MODE)).toContain("每5波");
  expect(()=>start(emptyChapterSlot())).toThrow();
  expect(()=>start(allowed(2))).toThrow();
  const slot=allowed();
  for(const [chapter,hero,mode,roundMode] of [
   ["cavern","ranger","endless",GARDEN_MULTI_MODE], ["castle","ranger","endless",GARDEN_MULTI_MODE],
   ["garden","warrior","endless",GARDEN_MULTI_MODE],["garden","ranger","standard",GARDEN_MULTI_MODE],
   ["garden","ranger","endless",CAVERN_MULTI_MODE],
  ] as const) expect(()=>nextChapterSlot(slot,slot.revision,{kind:"start",chapter,hero,mode,roundMode,seed,id:id(9)})).toThrow();
  const fresh=start(),old=start(allowed(),false);
  expect(fresh.current).toMatchObject({chapterRoundMode:GARDEN_MULTI_MODE,time:0,wave:{number:1}});
  expect(fresh.current!.gardenMulti).toBeUndefined();
  expect(()=>save(old,fresh.current!)).toThrow();expect(()=>save(fresh,old.current!)).toThrow();
  for(const fn of [validateRun,decodeGardenQa,decodeCavernQa,saveRun])
   expect(()=>fn(fresh.current!)).toThrow();
  // An ordinary public slot is neither injected nor parsed as the new private run.
  expect(()=>decodeChapterRun(createRun("standard","ranger",19))).toThrow();
  const a=new World(read(fresh.current)),b=new World(read(old.current));
  for(let i=0;i<120;i++){a.step(dt,input);b.step(dt,input);}
  const {chapterRoundMode:_,...without}=a.s;expect(without).toEqual(b.s);
  const pool=encounterPool("garden");
  expect(pool).toHaveLength(12);
  expect(pool.some(x=>x.home==="castle")).toBe(false);
 });
 it("retains old single-25 terminal and never loads it into a recurring run",()=>{
  const opt=start(allowed(),false),w=new World(before24(read(opt.current)));
  seek(w,()=>!!w.s.garden25?.schedule.active);
  expect(w.s.gardenMulti).toBeUndefined();
  const original=save(opt,w.s),a=w.s.garden25!.schedule.active!;
  hit(w,a.actors[0].id);w.step(dt,input);
  for(let i=0;i<2300&&!w.s.chapterFence;i++){
   choose(w);
   for(const e of w.s.enemies)if(!ENEMIES[e.kind].boss&&e.hp>0)
    w.damage(e,1e9,"bow",false);
   w.step(.05,input);
  }
  expect(w.s.chapterFence).toBe(GARDEN_25_FENCE);
  const sealed=decodeChapterSlot(nextChapterSlot(original,original.revision,{kind:"settle",run:w.s}));
  const bad=structuredClone(sealed.current!);bad.chapterRoundMode=GARDEN_MULTI_MODE;
  expect(()=>read(bad)).toThrow();expect(()=>save(start(),sealed.current!)).toThrow();
  expect(()=>nextChapterSlot(sealed,sealed.revision,{kind:"restore-backup"})).toThrow();
  const raw=JSON.stringify(sealed.current),stopped=new World(read(sealed.current));
  stopped.step(dt,input);expect(JSON.stringify(stopped.s)).toBe(raw);
 });
 it("guarded real World from a controlled late-24 fixture reaches wave 70, with same restored owners, ecology and once-only result",()=>{
  let slot=start(),w=new World(before24(read(slot.current)));
  const terrain=structuredClone(w.s.rocks), seen=new Map<number,NonNullable<Run["gardenMulti"]>["history"][number]["receipt"]>();
  let observedBox=false,observedLenses=false,observedRoot=false,observedAili=false,observedRegular=false;
  for(let i=0;i<53000&&!w.s.chapterFence;i++){
   const s=w.s;
   if(i%23===0)w.heal(s.player.maxHp);
   choose(w);
   if(s.wave?.number===53&&!observedRegular){
    observedRegular=true;expect(s.gardenMulti?.schedule.active).toBeUndefined();
    slot=save(slot,s);w=new World(read(slot.current));
   }
   const live=w.s.gardenMulti?.schedule.active;
   if(live&&!seen.has(live.ordinal)){
    expect(gardenMultiRoute(w.s)).toBe(true);
    expect(w.s.wave?.number).toBe(live.ordinal*5);
    expect(live.encounter).toBe(selectEncounter("garden","endless",seed,live.ordinal)?.encounter.id);
    seen.set(live.ordinal,structuredClone(live));
    const owner=live.actors[0].id;
    let e=w.s.enemies.find(x=>x.id===owner)!;
    if(live.encounter==="nicole"){
     seek(w,()=>w.s.enemies.some(x=>x.gardenProp?.owner===owner&&x.gardenProp.type==="box"),240);observedBox=true;
    }else if(live.encounter==="crystalQueen"){
     expect(gardenBorrowedCavern(w.s,e.id)).toBe(true);
     seek(w,()=>w.s.rocks.some(x=>x.cavernObstacle?.owner===owner),300);observedLenses=true;
    }else if(live.ordinal===7){
     // A narrow agenda fixture only: actual authored thorns still materialize and collide in World.
     e.phase=2;e.timer=.03;
     seek(w,()=>activeForestSolids(w.s).some(x=>x.forestTarget?.owner===owner),360);observedRoot=true;
    }else if(live.encounter==="aili"){
     seek(w,()=>w.s.enemies.some(x=>x.gardenProp?.owner===owner&&x.gardenProp.type==="puppet"),480);observedAili=true;
    }
    const snapshot=structuredClone(w.s),limit=w.s.nextId;
    slot=save(slot,snapshot);w=new World(read(slot.current));
    expect(w.s.gardenMulti?.schedule.active).toEqual(live);
    expect(w.s.nextId).toBe(limit);
    expect(w.s.enemies.filter(x=>x.gardenProp?.owner===owner||x.forestTarget?.owner===owner)).toEqual(snapshot.enemies.filter(x=>x.gardenProp?.owner===owner||x.forestTarget?.owner===owner));
    expect(w.s.rocks).toEqual(snapshot.rocks);
    const invalid=structuredClone(w.s);
    invalid.cavernMulti=invalid.gardenMulti;
    expect(()=>read(invalid)).toThrow();
    const foreign=structuredClone(w.s);
    foreign.gardenMulti!.schedule.active!.encounter="eina";
    expect(()=>read(foreign)).toThrow();
    const gold=w.s.journey!.gold,bosses=w.s.stats.bosses;
    const candy=w.s.environment!.candies.filter(x=>x.life>dt).map(x=>x.id);
    for(const x of live.actors){hit(w,x.id);w.step(dt,input);choose(w);}
    expect(w.s.stats.bosses).toBe(bosses+1);
    expect(w.s.journey!.gold).toBeGreaterThan(gold);
    expect(w.s.revival!.rewardedBoss).toBe(live.ordinal);
    expect(w.s.journey!.growth!.lastBossOrdinal).toBe(live.ordinal);
    expect(w.s.gardenMulti!.history.at(-1)?.receipt).toEqual(live);
    expect(w.s.enemies.some(x=>x.gardenProp?.owner===owner||x.gardenFood?.owner===owner||x.forestTarget?.owner===owner)).toBe(false);
    expect(w.s.rocks).toEqual(terrain);
    expect(candy.every(id=>w.s.environment!.candies.some(x=>x.id===id)||!snapshot.environment!.candies.some(x=>x.id===id&&Math.hypot(x.x-w.s.player.x,x.y-w.s.player.y)>40))).toBe(true);
    slot=save(slot,w.s);w=new World(read(slot.current));
   }
   // Controlled burden reducer: real damage/settlement, not an unassisted victory or FPS result.
   for(const e of w.s.enemies)if(e.hp>0&&!ENEMIES[e.kind].boss&&!e.behavior?.rewardless&&!e.gardenProp&&!e.forestTarget)
     w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
   w.step(.05,input);
  }
  expect([observedBox,observedLenses,observedRoot,observedAili,observedRegular]).toEqual([true,true,true,true,true]);
  expect([...seen.keys()]).toEqual([5,6,7,8,9,10,11,12,13,14]);
  expect([...seen.values()].slice(0,3).map(x=>x.encounter)).toEqual(["nicole","crystalQueen","warden"]);
  const s=w.s,m=s.gardenMulti!;
  expect(s.wave?.number).toBe(70);expect(s.chapterFence).toBe(GARDEN_MULTI_STOP);
  expect(s.stats.bosses).toBe(14);
  expect(m.history.map(x=>x.receipt.ordinal)).toEqual([7,8,9,10,11,12,13,14]);
  expect(m.compacted).toEqual({ordinal:6,highActorId:seen.get(6)!.actors.at(-1)!.id});
  expect(m.cleared).toBeUndefined();
  for(const corrupt of [
   (x:Run)=>{delete x.gardenMulti!.compacted;},
   (x:Run)=>{x.gardenMulti!.history[0].receipt.actors[0].id=x.gardenMulti!.compacted!.highActorId;},
   (x:Run)=>{x.chapterFence=CAVERN_MULTI_STOP;},
   (x:Run)=>{x.stats.bosses--;},
  ]){
   const bad=structuredClone(s);corrupt(bad);expect(()=>read(bad)).toThrow();
  }
  const final=decodeChapterSlot(nextChapterSlot(slot,slot.revision,{kind:"settle",run:s}));
  expect(chapterBest(final.progress,"garden")).toBe(3);expect(chapterBest(final.progress,"cavern")).toBe(3);
  expect(final.progress.results.at(-1)).toMatchObject({supportedStop:GARDEN_MULTI_STOP,stars:0,bosses:14});
  expect(nextChapterSlot(final,final.revision,{kind:"settle",run:s})).toBe(final);
  expect(()=>nextChapterSlot(final,final.revision,{kind:"restore-backup"})).toThrow();
  const stop=new World(read(final.current)), frozen=JSON.stringify(stop.s);
  for(let i=0;i<150;i++)stop.step(dt,{...input,x:1,skills:[true,true,true]});
  expect(JSON.stringify(stop.s)).toBe(frozen);
 // This fixed 24→70 replay exceeded two minutes on hosted Windows CI. Only its wall-clock allowance changes.
 },600_000);
});
