import {expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {ENEMIES} from "../src/data/content";
import {CASTLE_PILLARS,CASTLE_ARENA,CASTLE_GRAVE_PORTALS} from "../src/data/castleMap";
import {CASTLE_25_FENCE,CASTLE_MULTI_MODE,CASTLE_MULTI_STOP,GARDEN_MULTI_MODE} from "../src/core/chapterRules";
import {chapterBest,readChapterProgress,type ChapterResult} from "../src/core/chapterProgress";
import {castleBellView,castleTollsAt,castleTollByOrdinal} from "../src/core/castleBells";
import {decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot} from "../src/services/chapterQaStorage";
import {saveRun} from "../src/services/storage";
import {admitCavern25} from "../src/core/cavern25World";
import {spawn} from "../src/core/director";
import {paintCastleBackdrop} from "../src/render/castleScene";
import {CASTLE_BELL_BALANCE} from "../src/data/castleBells";
import {selectEncounter} from "../src/core/endlessEncounterSchedule";
import {cross25ArtKeys,cross25BodyArt} from "../src/render/cross25Art";
import type {Run} from "../src/core/types";

const step=1/60,input={x:0,y:0,aim:CASTLE_ARENA.spawn},seed=2346;
const key=(n:number)=>n.toString(16).padStart(32,"0");
const read=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)));
function eligible(stars=3){
 const maps=["forest","cavern","garden","castle"] as const;
 const rows=maps.map((chapter,i):ChapterResult=>({id:key(i+1),chapter,hero:"ranger",mode:"standard",
  victory:true,stars:i===3?stars:3,bosses:4,deaths:i===3&&stars===2?1:0,seconds:798}));
 return {...emptyChapterSlot(),progress:readChapterProgress({version:1,results:rows})};
}
function start(slot=eligible(),roundMode:typeof CASTLE_MULTI_MODE|typeof GARDEN_MULTI_MODE|undefined=CASTLE_MULTI_MODE,sd=seed,series=true){
 return nextChapterSlot(slot,slot.revision,{kind:"start",chapter:"castle",hero:"ranger",mode:"endless",seed:sd,id:key(9),...(series?{roundMode}:{})});
}
function near24(s:Run){
 const w=s.wave=newWave(24,0);w.status="active";w.processed=w.spawned=w.budget;w.announced=true;
 s.time=w.duration-.12;s.bossIndex=4;s.stats.bosses=4;return s;
}
function hit(w:World,id:number){
 const e=w.s.enemies.find(x=>x.id===id)!;expect(e?.hp).toBeGreaterThan(0);
 w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
}
function tick(w:World,i:number,sweep:boolean){
 for(let loops=0;w.s.phase==="upgrade"&&loops<20;loops++)expect(w.choose(w.s.choices[0])).toBe(true);
 if(i%25===0)w.heal(w.s.player.maxHp);
 if(sweep)for(const e of w.s.enemies)if(e.hp>0&&!ENEMIES[e.kind].boss&&!e.behavior?.rewardless&&!e.forestTarget)
   w.damage(e,1e9,"bow",false,w.s.player);
 w.step(step,input);
}
function seek(w:World,condition:()=>boolean,limit=30000,sweep=true){
 for(let i=0;i<limit&&!condition();i++)tick(w,i,sweep);
 expect(condition(),JSON.stringify({wave:w.s.wave?.number,time:w.s.time,phase:w.s.phase,series:w.s.castleMulti})).toBe(true);
}
const save=(slot:ChapterSlot,w:World)=>decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(slot,slot.revision,{kind:"save",run:w.s}))));

