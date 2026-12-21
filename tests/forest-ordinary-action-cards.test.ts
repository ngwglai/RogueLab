import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestBarrageExtraElapsed} from "../src/core/forestAttackCards";
import {forestCombat} from "../src/core/forestCombatState";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {orbPoints} from "../src/core/forestUniversalWeapons";
import {FOREST_WEAPONS} from "../src/data/cards/starlight";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import type {Run,Vec} from "../src/core/types";

const dt=1/60,aim={x:2200,y:1800},idle={x:0,y:0,aim};
function make(seed=20,role:"ranger"|"warrior"="ranger",old=false){
  const w=new World(begin(createRun("standard",role,seed,undefined,"ward","forest",old?undefined:FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
  const wave=w.s.wave!;
  wave.spawned=wave.processed=wave.budget;wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
const give=(w:World,id:string)=>expect(grantForestCard(w.s,id,"positive")).toBe(true);
const growth=(w:World)=>w.s.journey?.growth;
const cards=(w:World)=>growth(w)?.attackCards;
const handle=(w:World)=>w.s.character==="ranger"?"bow":"blade";
function fire(w:World){
  w.s.player.weaponTimers[handle(w)]=0; // removes waiting in the fixture, never replaces a confirmed strike
  w.step(dt,idle);
}
function suspend(w:World){w.s.player.weaponTimers[handle(w)]=999;}
function dummy(w:World,dx:number,dy=0,at?:Vec){
  const p=w.s.player,d=spawn(w,"crawler",at??{x:p.x+dx,y:p.y+dy})!;
  d.speed=0;d.hp=d.maxHp=1e6;return d;
}
function until(w:World,t:number){
  for(let i=0;i<900&&w.s.time<t-1e-9;i++)w.step(Math.min(dt,t-w.s.time),idle);
  expect(w.s.time).toBeCloseTo(t,7);
}
function unheld(control:Run){
  const copy=structuredClone(control);
  delete copy.player.upgrades.triple_beat;
  delete copy.journey!.growth!.attackCards;
  return new World(validateRun(copy));
}
describe("confirmed ordinary action receipts, split from paid hit records",()=>{
  it("both cards are legitimately selectable with a weighted drop, survive archive and cannot be obtained from forging or legacy",()=>{
    for(const id of ["triple_beat","barrage"]){
      let done=false;
      for(let seed=1;seed<=300;seed++){
        const w=make(seed);
        expect(eligibleForest(w.s,"forge").some(c=>c.id===id)).toBe(false);
        placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
        if(!w.s.choices.includes(id))continue;
        expect(w.choose(id)).toBe(true);expect(w.choose(id)).toBe(false);
        expect(cards(new World(validateRun(w.s)))?.lastAction).toBe(0);
        expect(w.s.player.upgrades[id]).toBe(1);
        done=true;break;
      }
      expect(done,id).toBe(true);
      const old=make(938,"ranger",true);
      expect(grantForestCard(old.s,id,"positive")).toBe(false);
      dummy(old,80);fire(old);
      expect(validateRun(old.s).journey?.growth).toBeUndefined();
    }
  });
  it("a third actual Eileen swing doubles all direct hits, with no extra count from the Q preparation or a multi-target hit",()=>{
    let w=make(876,"warrior");give(w,"triple_beat");
    const a=dummy(w,79,18),b=dummy(w,91,-24);
    fire(w);fire(w);
    expect(cards(w)?.tripleCount).toBe(2);
    expect(w.s.stats.bySource["eirin:auto"]).toBeGreaterThan(0);
    const prev=validateRun(w.s),control=unheld(prev);
    w=new World(prev);
    expect(w.cast(0,aim)).toBe(true);expect(control.cast(0,aim)).toBe(true);
    expect(cards(w)?.tripleCount).toBe(2);
    const before=new Map(w.s.enemies.map(e=>[e.id,e.hp]));
    fire(w);fire(control);
    for(const id of [a.id,b.id]){
      const x=w.s.enemies.find(e=>e.id===id)!,y=control.s.enemies.find(e=>e.id===id)!,h=before.get(id)!;
      expect(h-y.hp).toBeGreaterThan(0);
      expect(h-x.hp).toBeCloseTo((h-y.hp)*2,5);
    }
    expect(cards(w)?.tripleCount).toBe(0);
    expect(cards(new World(validateRun(w.s)))?.tripleCount).toBe(0);
  });
  it("Lief's R counts at actual volley release exactly once and not key press, windup, periodic or skill impacts",()=>{
    const w=make(205);give(w,"triple_beat");give(w,"barrage");
    dummy(w,100);dummy(w,130,32);
    expect(w.cast(0,aim)).toBe(true);
    expect(w.cast(2,aim)).toBe(true);
    expect(cards(w)).toEqual({lastAction:0,tripleCount:0,barrageCount:0});
    until(w,.12);expect(cards(w)?.barrageCount).toBe(0);
    const reopen=new World(validateRun(w.s));
    until(reopen,.3);
    expect(reopen.s.stats.bySource["lief:r"]).toBeGreaterThan(0);
    expect(cards(reopen)?.barrageCount).toBe(1);
    until(reopen,1.5);
    expect(cards(reopen)?.tripleCount).toBe(1);
    expect(forestCombat(reopen.s)?.volleyUntil).toBe(0);
  });
  it("an actual satellite penetrating multiple enemies and an actual twelve-sword volley each register once",()=>{
    const beam=make(70),p=beam.s.player;
    give(beam,"triple_beat");give(beam,"barrage");
    const a=dummy(beam,155,-34),b=dummy(beam,300,-34);
    fire(beam);fire(beam);suspend(beam);
    give(beam,"universal_orbital_satellite");
    const before=validateRun(beam.s);
    const control=structuredClone(before);
    delete control.player.upgrades.triple_beat;
    delete control.journey!.growth!.attackCards!.tripleCount;
    const compare=new World(validateRun(control));
    const healthA=a.hp,healthB=b.hp;
    beam.step(dt,idle);compare.step(dt,idle);
    expect(beam.s.player.x).toBe(p.x);
    expect(cards(beam)?.tripleCount).toBe(0);expect(cards(beam)?.barrageCount).toBe(3);
    for(const [id,hp] of [[a.id,healthA],[b.id,healthB]]){
      const x=beam.s.enemies.find(e=>e.id===id)!,y=compare.s.enemies.find(e=>e.id===id)!;
      expect(hp-y.hp).toBeGreaterThan(0);
      expect(hp-x.hp).toBeCloseTo((hp-y.hp)*2,5);
    }
    const swords=make(71);give(swords,"triple_beat");give(swords,"barrage");
    dummy(swords,134,-4);dummy(swords,-135,-5);
    fire(swords);fire(swords);suspend(swords);give(swords,"universal_sword_array");
    swords.step(dt,idle);
    const hits=growth(swords)!.universalRuntime!.effects.filter(x=>x.weapon==="swordArray")!;
    expect(hits).toHaveLength(12);
    expect(new Set(hits.map(x=>x.attack.id))).toEqual(new Set([cards(swords)!.lastAction]));
    expect(hits.every(x=>x.attack.raw===swords.forestNumbers().power*FOREST_WEAPONS.swordArray.coefficient*2)).toBe(true);
    const reopen=new World(validateRun(swords.s));
    until(reopen,reopen.s.time+1.5);
    expect(reopen.s.stats.bySource.universal_sword_array).toBeGreaterThan(0);
    expect(cards(reopen)?.barrageCount).toBe(3);
  });
  it("empty orbits never earn an event; three actual orb contacts register once and reload cannot advance the same orbit again",()=>{
    const w=make(730);give(w,"triple_beat");give(w,"barrage");
    dummy(w,315,25);
    fire(w);fire(w);suspend(w);
    w.s.enemies=[];w.s.bullets=[]; // independent empty-map placement fixture
    give(w,"universal_orb_guard");
    until(w,5);
    expect(cards(w)?.barrageCount).toBe(2);
    const clock=growth(w)!.universalRuntime!.clocks.orbGuard!;
    expect(clock.cycleAction).toEqual({id:0,factor:1});
    const seeded=orbPoints(w.s,clock.angle).map(at=>dummy(w,0,0,at));
    const oldCycle=clock.cycle;
    w.step(dt,idle);
    expect(clock.cycle).toBe(oldCycle);
    expect(clock.cycleAction).toEqual({id:cards(w)!.lastAction,factor:2});
    expect(seeded.every(e=>e.hp<e.maxHp)).toBe(true);
    expect(cards(w)?.barrageCount).toBe(3);
    const data=validateRun(w.s);
    const reopen=new World(data);
    until(reopen,reopen.s.time+.25);
    expect(cards(reopen)?.barrageCount).toBe(3);
    const forged=structuredClone(data);
    forged.journey!.growth!.universalRuntime!.clocks.orbGuard!.cycleAction!.id++;
    expect(()=>validateRun(forged)).toThrow();
  });
  it("the twentieth real action starts exactly two simulated seconds of extra ordinary elapsed, never skill elapsed or a saved duplicate",()=>{
    let w=make(500);give(w,"barrage");give(w,"universal_smite");
    fire(w); // no actor to attack
    expect(cards(w)?.barrageCount).toBe(0);
    dummy(w,192,25);
    for(let i=0;i<19;i++)fire(w);
    const nineteenth=validateRun(w.s);
    expect(cards(w)?.barrageCount).toBe(19);
    expect(cards(w)?.barrageUntil).toBeUndefined();
    w=new World(nineteenth);
    fire(w);
    const started=w.s.time,end=cards(w)!.barrageUntil!;
    expect(end).toBeCloseTo(started+2,9);
    expect(cards(w)?.barrageCount).toBe(0);
    let loaded=new World(validateRun(w.s));
    const smiteClock=growth(loaded)!.universalRuntime!.clocks.smite!, skill=smiteClock.left;
    loaded.s.player.weaponTimers.bow=100;
    loaded.step(.05,idle);
    expect(loaded.s.player.weaponTimers.bow).toBeCloseTo(99.90,8);
    expect(smiteClock.left).toBeCloseTo(skill-.05,8);
    expect(cards(loaded)?.barrageUntil).toBe(end);
    until(loaded,end-.015);
    const nearEnd=loaded.s.player.weaponTimers.bow;
    loaded=new World(validateRun(loaded.s));
    loaded.step(.05,idle);
    expect(loaded.s.player.weaponTimers.bow).toBeCloseTo(nearEnd-.065,8);
    const after=loaded.s.player.weaponTimers.bow;
    loaded.step(.05,idle);
    expect(loaded.s.player.weaponTimers.bow).toBeCloseTo(after-.05,8);
    expect(cards(loaded)?.barrageCount).toBe(0);
    for(const edit of [
      (s:Run)=>s.journey!.growth!.attackCards!.barrageCount=20,
      (s:Run)=>s.journey!.growth!.attackCards!.barrageUntil=s.time+2.01,
      (s:Run)=>s.journey!.growth!.attackCards!.lastAction=s.nextId,
      (s:Run)=>delete s.journey!.growth!.attackCards,
      (s:Run)=>delete s.player.upgrades.barrage,
    ]){
      const copy=structuredClone(loaded.s);edit(copy);expect(()=>validateRun(copy)).toThrow();
    }
  });
});

it("a real twentieth action inside a previous barrage refreshes once, without losing accrued same-tick elapsed",()=>{
  const w=make(997);give(w,"barrage");dummy(w,143,-20);
  for(let i=0;i<20;i++)fire(w);
  const first=cards(w)!.barrageFrom!;
  expect(first).toBeCloseTo(w.s.time,9);
  for(let i=0;i<20;i++)fire(w);
  expect(cards(w)!.barrageFrom).toBe(first);
  expect(cards(w)!.barrageUntil).toBeCloseTo(w.s.time+2,9);
  expect(cards(w)!.barrageCount).toBe(0);
  expect(forestBarrageExtraElapsed(w.s,dt)).toBeCloseTo(dt,9);
  const replay=new World(validateRun(w.s));
  expect(forestBarrageExtraElapsed(replay.s,dt)).toBeCloseTo(dt,9);
  const forged=structuredClone(replay.s);delete forged.journey!.growth!.attackCards!.barrageFrom;
  expect(()=>validateRun(forged)).toThrow();
});
