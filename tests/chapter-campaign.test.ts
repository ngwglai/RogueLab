import { describe, test, expect } from "vitest";
import { createRun } from "../src/core/create";
import { newWave } from "../src/core/waves";
import { World } from "../src/core/world";
import {
  chapterAvailable, chapterBest, createChapterRun, freshChapterProgress, readChapterProgress, type ChapterResult,
} from "../src/core/chapterProgress";
import {
  CHAPTER_ENCOUNTERS, CROSS_CHAPTER_FENCE, desiredEndlessPool, localChapterEncounter, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES,
  type ChapterId,
} from "../src/core/chapterRules";
import { forestCombat } from "../src/core/forestCombatState";
import { CASTLE_PILLARS, CASTLE_ARENA } from "../src/data/castleMap";
import { decodeChapterRun, decodeChapterSlot, emptyChapterSlot, nextChapterSlot } from "../src/services/expeditionStorage";
import { validateRun } from "../src/services/storage";
import { decodeCavernQa } from "../src/services/cavernQaStorage";
import { decodeGardenQa } from "../src/services/gardenQaStorage";
import { decodeCastleBossQa } from "../src/services/castleBossQaStorage";
import { FOREST_SAMPLE_RULESET } from "../src/core/rulesets";

const id=(i:number)=>i.toString(16).padStart(32,"0");
const blank=()=>freshChapterProgress();
// Explicit admission-unit setup only. The independent continuous run starts
// with blank() and obtains progress from real terminal World snapshots.
const setupRow=(chapter:ChapterId,i:number):ChapterResult=>({
  id:id(i+1000),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
});
const admitted=()=>readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map(setupRow)});
describe("isolated native four-chapter campaign",()=>{
  test("blank progress starts Forest only and unlocks finite then endless by valid result rules",()=>{
    expect(PRIVATE_CHAPTERS.filter(ch=>chapterAvailable(blank(),ch,"standard"))).toEqual(["forest"]);
    expect(PRIVATE_CHAPTERS.some(ch=>chapterAvailable(blank(),ch,"endless"))).toBe(false);
    expect(()=>createChapterRun(blank(),"cavern","ranger","standard",4027,id(2))).toThrow();
    expect(()=>createChapterRun(blank(),"forest","ranger","endless",4027,id(2))).toThrow();
    const one=readChapterProgress({version:1,results:[{...setupRow("forest",0),stars:1,bosses:2,deaths:1}]});
    expect(chapterBest(one,"forest")).toBe(1);
    expect(chapterAvailable(one,"cavern","standard")).toBe(true);
    expect(chapterAvailable(one,"garden","standard")).toBe(false);
    expect(chapterAvailable(one,"forest","endless")).toBe(false);
    expect(chapterAvailable(admitted(),"castle","endless")).toBe(true);
    expect(()=>readChapterProgress({version:1,results:[setupRow("castle",0)]})).toThrow();
    expect(()=>readChapterProgress({version:1,results:[{...setupRow("forest",0),seconds:1}]})).toThrow();
  });
  test("all five heroes start in each real chapter geometry and take a real initial simulation step",()=>{
    for(const [m,map] of PRIVATE_CHAPTERS.entries())for(const [r,role] of PRIVATE_CHAPTER_HEROES.entries()){
      const run=createChapterRun(admitted(),map,role,"standard",4027+m,id(m*20+r));
      expect(run.environment?.mapId).toBe(map);
      expect(run.wave?.number).toBe(1);
      expect(run.time).toBe(0);
      expect(forestCombat(run)?.character).toBe(role);
      if(map==="castle"){
        expect(run.rocks).toEqual(CASTLE_PILLARS);
        expect(run.player.x).toBe(CASTLE_ARENA.spawn.x);
        expect(run.player.y).toBe(CASTLE_ARENA.spawn.y);
        expect(run.environment?.castleBell?.elapsed).toBe(0);
      }
      if(map==="cavern")expect(run.environment?.crystals.length).toBeGreaterThan(0);
      const snap=decodeChapterRun(run);
      const w=new World(snap), before=snap.player.x;
      w.step(1/60,{x:1,y:0,aim:{x:before+100,y:snap.player.y}});
      expect(snap.player.x).toBeGreaterThan(before);
      expect(decodeChapterRun(snap).recordId).toBe(run.recordId);
      for(const legacy of [validateRun,decodeCavernQa,decodeGardenQa,decodeCastleBossQa])
        expect(()=>legacy(snap)).toThrow();
    }
    expect(()=>createRun("standard","warrior",4027,undefined,"ward","cavern",FOREST_SAMPLE_RULESET)).toThrow();
    expect(()=>createChapterRun(blank(),"forest","knight","standard",4027,id(9))).toThrow();
  });
  test("ordered chapter admissions use the true native world in each standard and endless mode",()=>{
    for(const mode of ["standard","endless"] as const) for(const [m,map] of PRIVATE_CHAPTERS.entries()){
      for(const [n,entry] of CHAPTER_ENCOUNTERS[map].entries()){
        // Dedicated unit pre-wave boundary, not credited as continuous play.
        const w=new World(createChapterRun(admitted(),map,PRIVATE_CHAPTER_HEROES[(m+n)%5],mode,4027,id(m*20+n+200)));
        const s=w.s;
        const previous=(n+1)*5-1;
        s.wave=newWave(previous,0);s.bossIndex=n;
        s.time=s.wave.duration-.006;
        w.step(.02,{x:0,y:0});
        expect(s.wave.number).toBe(previous+1);
        const observed=s.enemies.filter(e=>e.bossOrdinal===n+1).map(e=>e.kind).sort();
        expect(observed).toEqual([entry.leader,...(entry.partner?[entry.partner]:[])].sort());
        expect(decodeChapterRun(s).bossIndex).toBe(n+1);
        const leader=s.enemies.find(e=>e.kind===entry.leader)!;
        expect(map==="forest"?leader.forestBoss :
          map==="cavern"?leader.cavernBoss??leader.cavernTwin??leader.cavernQueen :
          map==="garden"?leader.gardenBoss??leader.gardenNicole??leader.gardenAili :
          leader.castleBoss??leader.castleLate).toBeTruthy();
      }
    }
  });
  test("other bodies keep the old fence across all three cross-region maps",()=>{
    expect(PRIVATE_CHAPTERS.map(map=>desiredEndlessPool(map).length)).toEqual([4,8,12,16]);
    const fifth=localChapterEncounter("forest",5,"endless",4027);
    expect(CHAPTER_ENCOUNTERS.forest).toContainEqual(fifth);
    for(const map of ["cavern","garden","castle"] as const){
      expect(localChapterEncounter(map,5,"endless",4027)).toBeUndefined();
      const w=new World(createChapterRun(admitted(),map,"warrior","endless",4027,id(500)));
      w.s.wave=newWave(24,0);w.s.bossIndex=4;w.s.time=w.s.wave.duration-.006;
      w.step(.02,{x:0,y:0});
      expect(w.s.wave.number).toBe(24);
      expect(w.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
      expect(decodeChapterRun(w.s).chapterFence).toBe(CROSS_CHAPTER_FENCE);
      const at=w.s.time;w.step(.03,{x:1,y:0});expect(w.s.time).toBe(at);
    }
  });
  test("one save version, a fresh authorized active ID, stale write and foreign fences",()=>{
    const fresh=emptyChapterSlot();
    const open=nextChapterSlot(fresh,0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:4027,id:id(700)});
    expect(open.revision).toBe(1);
    const live=new World(decodeChapterRun(open.current!));
    live.step(.02,{x:1,y:0});
    expect(live.s.time).toBeGreaterThan(0);
    expect(open.current?.time).toBe(0);
    expect(open.current?.player.x).not.toBe(live.s.player.x);
    expect(decodeChapterSlot(JSON.parse(JSON.stringify(open))).current?.recordId).toBe(id(700));
    expect(()=>nextChapterSlot(open,0,{kind:"save",run:open.current!})).toThrow();
    const fork=structuredClone(open.current!);fork.recordId=id(701);
    expect(()=>nextChapterSlot(open,1,{kind:"save",run:fork})).toThrow();
    expect(()=>nextChapterSlot(open,1,{kind:"settle",run:open.current!})).toThrow();
    const mixed=structuredClone(open.current!);mixed.gardenQa=1;
    expect(()=>decodeChapterRun(mixed)).toThrow();
    const wrongFence=structuredClone(open.current!);wrongFence.chapterFence=CROSS_CHAPTER_FENCE;
    expect(()=>decodeChapterRun(wrongFence)).toThrow();
    const forged=structuredClone(open.current!);forged.phase="victory";forged.victoryClaimed=true;
    expect(()=>nextChapterSlot(open,1,{kind:"settle",run:forged})).toThrow();
  });
});
