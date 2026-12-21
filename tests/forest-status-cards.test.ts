import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {addBuff,temporary} from "../src/core/environment";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import type {Run} from "../src/core/types";
import type {BuffKind} from "../src/core/environmentTypes";

const dt=1/20, aim={x:2200,y:1800}, idle={x:0,y:0,aim};
function make(seed=20,role:"ranger"|"warrior"="ranger",old=false){
  const w=new World(begin(createRun("standard",role,seed,undefined,"ward","forest",old?undefined:FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
  const wave=w.s.wave!;
  wave.spawned=wave.processed=wave.budget;
  wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
function advance(w:World,time:number){
  for(let i=0;i<3000&&w.s.time+1e-9<time;i++)w.step(Math.min(dt,time-w.s.time),idle);
  expect(w.s.time).toBeCloseTo(time,6);
}
function hostile(w:World,kind:"slow"|"curseHaste"|"curseCooldown"){
  const {x,y}=w.s.player;
  expect(w.shoot({x:x+8,y},{x:-1,y:0},12,"enemy","crawler",true,{status:kind})).toBe(true);
  w.step(dt,idle);
  expect(w.s.bullets.filter(b=>b.enemy)).toHaveLength(0);
}
const life=(w:World,id:BuffKind)=>w.s.environment?.buffs.find(b=>b.kind===id)?.life;
const cleanseAt=(w:World)=>w.s.journey?.growth?.talismanNextAt;
const give=(w:World,id:string,kind:"positive"|"negative"="positive")=>expect(grantForestCard(w.s,id,kind)).toBe(true);
describe("temporary enemy statuses are registered separately from ambient/positive buffs and persistent cards",()=>{
  it("both independently appear in the weighted normal drop path, never in forge, and serialize only due state",()=>{
    for(const id of ["debuff_resistance","talisman"]){
      let found=false;
      for(let seed=1;seed<=300;seed++){
        const w=make(seed);
        expect(eligibleForest(w.s,"forge").some(c=>c.id===id)).toBe(false);
        placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
        if(!w.s.choices.includes(id))continue;
        expect(w.choose(id)).toBe(true);
        expect(w.choose(id)).toBe(false);
        const replay=new World(validateRun(w.s));
        expect(replay.s.player.upgrades[id]).toBe(1);
        expect(cleanseAt(replay)).toBe(id==="talisman"?replay.s.time+30:undefined);
        found=true;break;
      }
      expect(found,id).toBe(true);
    }
  });
  it("real hostile projectile extends only the newly applied duration by 70%; a longer ambient effect is not shortened",()=>{
    const w=make();
    give(w,"debuff_resistance");give(w,"lead_foot","negative");
    advance(w,1.10);
    addBuff(w.s,"slow",4); // existing ambient source
    addBuff(w.s,"speed",8); // unmodified positive
    const hp=w.s.player.hp;
    hostile(w,"slow");
    expect(w.s.player.hp).toBeLessThan(hp);
    expect(life(w,"slow")).toBeCloseTo(4-dt,8);
    expect(life(w,"speed")).toBeCloseTo(8-dt,8);
    expect(w.s.player.upgrades.lead_foot).toBe(1);
    advance(w,1.85);hostile(w,"curseHaste");
    expect(life(w,"curseHaste")).toBeCloseTo(3.5);
    expect(temporary(w.s,"interval")).toBe(.8);
    const replay=new World(validateRun(w.s));
    expect(life(replay,"curseHaste")).toBeCloseTo(3.5);
    advance(replay,2.6);hostile(replay,"curseHaste");
    expect(life(replay,"curseHaste")).toBeCloseTo(3.5); // no repeated multiplier on refresh
    expect(life(replay,"speed")).toBeGreaterThan(5);
  });
  it("actual enemy-zone effect shrinks only on a real hit; existing E guard still rejects temporary enemy debuffs",()=>{
    const w=make(20),p=w.s.player;
    give(w,"debuff_resistance");advance(w,1.1);
    const hp=p.hp;
    const z=w.zone({x:p.x,y:p.y},32,20,"forestLoneRoar",true,0,.15,"wolfKing");
    expect(z).toBeDefined();
    w.step(dt,idle);
    expect(p.hp).toBeLessThan(hp);
    expect(life(w,"slow")).toBeCloseTo(1.6*.7,7);
    const guarded=make(21,"warrior");give(guarded,"debuff_resistance");advance(guarded,1.1);
    expect(guarded.cast(1,aim)).toBe(true);
    const before=guarded.s.player.shield;
    hostile(guarded,"slow");
    expect(guarded.s.player.shield).toBeLessThan(before);
    expect(guarded.s.player.shield).toBeGreaterThan(0);
    expect(life(guarded,"slow")).toBeUndefined();
  });
  it("first and second pulses occur on the absolute 30s local time, with no pause/restore replay and no permanent cleansing",()=>{
    const w=make(1729);
    give(w,"talisman");give(w,"wither","negative");give(w,"debuff_resistance");
    const start=cleanseAt(w)!;
    advance(w,start-.30);
    addBuff(w.s,"weak",5);
    addBuff(w.s,"haste",9);
    hostile(w,"curseCooldown");
    expect(life(w,"weak")).toBeDefined();
    expect(life(w,"curseCooldown")).toBeCloseTo(3.5);
    // A normal menu phase consumes no simulation time; the archive still carries the same due instant.
    placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
    expect(w.s.phase).toBe("upgrade");
    const paused=w.s.time;
    for(let i=0;i<90;i++)w.step(dt,idle);
    expect(w.s.time).toBe(paused);
    const replay=new World(validateRun(w.s));
    expect(cleanseAt(replay)).toBe(start);
    const choice=replay.s.choices.find(c=>!["cleanse_light","star_baptism","forbidden_book"].includes(c));
    expect(choice).toBeDefined();
    expect(replay.choose(choice!)).toBe(true);
    advance(replay,start-.05);
    expect(life(replay,"curseCooldown")).toBeDefined();
    replay.step(dt,idle);
    expect(life(replay,"weak")).toBeUndefined();
    expect(life(replay,"curseCooldown")).toBeUndefined();
    expect(life(replay,"haste")).toBeGreaterThan(8);
    expect(replay.s.player.upgrades.wither).toBe(1);
    expect(replay.effects.filter(e=>e.text==="护身符")).toHaveLength(1);
    expect(cleanseAt(replay)).toBe(start+30);
    const repeated=new World(validateRun(replay.s));
    addBuff(repeated.s,"weak",1);
    repeated.step(dt,idle);
    expect(life(repeated,"weak")).toBeGreaterThan(0);
    expect(repeated.effects.filter(e=>e.text==="护身符")).toHaveLength(0);
    advance(repeated,start+29.9);
    addBuff(repeated.s,"slow",4);advance(repeated,start+30+.002);
    expect(life(repeated,"slow")).toBeUndefined();
    expect(cleanseAt(repeated)).toBe(start+60);
  });
  it("rejects missing, orphaned, infinite or far-future cleanse receipts; old mode keeps full hostile duration",()=>{
    const w=make();give(w,"talisman");
    for(const edit of [
      (s:Run)=>delete s.journey!.growth!.talismanNextAt,
      (s:Run)=>delete s.player.upgrades.talisman,
      (s:Run)=>s.journey!.growth!.talismanNextAt=Infinity,
      (s:Run)=>s.journey!.growth!.talismanNextAt=s.time+31,
      (s:Run)=>s.journey!.growth!.talismanNextAt=s.time-1,
    ]){
      const forged=structuredClone(w.s);edit(forged);expect(()=>validateRun(forged)).toThrow();
    }
    const old=make(23,"ranger",true);
    expect(grantForestCard(old.s,"talisman","positive")).toBe(false);
    expect(grantForestCard(old.s,"debuff_resistance","positive")).toBe(false);
    advance(old,1.2);hostile(old,"slow");expect(life(old,"slow")).toBe(5);
    expect(validateRun(old.s).journey?.growth).toBeUndefined();
  });
});
