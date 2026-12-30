import { describe,expect,it } from "vitest";
import { chapterAvailable,chapterBest } from "../src/core/chapterProgress";
import { GARDEN_25_FENCE,CROSS_CHAPTER_FENCE,type ChapterHero } from "../src/core/chapterRules";
import { admitCavern25 } from "../src/core/cavern25World";
import { gardenBorrowedCavern } from "../src/core/cavern25Context";
import { hasCavernBossContext } from "../src/core/cavernWorld";
import { queenOrbit,prismPath } from "../src/core/cavernQueen";
import { twinLinkVisible } from "../src/core/cavernTwins";
import { selectEncounter } from "../src/core/endlessEncounterSchedule";
import { spawn } from "../src/core/director";
import { distance,segmentDistance } from "../src/core/math";
import { newWave } from "../src/core/waves";
import { World } from "../src/core/world";
import { encounterPool,type EncounterId } from "../src/data/endlessEncounterRoster";
import { decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot } from "../src/services/expeditionStorage";
import { decodeGardenQa } from "../src/services/gardenQaStorage";
import { decodeCavernQa } from "../src/services/cavernQaStorage";
import { validateRun } from "../src/services/storage";
import type { Enemy,Run } from "../src/core/types";

const dt=1/60,id="8".repeat(32), input={x:0,y:0};
const before24=(s:Run)=>{
  const w=s.wave=newWave(24,0);
  w.status="active";w.announced=true;w.spawned=w.processed=w.budget;
  s.time=w.duration-.12;s.bossIndex=4;s.stats.bosses=4;
  s.player.invincible=40;s.player.weaponTimers.bow=1000;
};
function syntheticProgress(stars=3){
  const slot=emptyChapterSlot();
  slot.progress.results=[
    {id:"1".repeat(32),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:1,bosses:0,deaths:1,seconds:797},
    {id:"2".repeat(32),chapter:"cavern",hero:"ranger",mode:"standard",victory:true,stars:1,bosses:0,deaths:1,seconds:797},
    {id:"3".repeat(32),chapter:"garden",hero:"ranger",mode:"standard",victory:true,stars,bosses:4,deaths:stars===3?0:1,seconds:797},
  ];
  return slot;
}
function open(seed:number,hero:ChapterHero="ranger"){
  return nextChapterSlot(syntheticProgress(),0,{kind:"start",chapter:"garden",hero,mode:"endless",seed,id});
}
const checkpoint=(slot:ChapterSlot,w:World)=>decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(slot,slot.revision,{kind:"save",run:w.s}))));
function seedFor(id:EncounterId){
  for(let s=1;s<1024;s++)if(selectEncounter("garden","endless",s,5)?.encounter.id===id)return s;
  throw Error("No exact seed");
}
function ticks(w:World,n:number){for(let i=0;i<n;i++)w.step(dt,input);}
function at25(id:EncounterId){
  const slot=open(seedFor(id)), before=new World(decodeChapterRun(slot.current));
  before24(before.s);ticks(before,30);
  expect(before.s.wave?.number).toBe(24);expect(before.s.garden25).toBeUndefined();
  const checkpoint24=checkpoint(slot,before);
  const w=new World(decodeChapterRun(checkpoint24.current));
  for(let f=0;f<330&&w.s.bossIndex<5;f++){w.step(dt,input);before.step(dt,input);}
  expect(w.s.wave?.number).toBe(25);expect(w.s.bossIndex).toBe(5);
  expect(w.s.garden25?.schedule.active).toEqual(before.s.garden25?.schedule.active);
  expect(w.s.rng).toBe(before.s.rng);
  expect(w.s.garden25?.schedule.active?.encounter).toBe(id);
  return {w,slot:checkpoint24,group:w.s.enemies.filter(e=>e.bossOrdinal===5)};
}
function hitBoss(w:World,e:Enemy){
  w.damage(e,1e8,"garden-test-contact",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
  ticks(w,1);
  while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
}

describe("unified Garden stage 25: controlled near-boundary tests, not complete ordinary runs",()=>{
  it("closes a real under-three rank, reads a previous Garden fence untouched and only the normal player step advances",()=>{
    const early=syntheticProgress(2);
    expect(chapterAvailable(early.progress,"garden","endless")).toBe(false);
    expect(()=>nextChapterSlot(early,0,{kind:"start",chapter:"garden",hero:"ranger",mode:"endless",seed:5,id})).toThrow();
    const slot=open(25), w=new World(decodeChapterRun(slot.current));
    before24(w.s);w.s.time=w.s.wave!.duration;w.s.chapterFence=CROSS_CHAPTER_FENCE;
    const older=checkpoint(slot,w);
    const exact=decodeChapterRun(older.current);
    expect(exact.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    expect(exact.garden25).toBeUndefined();
    const play=new World(exact);
    play.step(0,input);expect(play.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    play.step(dt,input);expect(play.s.chapterFence).toBeUndefined();
    expect(play.s.garden25?.schedule.active?.encounter).toBe("warden");
    expect(older.current?.wave?.number).toBe(24);
    const other=new World(decodeChapterRun(open(25,"warrior").current));
    before24(other.s);ticks(other,360);expect(other.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
    expect(other.s.wave?.number).toBe(24);
  });
  for(const choice of encounterPool("garden"))it("adopts "+choice.id+" with the original Garden and compatible role",()=>{
    const {w,slot,group}=at25(choice.id),s=w.s;
    expect(s.environment?.mapId).toBe("garden");
    expect(s.gardenQa).toBeUndefined();expect(s.cavernQa).toBeUndefined();
    expect(s.ruleset).toBe("forest-sample-v1");
    expect(group.map(e=>e.kind)).toEqual(choice.members);
    for(const e of group){
      expect(s.rocks.every(r=>distance(r,e)>=e.r+r.r-.01)).toBe(true);
      expect(s.rocks.every(r=>segmentDistance(r,s.player,e)>r.r+18)).toBe(true);
    }
    const ids=group.map(e=>e.id);ticks(w,72);
    const current=checkpoint(slot,w).current!;
    expect(current.enemies.filter(e=>e.bossOrdinal===5).map(e=>e.id)).toEqual(ids);
    const lead=current.enemies.find(e=>e.id===ids[0])!;
    if(choice.home==="forest")expect(lead.forestBoss?.initialized).toBe(true);
    if(choice.home==="cavern"){expect(hasCavernBossContext(current,lead.id)).toBe(true);expect(hasCavernBossContext(current,lead.id+997)).toBe(false);}
    if(choice.id==="crystalQueen")expect(lead.cavernQueen).toBeDefined();
    if(choice.id==="twins")expect(lead.cavernTwin?.partner).toBe(ids[1]);
    if(choice.id==="mimi"||choice.id==="pudding")expect(lead.gardenBoss?.kind).toBe(choice.id);
    if(choice.id==="nicole")expect(lead.gardenNicole?.id).toBe(lead.id);
    if(choice.id==="aili")expect(lead.gardenAili?.id).toBe(lead.id);
    expect(()=>decodeGardenQa(current)).toThrow();
    expect(()=>decodeCavernQa(current)).toThrow();
    expect(()=>validateRun(current)).toThrow();
    const foreign=structuredClone(current);
    foreign.cavern25=structuredClone(foreign.garden25);
    expect(()=>decodeChapterRun(foreign)).toThrow();
  });
  it("rejects blocked spaces without consuming RNG/ID or rerolling the E4 Queen",()=>{
    const slot=open(5),w=new World(decodeChapterRun(slot.current));
    before24(w.s);
    const p=w.s.player, original=w.s.rocks.slice();
    w.s.rocks.push(...Array.from({length:16},(_,i)=>({
      x:p.x+Math.cos(i*Math.PI/8)*490,y:p.y+Math.sin(i*Math.PI/8)*490,r:70,
    })));
    for(let f=0;f<420&&w.s.wave?.number!==25;f++)ticks(w,1);
    expect(w.s.garden25?.waiting).toBe("placement");
    expect(w.s.garden25?.schedule.admitted).toBe(4);
    const {rng,nextId}=w.s;
    admitCavern25(w,spawn);
    expect(w.s.rng).toBe(rng);expect(w.s.nextId).toBe(nextId);
    expect(w.s.garden25?.schedule.active).toBeUndefined();
    w.s.rocks=original;
    admitCavern25(w,spawn);
    expect(w.s.garden25?.schedule.active?.encounter).toBe("crystalQueen");
  });
  it("keeps Queen lens ownership, path and angle through a true checkpoint and clears only its own pieces",()=>{
    const {w,slot,group}=at25("crystalQueen"),s=w.s,e=group[0];
    const original=s.rocks.map(r=>({x:r.x,y:r.y,r:r.r}));
    for(let i=0;i<140&&!e.cavernQueen?.points.length;i++)ticks(w,1);
    const q=e.cavernQueen!;expect(q.attack).toBe("create");expect(q.tell).toBeGreaterThan(0);
    const marks=q.points.map(p=>({...p}));
    expect(marks.every(p=>original.every(r=>distance(r,p)>r.r+30))).toBe(true);
    for(let i=0;i<900&&!s.rocks.some(r=>r.cavernObstacle?.orbit)&& !s.chapterFence;i++)ticks(w,1);
    expect(s.rocks.some(r=>r.cavernObstacle?.owner===e.id&&r.cavernObstacle?.orbit?.direction)).toBe(true);
    const snap=checkpoint(slot,w), restored=new World(decodeChapterRun(snap.current));
    const p=restored.s.enemies.find(x=>x.id===e.id)!;
    expect(queenOrbit(restored.s,p,p.cavernQueen!)).toEqual(queenOrbit(s,e,q));
    expect(prismPath(restored.s,p.cavernQueen!.origin,p.cavernQueen!.direction)).toEqual(prismPath(s,q.origin,q.direction));
    const corrupt=structuredClone(restored.s), orbit=corrupt.rocks.find(r=>r.cavernObstacle?.orbit)!;
    delete orbit.cavernObstacle!.orbit!.direction;
    expect(()=>decodeChapterRun(corrupt)).toThrow();
    hitBoss(restored,p);
    expect(restored.s.garden25?.cleared?.receipt.actors).toEqual([{id:e.id,kind:"crystalQueen"}]);
    expect(restored.s.rocks.filter(x=>!x.cavernObstacle).map(r=>({x:r.x,y:r.y,r:r.r}))).toEqual(original);
    expect(restored.s.rocks.some(x=>x.cavernObstacle?.owner===e.id)).toBe(false);
  });
  it("blocks a would-be twin link through solid Garden terrain and pays only after both real members fall",()=>{
    const {w,slot,group}=at25("twins"),s=w.s,[a,b]=group;
    expect(a.cavernTwin?.partner).toBe(b.id);expect(gardenBorrowedCavern(s,a.id)).toBe(true);
    s.rocks.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,r:22});
    expect(twinLinkVisible(s,a,b)).toBe(false);
    a.cavernTwin!.beam=1;ticks(w,1);expect(a.cavernTwin!.beam).toBeUndefined();
    hitBoss(w,a);expect(s.stats.bosses).toBe(4);
    expect(s.garden25?.defeated).toEqual([a.id]);
    const partial=checkpoint(slot,w),after=new World(decodeChapterRun(partial.current));
    hitBoss(after,after.s.enemies.find(x=>x.id===b.id)!);
    expect(after.s.stats.bosses).toBe(5);
    expect(after.s.garden25?.cleared?.receipt.actors.map(x=>x.id)).toEqual([a.id,b.id]);
  });
  it("records only one supported Garden limit and cannot re-open the old active backup as the same claim",()=>{
    const {w,slot,group}=at25("warden"), s=w.s;
    const before=checkpoint(slot,w);
    hitBoss(w,group[0]);
    const after=checkpoint(before,w);
    expect(after.current?.garden25?.cleared).toBeTruthy();
    expect(s.chapterFence).toBeUndefined();
    // Controlled timing boundary only in this unit; no assignments in the separate continuous proof.
    s.time=s.wave!.startedAt+s.wave!.duration;ticks(w,1);
    expect(s.chapterFence).toBe(GARDEN_25_FENCE);
    expect(()=>nextChapterSlot(after,after.revision,{kind:"save",run:s})).toThrow();
    const sealed=decodeChapterSlot(nextChapterSlot(after,after.revision,{kind:"settle",run:s}));
    expect(chapterBest(sealed.progress,"garden")).toBe(3);
    expect(sealed.progress.results.at(-1)).toMatchObject({victory:false,stars:0,supportedStop:GARDEN_25_FENCE});
    expect(nextChapterSlot(sealed,sealed.revision,{kind:"settle",run:s})).toBe(sealed);
    expect(()=>nextChapterSlot(sealed,sealed.revision,{kind:"restore-backup"})).toThrow();
    const frozen=structuredClone(s);ticks(w,300);expect(s).toEqual(frozen);
  });
});
