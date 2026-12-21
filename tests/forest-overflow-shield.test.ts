import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestCombat} from "../src/core/forestCombatState";
import {CHAPTER_C22_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun} from "../src/services/chapterQaStorage";
import {DEFAULT_PROFILE,validateRun as validateDefault} from "../src/services/storage";
import type {Run} from "../src/core/types";

const runId=(seed:number)=>(seed+1).toString(16).padStart(32,"0");
const validateRun=(s:Run)=>s.chapterQa===1?decodeChapterRun(s,"chapters-c22"):validateDefault(s);

const dt=1/20,aim={x:2250,y:1800},idle={x:0,y:0,aim};
function make(seed=8,role:"ranger"|"warrior"="warrior",old=false){
  const w=new World(old
    ? begin(createRun("standard",role,seed,undefined,"ward","forest"),DEFAULT_PROFILE)
    : createChapterRun(freshChapterProgress(),"forest",role,"standard",seed,runId(seed),undefined,CHAPTER_C22_CARD_POOL));
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;wave.status="active";wave.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
const give=(w:World,id:string,kind:"positive"|"negative"="positive")=>expect(grantForestCard(w.s,id,kind)).toBe(true);
const overflow=(w:World)=>w.s.journey?.growth?.overflowShield;
function wait(w:World,time:number){
  const end=w.s.time+time;
  for(let n=0;n<3000&&w.s.time+1e-9<end;n++)w.step(Math.min(dt,end-w.s.time),idle);
  expect(w.s.time).toBeCloseTo(end,7);
}
function actualHurt(w:World,net:number){
  expect(w.s.player.invincible).toBe(0);
  w.hurt(net/(1-w.forestNumbers().reduction));
}
describe("生命溢出: independent shield balance, true healing and actual absorption",()=>{
  it("enters only the true weighted positive drop, never starts filled, and keeps its own normal save field",()=>{
    let acquired=false;
    for(let seed=1;seed<=500;seed++){
      const w=make(seed);
      expect(eligibleForest(w.s,"forge").some(c=>c.id==="life_overflow")).toBe(false);
      placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
      if(!w.s.choices.includes("life_overflow"))continue;
      expect(w.choose("life_overflow")).toBe(true);expect(w.choose("life_overflow")).toBe(false);
      const copy=new World(validateRun(w.s));
      expect(copy.s.player.upgrades.life_overflow).toBe(1);
      expect(overflow(copy)).toBe(0);
      expect(copy.s.player.shield).toBe(0);
      acquired=true;break;
    }
    expect(acquired).toBe(true);
  });
  it("heals HP first, reports exact real HP, then generated excess tops up even with E and other shields",()=>{
    const w=make(9),p=w.s.player;
    wait(w,1.1);actualHurt(w,55);
    const total=w.s.stats.healed;
    give(w,"life_overflow");
    expect(w.cast(1,aim)).toBe(true);
    expect(p.shield).toBe(100);
    w.heal(60);
    expect(p.hp).toBe(p.maxHp);
    expect(overflow(w)).toBeCloseTo(5,8);
    expect(w.s.stats.healed-total).toBeCloseTo(55,8);
    give(w,"cleanse_light");
    expect(overflow(w)).toBeCloseTo(5+p.maxHp*.2,8);
    w.heal(100000);
    expect(overflow(w)).toBe(p.maxHp);
    expect(p.shield).toBe(p.maxHp+120);
    expect(forestCombat(w.s)?.guardRemaining).toBe(100);
    const copy=new World(validateRun(w.s));
    expect(copy.s.player.shield).toBe(copy.s.player.maxHp+120);
    expect(overflow(copy)).toBe(copy.s.player.maxHp);
    expect(copy.s.stats.healed).toBe(w.s.stats.healed);
  });
  it("a partially paid E expiry cannot erase other shields, and standard damage only debits their true owners",()=>{
    const w=make(88),p=w.s.player;
    give(w,"life_overflow");give(w,"cleanse_light");wait(w,1.1);
    w.heal(9999);expect(w.cast(1,aim)).toBe(true);
    actualHurt(w,54);
    expect(forestCombat(w.s)?.guardRemaining).toBeCloseTo(46);
    expect(overflow(w)).toBe(p.maxHp);
    const loaded=new World(validateRun(w.s)),q=loaded.s.player;
    wait(loaded,4.1); // scoped guard expires, full overflow and the independent +20 still exist
    expect(forestCombat(loaded.s)?.guardRemaining).toBe(0);
    expect(q.shield).toBeCloseTo(q.maxHp+20);
    actualHurt(loaded,96);
    expect(q.hp).toBe(q.maxHp);
    expect(overflow(loaded)).toBeCloseTo(q.maxHp-76,8);
    expect(q.shield).toBeCloseTo(overflow(loaded)!,8);
    const archived=validateRun(loaded.s);
    expect(archived.journey!.growth!.overflowShield).toBeCloseTo(overflow(loaded)!,8);
  });
  it("changing max HP caps only this reserve; increasing max HP does not create healing or drain E",()=>{
    const w=make(30),p=w.s.player;give(w,"life_overflow");give(w,"cleanse_light");
    expect(w.cast(1,aim)).toBe(true);w.heal(90000);
    const before=p.maxHp;
    give(w,"wither","negative");
    expect(p.maxHp).toBeCloseTo(before*.88);
    expect(p.shield).toBeCloseTo(p.maxHp+120);
    expect(overflow(w)).toBeCloseTo(p.maxHp);
    const paid=overflow(w);
    expect(receiveForgeLayers(w.s,"vitality")).toBe(true);
    expect(p.maxHp).toBeGreaterThan(paid!);
    expect(overflow(w)).toBe(paid);
    expect(p.shield).toBeCloseTo(paid!+120);
    expect(validateRun(w.s).forestedCombat?.guardRemaining).toBe(100);
  });
  it("real natural regeneration becomes overflow only while alive, and exhausted shields cannot prevent lethal priority",()=>{
    const w=make(31,"ranger"),p=w.s.player;give(w,"life_overflow");wait(w,1.5);
    expect(overflow(w)).toBeCloseTo(1.2,7);
    const healed=w.s.stats.healed;actualHurt(w,2000);
    expect(w.s.phase).toBe("dying");expect(p.hp).toBe(0);
    expect(p.shield).toBe(0);expect(overflow(w)).toBe(0);
    w.heal(1e6);
    const dead=validateRun(w.s);
    expect(dead.journey!.growth!.overflowShield).toBe(0);
    expect(dead.stats.healed).toBe(healed);
  });
  it("rejects missing, over-cap, double-claimed guard, non-finite or unowned shields and leaves legacy unchanged",()=>{
    const w=make(36);
    give(w,"life_overflow");expect(w.cast(1,aim)).toBe(true);w.heal(9999);
    for(const edit of [
      (s:Run)=>delete s.journey!.growth!.overflowShield,
      (s:Run)=>s.journey!.growth!.overflowShield=s.player.maxHp+1,
      (s:Run)=>s.player.shield-=50,
      (s:Run)=>s.journey!.growth!.overflowShield=Infinity,
      (s:Run)=>delete s.player.upgrades.life_overflow,
    ]){
      const changed=structuredClone(w.s);edit(changed);expect(()=>validateRun(changed)).toThrow();
    }
    const old=make(18,"ranger",true);
    expect(grantForestCard(old.s,"life_overflow","positive")).toBe(false);
    old.heal(10000);
    expect(old.s.player.shield).toBe(0);
    expect(validateRun(old.s).journey?.growth).toBeUndefined();
  });
});