it("only eligible fresh Castle Ranger may opt in, no public slot, and original new waves stay equivalent",()=>{
 expect(()=>start(emptyChapterSlot())).toThrow();
 expect(()=>start(eligible(2))).toThrow();
 expect(()=>start(eligible(),GARDEN_MULTI_MODE)).toThrow();
 const base=eligible();
 expect(()=>nextChapterSlot(base,0,{kind:"start",chapter:"castle",hero:"warrior",mode:"endless",seed,id:key(9),roundMode:CASTLE_MULTI_MODE})).toThrow();
 const one=start(eligible(),undefined,seed,false),multi=start();
 const fresh=multi.current!;
 expect(fresh.wave?.number).toBe(1);expect(fresh.castleMulti).toBeUndefined();expect(fresh.ruleset).toBe("forest-sample-v1");
 expect(readFileSync("chapters-qa.html","utf8")).toContain('id="chapter-castle-multi"');
 const a=new World(read(fresh)),b=new World(read(one.current!));
 for(let i=0;i<160;i++){a.step(step,input);b.step(step,input);}
 const {chapterRoundMode,...stripped}=a.s;
 expect(chapterRoundMode).toBe(CASTLE_MULTI_MODE);expect(stripped).toEqual(b.s);
 expect(()=>saveRun(a.s)).toThrow();
 expect(()=>save(one,a)).toThrow();
});
it("starts at wave 1 and genuinely defeats original Eina, Shion, Mia, Selena before crossing into a new Castle series",()=>{
 const w=new World(read(start().current!)),seen:string[]=[];
 for(let i=0;i<72000&&!w.s.castleMulti;i++){
  const e=w.s.enemies.find(x=>x.hp>0&&ENEMIES[x.kind].boss);
  if(e){seen.push(e.kind);hit(w,e.id);}
  tick(w,i,true);
 }
 expect(seen).toEqual(["eina","shion","mia","selena"]);
 expect(w.s.stats.bosses).toBe(4);expect(w.s.wave?.number).toBe(25);
 expect(w.s.castleMulti!.schedule.active?.encounter).toBe("eina");
 expect(read(w.s).castleMulti).toEqual(w.s.castleMulti);
});
it("seed 2346 continuously goes from 24 to 35 across Eina, Pudding and twins; exact owner/readback/cap and settlement",()=>{
 let slot=start(),w=new World(near24(read(slot.current!)));
 const same=new World(read(w.s));
 seek(same,()=>!!same.s.castleMulti?.schedule.active,630);
 const seen=new Set<number>(); const original=JSON.stringify([CASTLE_ARENA,CASTLE_PILLARS,CASTLE_GRAVE_PORTALS]);
 for(const [i,kind] of ["eina","pudding","twins"].entries()){
  const ordinal=i+5;
  seek(w,()=>{seen.add(w.s.wave!.number);return w.s.castleMulti?.schedule.active?.ordinal===ordinal;});
  const receipt=structuredClone(w.s.castleMulti!.schedule.active!);
  expect(receipt.encounter).toBe(kind);
  if(i===0){expect(receipt).toEqual(same.s.castleMulti?.schedule.active);expect(w.s.rng).toBe(same.s.rng);}
  const e=w.s.enemies.find(x=>x.id===receipt.actors[0].id)!;
  expect(cross25BodyArt(w.s,e,k=>cross25ArtKeys(w.s).includes(k))).toContain(e.kind);
  if(kind==="eina"){
   if(e.castleBoss?.kind!=="eina")throw Error("No painter");
   e.castleBoss.cycle=3;e.castleBoss.cool=0;
   seek(w,()=>w.s.enemies.some(x=>x.castleProp?.owner===e.id),400);
   slot=save(slot,w);w=new World(read(slot.current!));
   const frame=w.s.enemies.find(x=>x.castleProp?.owner===e.id)!;
   expect(frame.castleProp?.owner).toBe(e.id);
   hit(w,frame.id);w.step(step,input);
   expect(w.s.enemies.some(x=>x.id===frame.id)).toBe(false);
  }else if(kind==="pudding"){
   if(e.gardenBoss?.kind!=="pudding")throw Error("No actual hosted Pudding");
   const candy=w.s.castleMulti!.sweets![0],boss=e.gardenBoss;
   expect(w.s.environment!.candies).toEqual([]);
   const dist=Math.hypot(candy.p.x-e.x,candy.p.y-e.y);
   boss.move="vacuum";boss.stage="active";boss.timer=1;
   boss.dir={x:(candy.p.x-e.x)/dist,y:(candy.p.y-e.y)/dist};
   seek(w,()=>boss.sweetsEaten.includes(candy.id),32);
   expect(w.s.castleMulti!.sweets!.some(x=>x.id===candy.id)).toBe(false);
  }
  const before={rng:w.s.rng,clock:w.s.environment!.castleBell,toll:castleBellView(w.s),gold:w.s.journey!.gold};
  slot=save(slot,w);w=new World(read(slot.current!));
  expect({rng:w.s.rng,clock:w.s.environment!.castleBell,toll:castleBellView(w.s),gold:w.s.journey!.gold}).toEqual(before);
  const stageGold=w.s.journey!.gold;
  for(const a of receipt.actors){
   hit(w,a.id);w.step(step,input);
   if(a.id!==receipt.actors.at(-1)!.id){
    expect(w.s.stats.bosses).toBe(ordinal-1);
    expect(w.s.journey!.gold).toBe(stageGold);
    expect(w.s.castleMulti!.defeated).toEqual([a.id]);
    slot=save(slot,w);w=new World(read(slot.current!));
   }
  }
  expect(w.s.stats.bosses).toBe(ordinal);expect(w.s.journey!.gold-stageGold).toBeGreaterThanOrEqual(125);
  expect(w.s.castleMulti!.history.at(-1)!.receipt).toEqual(receipt);
  expect(w.s.castleMulti!.sweets).toBeUndefined();
  expect(w.s.rocks).toEqual(CASTLE_PILLARS);expect(w.s.environment!.candies).toEqual([]);
  slot=save(slot,w);w=new World(read(slot.current!));
 }
 expect([...seen]).toEqual([24,25,26,27,28,29,30,31,32,33,34,35]);
 expect(JSON.stringify([CASTLE_ARENA,CASTLE_PILLARS,CASTLE_GRAVE_PORTALS])).toBe(original);
 seek(w,()=>w.s.chapterFence===CASTLE_MULTI_STOP,8500);
 expect(w.s.wave?.number).toBe(35);expect(w.s.stats.bosses).toBe(7);
 expect(w.s.environment!.castleBell!.elapsed).toBeGreaterThan(60);
 expect(castleTollsAt(seed,w.s.environment!.castleBell!.elapsed).last).toBeDefined();
 const cmd={kind:"settle" as const,run:w.s};
 const done=decodeChapterSlot(nextChapterSlot(slot,slot.revision,cmd));
 expect(done.progress.results.at(-1)).toMatchObject({stars:0,bosses:7,victory:false,supportedStop:CASTLE_MULTI_STOP});
 expect(chapterBest(done.progress,"castle")).toBe(3);
 expect(nextChapterSlot(done,done.revision,cmd)).toBe(done);
 expect(()=>nextChapterSlot(done,done.revision,{kind:"restore-backup"})).toThrow();
 const inert=new World(read(done.current!));const freeze=JSON.stringify(inert.s);inert.step(step,input);
 expect(JSON.stringify(inert.s)).toBe(freeze);
});
it("denied Castle pillar placement keeps the same draw/RNG and old settled E5 cannot become a recurring slot",()=>{
 const fresh=start(),run=new World(near24(read(fresh.current!)));
 const p=CASTLE_PILLARS[0];Object.assign(run.s.player,{x:p.x+p.r+17,y:p.y});
 seek(run,()=>run.s.castleMulti?.waiting==="placement",900,false);
 const r=run.s.rng,n=run.s.nextId,copy=new World(read(run.s));
 admitCavern25(copy,spawn);
 expect(copy.s.rng).toBe(r);expect(copy.s.nextId).toBe(n);
 Object.assign(copy.s.player,CASTLE_ARENA.spawn);admitCavern25(copy,spawn);
 expect(copy.s.castleMulti!.schedule.active?.encounter).toBe("eina");
 const old=start(eligible(),undefined,seed,false),w=new World(near24(read(old.current!)));
 seek(w,()=>!!w.s.castle25?.schedule.active,900);
 hit(w,w.s.castle25!.schedule.active!.actors[0].id);w.step(step,input);
 seek(w,()=>w.s.chapterFence===CASTLE_25_FENCE,8500);
 const sealed=decodeChapterSlot(nextChapterSlot(old,old.revision,{kind:"settle",run:w.s}));
 expect(sealed.current?.castleMulti).toBeUndefined();
 const falseMode={...sealed.current!,chapterRoundMode:CASTLE_MULTI_MODE};
 expect(()=>read(falseMode)).toThrow();
 expect(()=>save(fresh,new World(read(sealed.current!)))).toThrow();
});

