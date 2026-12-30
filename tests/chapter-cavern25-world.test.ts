import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {chapterAvailable,chapterBest} from "../src/core/chapterProgress";
import {CAVERN_25_FENCE,CROSS_CHAPTER_FENCE} from "../src/core/chapterRules";
import {selectEncounter} from "../src/core/endlessEncounterSchedule";
import {EmptyChapterChecks, openReadyCavern} from "./chapter-cavern25-support";
import {spawn} from "../src/core/director";
import {newWave} from "../src/core/waves";
import {decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {decodeCavernQa} from "../src/services/cavernQaStorage";
import {validateRun} from "../src/services/storage";
import type {Run} from "../src/core/types";

const quiet={x:0,y:0};
const dt=1/60;
function advance(w:World,count:number){for(let i=0;i<count;i++)w.step(dt,quiet);}
function at24(s:Run) {
  const wave=s.wave=newWave(24,0);
  wave.status="active";wave.announced=true;wave.spawned=wave.processed=wave.budget;
  s.time=wave.duration; s.bossIndex=4; s.stats.bosses=4;
  s.player.invincible=4;
  s.player.weaponTimers.bow=100;
}
function saveOpen(slot:ReturnType<typeof emptyChapterSlot>,world:World){
  return decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(slot,slot.revision,{kind:"save",run:world.s}))));
}
function kill(w:World,id:number){
  const e=w.s.enemies.find(x=>x.id===id)!;
  expect(e.hp).toBeGreaterThan(0);
  w.damage(e,1e8,"cave-unit-contact",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
  w.step(dt,quiet);
  while(w.s.phase==="upgrade"){expect(w.choose(w.s.choices[0])).toBe(true);}
}
const all=new Map<string,number>();
for(let seed=1;seed<200&&all.size<8;seed++){
  const chosen=selectEncounter("cavern","endless",seed,5)!;
  if(!all.has(chosen.encounter.id))all.set(chosen.encounter.id,seed);
}

describe("private Cave Wave 25: real World on explicit near-boundary diagnostics",()=>{
  it("locks the real empty and under-three star profile; leaves old format untouched through a read",()=>{
    const empty=emptyChapterSlot();
    expect(chapterAvailable(empty.progress,"cavern","endless")).toBe(false);
    expect(()=>nextChapterSlot(empty,0,{kind:"start",chapter:"cavern",hero:"ranger",seed:1,id:"1".repeat(32),mode:"endless"})).toThrow();
    expect(chapterAvailable(EmptyChapterChecks(2).progress,"cavern","endless")).toBe(false);
    const old=openReadyCavern(1);
    const w=new World(decodeChapterRun(old.current));
    at24(w.s);w.s.chapterFence=CROSS_CHAPTER_FENCE;
    const before=saveOpen(old,w),decoded=decodeChapterRun(before.current);
    expect(decoded.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    expect(decoded.cavern25).toBeUndefined();
    w.step(0,quiet);expect(w.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    const reopened=new World(decoded);
    advance(reopened,1);
    expect(reopened.s.wave?.number).toBe(25);
    expect(reopened.s.chapterFence).toBeUndefined();
    expect(reopened.s.bossIndex).toBe(5);
    expect(reopened.s.cavern25?.schedule.active?.encounter).toBe("warden");
    expect(()=>decodeCavernQa(reopened.s)).toThrow();
    expect(()=>validateRun(reopened.s)).toThrow();
    expect(before.current?.wave?.number).toBe(24);
  });
  it("non-Ranger legacy Cave retains the wave 24 fence and still opens there",()=>{
    const started=openReadyCavern(1,"warrior");
    const w=new World(decodeChapterRun(started.current));at24(w.s);
    advance(w,20);
    expect(w.s.wave?.number).toBe(24);
    expect(w.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    const reopen=saveOpen(started,w);
    expect(reopen.current?.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    expect(reopen.current?.cavern25).toBeUndefined();
  });
  it("waits for a real local prior boss and does not spawn ordinary wave 25 while no pad is available",()=>{
    const started=openReadyCavern(1);
    const w=new World(decodeChapterRun(started.current));at24(w.s);
    const owner=spawn(w,"crystalQueen",{x:w.s.player.x+380,y:w.s.player.y})!;
    owner.bossOrdinal=4;
    const blocking=w.s.rocks;
    advance(w,2);
    expect(w.s.wave?.number).toBe(24);
    expect(w.s.cavern25).toBeUndefined();
    const p=w.s.player;
    w.s.rocks=[...blocking,...Array.from({length:16},(_,i)=>({
      x:p.x+Math.cos(i*Math.PI/8)*490,y:p.y+Math.sin(i*Math.PI/8)*490,r:65,
    }))];
    kill(w,owner.id);
    advance(w,2);
    expect(w.s.cavern25?.waiting).toBe("placement");
    expect(w.s.cavern25?.schedule.admitted).toBe(4);
    expect(w.s.wave?.processed).toBe(0);
    w.s.rocks=blocking;
    advance(w,1);
    expect(w.s.cavern25?.schedule.active?.encounter).toBe("warden");
  });
  for(const [encounter,seed] of all){
    it(`hosts and round-trips only the deterministic ${encounter} initial group`,()=>{
      const opened=openReadyCavern(seed);
      const w=new World(decodeChapterRun(opened.current));at24(w.s);
      advance(w,1);
      const before=saveOpen(opened,w);
      const saved=before.current!, receipt=saved.cavern25?.schedule.active!;
      const selected=selectEncounter("cavern","endless",seed,5)!;
      expect(receipt.encounter).toBe(encounter);
      expect(receipt.actors.map(e=>e.kind)).toEqual(selected.encounter.members);
      expect(saved.enemies.filter(e=>e.bossOrdinal===5).map(e=>e.id)).toEqual(receipt.actors.map(e=>e.id));
      const withMutated=structuredClone(saved);
      withMutated.enemies.find(e=>e.id===receipt.actors[0].id)!.bossOrdinal=6;
      expect(()=>decodeChapterRun(withMutated)).toThrow();
      const winner=new World(decodeChapterRun(saved));
      for(const member of receipt.actors)kill(winner,member.id);
      expect(winner.s.stats.bosses).toBe(5);
      expect(winner.s.cavern25?.cleared?.receipt).toEqual(receipt);
      expect(winner.s.enemies.some(e=>e.bossOrdinal===5)).toBe(false);
      expect(saveOpen(before,winner).current?.cavern25?.cleared?.receipt).toEqual(receipt);
    });
  }
  it("will not replace an already claimed live actor in a newer valid-looking checkpoint",()=>{
    const a=openReadyCavern(1),w=new World(decodeChapterRun(a.current));at24(w.s);
    advance(w,1);
    const owned=saveOpen(a,w);
    const foreign=structuredClone(owned.current!);
    const receipt=foreign.cavern25!.schedule.active!;
    const body=foreign.enemies.find(e=>e.id===receipt.actors[0].id)!;
    body.id=receipt.actors[0].id=foreign.nextId++;
    expect(decodeChapterRun(foreign).cavern25?.schedule.active?.actors[0].id).toBe(body.id);
    expect(()=>nextChapterSlot(owned,owned.revision,{kind:"save",run:foreign})).toThrow(/不能换实体/);
  });
  it("cleans only owned objects, freezes forever after the supported wave, and pays/records once",()=>{
    const start=openReadyCavern(1),w=new World(decodeChapterRun(start.current));at24(w.s);
    advance(w,180);
    const old=saveOpen(start,w),boss=w.s.enemies.find(e=>e.bossOrdinal===5)!;
    expect(boss.kind).toBe("warden");
    const child=spawn(w,"crawler",{x:boss.x+85,y:boss.y})!;
    child.forestTarget={owner:boss.id,kind:"bramble",born:w.s.time,ready:w.s.time,expires:w.s.time+6,pulse:0};
    const p=w.s.player;
    expect(w.shoot({x:p.x+400,y:p.y},{x:0,y:1},10,"enemy",boss.kind,true,{motion:{owner:boss.id,wait:.5,track:0,turn:0,bounces:0}})).toBe(true);
    const x=w.s.bullets.at(-1)!.id;
    const foreign=spawn(w,"crawler",{x:boss.x+830,y:boss.y})!;
    foreign.speed=0;
    const terrain=w.s.rocks.map(r=>r.crystalId).filter(x=>x!==undefined);
    const beforeKills=w.s.stats.kills;
    kill(w,boss.id);
    expect(w.s.stats.kills).toBe(beforeKills+1);
    expect(w.s.enemies.some(e=>e.id===child.id)).toBe(false);
    expect(w.s.enemies.some(e=>e.id===foreign.id)).toBe(true);
    expect(w.s.bullets.some(b=>b.id===x)).toBe(false);
    expect(w.s.rocks.map(r=>r.crystalId).filter(x=>x!==undefined)).toEqual(terrain);
    expect(w.s.chapterFence).toBeUndefined();
    const proper=saveOpen(old,w);
    // A controlled clock boundary ONLY in this unit scenario. The separately run continuous
    // tool drives the whole clock from a fresh empty profile without assignments.
    w.s.time=w.s.wave!.startedAt+w.s.wave!.duration;
    w.step(dt,quiet);
    expect(w.s.chapterFence).toBe(CAVERN_25_FENCE);
    const stopping=structuredClone(w.s);
    advance(w,120);expect(w.s).toEqual(stopping);expect(w.s.wave?.number).toBe(25);
    expect(()=>nextChapterSlot(proper,proper.revision,{kind:"save",run:w.s})).toThrow();
    const end=decodeChapterSlot(nextChapterSlot(proper,proper.revision,{kind:"settle",run:w.s}));
    expect(chapterBest(end.progress,"cavern")).toBe(3);
    expect(end.progress.results.at(-1)).toMatchObject({victory:false,stars:0,supportedStop:CAVERN_25_FENCE});
    expect(nextChapterSlot(end,end.revision,{kind:"settle",run:w.s})).toBe(end);
    expect(()=>nextChapterSlot(end,end.revision,{kind:"restore-backup"})).toThrow();
    const fake=structuredClone(w.s);fake.wave=newWave(26,w.s.time);
    expect(()=>decodeChapterRun(fake)).toThrow();
  });
});
