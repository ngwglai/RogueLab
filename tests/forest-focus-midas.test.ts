import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {behavior} from "../src/core/creatureAI";
import {addExperienceGem} from "../src/core/gems";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import {xpNeeded} from "../src/data/content";
import type {Enemy,Run} from "../src/core/types";

const dt=1/60,aim={x:2200,y:1800},idle={x:0,y:0,aim};
function make(seed:number,old=false){
  const w=new World(begin(createRun("standard","ranger",seed,undefined,"ward","forest",old?undefined:FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
  const wave=w.s.wave!;
  wave.spawned=wave.processed=wave.budget;wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=999;
  return w;
}
function reach(w:World,level:number){
  const steps=Array.from({length:level-w.s.player.level},(_,i)=>xpNeeded(w.s.player.level+i));
  addExperienceGem(w.s,w.s.player,steps.reduce((a,b)=>a+b,0));
  w.step(dt,idle);
  expect(w.s.player.level).toBe(level);
}
function pickNeutral(w:World,search=false){
  if(w.s.phase!=="upgrade")return true;
  const choice=w.s.choices.find(id=>!["focus_stars","elite_hunter","windfall","silver_chest","gold_chest","forbidden_book","star_baptism","cleanse_light"].includes(id));
  if(!choice&&search)return false;
  expect(choice).toBeDefined();expect(w.choose(choice!)).toBe(true);
  return true;
}
function e(w:World, y=0, elite=false){
  const x=spawn(w,"crawler",{x:w.s.player.x+80,y:w.s.player.y+y},elite)!;
  x.speed=0;x.maxHp=x.hp=4000;return x;
}
const ledger=(w:World)=>w.s.journey?.growth?.focusStreak;
function hit(w:World,target:Enemy,kind:"hit"|"proc"|"burn"="hit",type:"attack"|"skill"|"card"="attack",raw=100) {
  const hp=target.hp;
  w.damage(target,raw,"verified-contact",false,w.s.player,{kind,damageType:type,attackId:w.s.nextId++});
  return hp-target.hp;
}
describe("群星聚焦",()=>{
  it("requires the actual level-five gain, and admits a weighted legal selection only after it",()=>{
    const low=make(12);
    expect(grantForestCard(low.s,"focus_stars","positive")).toBe(false);
    reach(low,4);pickNeutral(low);
    expect(eligibleForest(low.s,"positive").some(c=>c.id==="focus_stars")).toBe(false);
    let got=false;
    for(let seed=1;seed<=500;seed++){
      const w=make(seed);reach(w,5);if(!pickNeutral(w,true))continue;
      placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
      if(!w.s.choices.includes("focus_stars"))continue;
      expect(w.choose("focus_stars")).toBe(true);
      const copy=validateRun(w.s);
      expect(copy.player.upgrades.focus_stars).toBe(1);
      expect(copy.journey!.growth!.focusStreak).toBeUndefined();
      got=true;break;
    }
    expect(got).toBe(true);
  });
  it("per contact adds four percentage points, saturates after ten, does not use periodic/card impacts, and resets when switching",()=>{
    const w=make(127);reach(w,5);pickNeutral(w);
    expect(grantForestCard(w.s,"focus_stars","positive")).toBe(true);
    const a=e(w,12),b=e(w,-20);
    expect(hit(w,a)).toBeCloseTo(100,6);
    expect(hit(w,a,"hit","skill")).toBeCloseTo(104,6);
    expect(hit(w,b,"burn","skill")).toBeCloseTo(100,6);
    expect(hit(w,b,"proc","card")).toBeCloseTo(100,6);
    expect(hit(w,b,"hit","attack",0)).toBeCloseTo(0,6);
    expect(ledger(w)).toEqual({target:a.id,contacts:2});
    for(let count=2;count<=12;count++)expect(hit(w,a)).toBeCloseTo(100*(1+Math.min(10,count)*.04),6);
    expect(ledger(w)).toEqual({target:a.id,contacts:10});
    const copy=new World(validateRun(w.s));
    expect(ledger(copy)).toEqual(ledger(w));
    expect(hit(copy,copy.s.enemies.find(x=>x.id===b.id)!)).toBeCloseTo(100);
    expect(ledger(copy)).toEqual({target:b.id,contacts:1});
    expect(hit(copy,copy.s.enemies.find(x=>x.id===a.id)!)).toBeCloseTo(100);
    expect(ledger(copy)).toEqual({target:a.id,contacts:1});
  });
  it("actual absorbed direct impact is a contact; add condition to existing elite bonus, not multiply it",()=>{
    const w=make(18);reach(w,5);pickNeutral(w);
    expect(grantForestCard(w.s,"focus_stars","positive")).toBe(true);
    expect(grantForestCard(w.s,"elite_hunter","positive")).toBe(true);
    const a=e(w,0,true),shield=behavior(a);shield.shield=80;
    expect(hit(w,a,"hit","attack",10)).toBe(0);
    expect(shield.shield).toBeCloseTo(65);
    expect(ledger(w)).toEqual({target:a.id,contacts:1});
    shield.shield=0;
    expect(hit(w,a)).toBeCloseTo(154,6); // 1 + .50 elite + .04 successive hit
    expect(ledger(w)).toEqual({target:a.id,contacts:2});
    for (const edit of [
      (s:Run)=>s.journey!.growth!.focusStreak!.target=s.nextId,
      (s:Run)=>s.journey!.growth!.focusStreak!.contacts=11,
      (s:Run)=>s.journey!.growth!.focusStreak!.contacts=.5,
      (s:Run)=>delete s.player.upgrades.focus_stars,
    ]){
      const copy=structuredClone(w.s);edit(copy);expect(()=>validateRun(copy)).toThrow();
    }
  });
  it("actual confirmed Q and real projectile settle into the history; ordinary unmarked legacy never activates it",()=>{
    const w=make(19);reach(w,5);pickNeutral(w);
    expect(grantForestCard(w.s,"focus_stars","positive")).toBe(true);
    const a=e(w,0);
    expect(w.cast(0,aim)).toBe(true);
    expect(ledger(w)).toBeUndefined();
    for(let i=0;i<30&&ledger(w)===undefined;i++)w.step(dt,idle);
    expect(w.s.stats.bySource["lief:q"]).toBeGreaterThan(0);
    expect(ledger(w)).toEqual({target:a.id,contacts:1});
    const old=make(20,true);
    expect(grantForestCard(old.s,"focus_stars","positive")).toBe(false);
    hit(old,e(old));
    expect(ledger(old)).toBeUndefined();
    expect(validateRun(old.s).journey?.growth).toBeUndefined();
  });
});
it("点石成金 pays only real crossed levels once and preserves no extra payout on repeated reload or choice",()=>{
  const w=make(321), s=w.s;
  expect(grantForestCard(s,"midas","positive")).toBe(true);
  const base=s.journey!.gold;
  reach(w,5); // a real XP gem crosses four levels, including one ordinary reward screen
  expect(s.journey!.gold-base).toBe((2+3+4+5)*3);
  expect(s.phase).toBe("upgrade");
  let replay=new World(validateRun(s));
  replay.step(dt,idle); // waiting on an ordinary choice cannot advance levels again
  expect(replay.s.journey!.gold).toBe(s.journey!.gold);
  pickNeutral(replay);
  replay=new World(validateRun(replay.s));
  for(let i=0;i<65;i++)replay.step(dt,idle);
  expect(replay.s.journey!.gold).toBe(s.journey!.gold);
  reach(replay,6);
  expect(replay.s.journey!.gold-s.journey!.gold).toBe(18);
  expect(validateRun(replay.s).player.level).toBe(6);
});
