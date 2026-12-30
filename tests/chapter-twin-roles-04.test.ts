import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {cavernTwinTick,pairTwins,twinMelee04,twinRelease04} from "../src/core/cavernTwins";
import {initializeTerrain04,terrainSegmentClear04} from "../src/core/chapterTerrain04";
import {distance} from "../src/core/math";

it("assigns the original twins their authored ranges and attack owners, without changing old rounds",()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,"cavern");
 initializeTerrain04(s,"cavern");
 expect(()=>initializeTerrain04(s,"cavern")).toThrow();
 const w=new World(s);
 Object.assign(s.player,{x:1800,y:1800});
 const a=spawn(w,"narlie",{x:1690,y:1800})!,b=spawn(w,"noya",{x:2030,y:1800})!;
 expect([a.kind,b.kind]).toEqual(["narlie","noya"]);
 pairTwins(a,b);
 const da=distance(a,s.player),db=distance(b,s.player);
 cavernTwinTick(w,a,.1);cavernTwinTick(w,b,.1);
 expect(distance(a,s.player)).toBeGreaterThan(da);
 expect(distance(b,s.player)).toBeLessThan(db);
 a.cavernTwin!.cool=0;b.cavernTwin!.cool=0;
 cavernTwinTick(w,a,.02);cavernTwinTick(w,b,.02);
 expect(a.cavernTwin!.tell?.kind).toBe("shot");
 expect(twinRelease04(s,a.id)).toBeUndefined();
 expect(b.cavernTwin!.tell?.kind).toBe("lance");
 cavernTwinTick(w,a,.7);cavernTwinTick(w,b,.7);
 expect(s.bullets.length).toBe(5);
 expect(twinRelease04(s,a.id)).toMatchObject({kind:"shot",owner:a.id});
 expect(twinRelease04(s,b.id)).toMatchObject({kind:"lance",owner:b.id,point:{x:b.x,y:b.y}});
 expect(twinRelease04(structuredClone(s),b.id)).toBeUndefined();
 expect(b.x).toBeLessThan(1930);
 b.hp=0;
 cavernTwinTick(w,a,.1);
 expect(a.cavernTwin!.phase).toBe("solo");
 expect(twinMelee04({...s,chapterTerrain04:undefined},a)).toBe(true);
});

it("moves an actual spawn away from an obstructed point without extra seeded draws",()=>{
 const make=()=>createRun("standard","ranger",183,undefined,undefined,"cavern");
 const base=new World(make()),s=make();
 initializeTerrain04(s,"cavern");
 const w=new World(s), blocked=s.rocks[0];
 const a=spawn(w,"crab",blocked)!,b=spawn(base,"crab",blocked)!;
 expect(a).toBeDefined();
 expect(terrainSegmentClear04(a,a,a.r,s.rocks)).toBe(true);
 expect(a.id).toBe(b.id);
 expect(a.timer).toBe(b.timer);
});

import {vi} from "vitest";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
import {newWave} from "../src/core/waves";
import {selectEncounter} from "../src/core/endlessEncounterSchedule";
for(const mode of ["standard","endless"] as const)it("native chapter scheduler admits the authored pair: "+mode,()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");vi.stubEnv("VITE_PROGRESS_MODE","preview");
 try{
  const selected=Array.from({length:190},(_,i)=>i+1).find(x=>selectEncounter("cavern","endless",x,5)?.encounter.id==="twins")!;
  expect(selected).toBeGreaterThan(0);
  const slot=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"cavern",hero:"ranger",mode,seed:selected,id:"a".repeat(32)},"chapters-v2");
  const w=new World(structuredClone(slot.current!)),s=w.s;
  const before=mode==="standard"?14:24;
  s.wave=newWave(before,0);s.wave.status="active";s.wave.announced=true;
  s.wave.processed=s.wave.spawned=s.wave.budget;s.time=s.wave.duration+.001;
  s.bossIndex=s.stats.bosses=mode==="standard"?2:4;
  s.player.invincible=20;s.player.weaponTimers.bow=200;
  for(let i=0;i<900&&!s.enemies.some(x=>x.kind==="noya");i++){
   if(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);continue;}
   w.step(1/60,{x:0,y:0,aim:{x:1800,y:1800}});
  }
  expect(s.phase).toBe("playing");
  const a=s.enemies.find(x=>x.kind==="narlie")!,b=s.enemies.find(x=>x.kind==="noya")!;
  expect(s.wave.number).toBe(before+1);
  expect(a.cavernTwin?.partner).toBe(b.id);expect(b.cavernTwin?.partner).toBe(a.id);
  expect(a.bossOrdinal).toBe(b.bossOrdinal);
  expect(twinMelee04(s,b)).toBe(true);
  const cold=decodeChapterRun(JSON.parse(JSON.stringify(s)),"chapters-v2");
  expect(cold.enemies.filter(x=>x.cavernTwin).map(x=>x.id)).toEqual([a.id,b.id]);
 }finally{vi.unstubAllEnvs();}
});