it("native borrowed prisms remain distinct from authored pillars and the same fixed flower-window drawing is unchanged on owner cleanup",()=>{
 let sd=1;while(selectEncounter("castle","endless",sd,5)?.encounter.id!=="crystalQueen")sd++;
 const w=new World(near24(read(start(eligible(),CASTLE_MULTI_MODE,sd).current!)));
 seek(w,()=>w.s.rocks.some(x=>!!x.cavernObstacle),1400);
 const s=w.s,r=s.rocks.find(x=>!!x.cavernObstacle)!,receipt=s.castleMulti!.schedule.active!,owner=receipt.actors[0].id;
 expect(r.cavernObstacle?.owner).toBe(owner);
 expect(read(s).rocks).toEqual(s.rocks);
 const bad=structuredClone(s);bad.rocks.at(-1)!.cavernObstacle!.owner=owner+1;
 expect(()=>read(bad)).toThrow();
 const record=(view:{x:number;y:number;w:number;h:number})=>{
  const seq:unknown[][]=[],receiver=new Proxy({},{
   get(_target,method){return (...args:unknown[])=>{seq.push([method,...args]);return receiver;};},
  });
  paintCastleBackdrop(receiver as Parameters<typeof paintCastleBackdrop>[0],s,view,false);
  return seq;
 };
 const top={x:0,y:0,w:3550,h:630},topBefore=record(top);
 expect(topBefore.some(x=>x[0]==="moveTo"&&x[1]===560&&x[2]===509)).toBe(true);
 const lenses=record({x:r.x-125,y:r.y-125,w:250,h:250});
 expect(lenses.some(x=>x[0]==="fillCircle"&&x[1]===125&&x[2]===125&&x[3]===r.r)).toBe(true);
 hit(w,owner);w.step(step,input);
 expect(s.rocks).toEqual(CASTLE_PILLARS);
 // Foreground results (which can shimmer with the clock) are excluded; flower arch anchors remain.
 const topAfter=record(top),arches=(ops:unknown[][])=>ops.filter(x=>x[0]==="moveTo"&&x[2]===509);
 expect(arches(topAfter)).toEqual(arches(topBefore));
});
it("receives the real Golden Night regular payout once; no bell rewind or active-world resets upon save",()=>{
 let sd=1;while(castleTollByOrdinal(sd,1)?.kind!=="goldenNight")sd++;
 const slot=start(eligible(),CASTLE_MULTI_MODE,sd),w=new World(read(slot.current!));
 seek(w,()=>castleBellView(w.s)?.kind==="goldenNight"&&castleBellView(w.s)?.stage==="active",9000);
 const before=w.s.journey!.gold, clock=w.s.environment!.castleBell!.elapsed;
 const normal=spawn(w,"crawler",{x:2300,y:2520})!;
 hit(w,normal.id);w.step(step,input);
 expect(w.s.journey!.gold-before).toBe(4+CASTLE_BELL_BALANCE.goldCommon);
 expect(w.s.environment!.castleBell!.elapsed).toBeGreaterThan(clock);
 const kept=save(slot,w),copy=new World(read(kept.current!)),gold=copy.s.journey!.gold;
 expect(copy.s.enemies.some(x=>x.id===normal.id)).toBe(false);
 expect(copy.s.environment!.castleBell).toEqual(w.s.environment!.castleBell);
 copy.step(step,input);
 expect(copy.s.journey!.gold).toBe(gold);
});
