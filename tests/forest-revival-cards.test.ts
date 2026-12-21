import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {blank} from "../src/core/campaign";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestCombat} from "../src/core/forestCombatState";
import {REVIVAL_RULES,revivalHealth} from "../src/core/revival";
import {hasForestFreeRevivalReceipt} from "../src/core/forestRevivalCards";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import type {Run} from "../src/core/types";
const target={x:2080,y:1800};
const idle={x:0,y:0,aim:target};

function make(seed=211,rescue=0,ordinary=false) {
  const profile={...DEFAULT_PROFILE,progress:{...blank(),ranks:rescue?{rescue:1}:{}}};
  return new World(begin(createRun("standard",ordinary?"ranger":"warrior",seed,undefined,"ward","forest",
    ordinary?undefined:FOREST_SAMPLE_RULESET),profile));
}

function fatal(w:World) {
  w.s.player.invincible=0;
  w.hurt(1e6);
  expect(w.s.phase).toBe("dying");
}
function forward(w:World,from:Run["phase"]) {
  for(let i=0;i<50&&w.s.phase===from;i++)w.advancePresentation(.12);
  return w.s.phase;
}
function sampleSeed(succeeds:boolean) {
  for(let seed=1;seed<=200;seed++){
    const w=make(seed);
    expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
    fatal(w);
    if(hasForestFreeRevivalReceipt(w.s)===succeeds) return seed;
  }
  throw new Error("no real seed for the chosen test outcome");
}

describe("real reward and revival boundaries for 灵魂归来/死神拒绝",()=>{
  it("each appears through true weighted deck collect/choose and survives ordinary validation",()=>{
    for(const id of ["soul_return","death_refusal"]) {
      let proved=false;
      for(let seed=1;seed<=300;seed++){
        const w=make(seed);
        expect(eligibleForest(w.s,"forge").some((c)=>c.id===id)).toBe(false);
        placeDrop(w.s,w.s.player,"positive",1);w.step(1/60,idle);
        if(!w.s.choices.includes(id))continue;
        expect(w.choose(id)).toBe(true);
        expect(w.choose(id)).toBe(false);
        expect(validateRun(w.s).player.upgrades[id]).toBe(1);
        proved=true;break;
      }
      expect(proved,id).toBe(true);
    }
  });
  it("true death without any sparks may revive automatically, keeps the death, completes once, and makes Q/E/R ready",()=>{
    const w=make(sampleSeed(true));
    expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
    expect(grantForestCard(w.s,"soul_return","positive")).toBe(true);
    expect(grantForestCard(w.s,"final_overture","positive")).toBe(true);
    for(const i of [0,1,2])expect(w.cast(i,target)).toBe(true);
    const p=w.s.player;
    expect(p.cooldowns.every((cd)=>cd>0)).toBe(true);
    expect(w.shoot({x:p.x+40,y:p.y},{x:1,y:0},12,"enemy","test",true)).toBe(true);
    const near=w.s.bullets.at(-1)!;
    expect(w.shoot({x:p.x+420,y:p.y},{x:1,y:0},12,"enemy","test",true)).toBe(true);
    const far=w.s.bullets.at(-1)!;
    expect([near.id,far.id].every(id=>w.s.bullets.some(b=>b.id===id))).toBe(true);
    const rng=w.s.rng, time=w.s.time;
    fatal(w);
    expect(w.s.revival).toMatchObject({remaining:0,earned:0,used:0,deaths:1,freeForDeath:1});
    expect(w.s.rng).toBe(rng);
    // Checkpoint during dying, before a free birth consumes any presentation.
    const pre=new World(validateRun(w.s));
    expect(pre.revive()).toBe(false);
    expect(forward(pre,"dying")).toBe("reviving");
    expect(pre.s.time).toBe(time);
    expect(pre.s.bullets.some(b=>b.id===near.id)).toBe(false);
    expect(pre.s.bullets.some(b=>b.id===far.id)).toBe(true);
    expect(pre.effects.filter(e=>e.kind==="revive")).toHaveLength(1);
    pre.advancePresentation(.125);
    const resumed=new World(validateRun(pre.s));
    expect(resumed.effects.filter(e=>e.kind==="revive")).toHaveLength(0);
    expect(revivalHealth(resumed.s)).toBe(1);
    expect(forward(resumed,"reviving")).toBe("playing");
    expect(resumed.s.player.hp).toBe(resumed.s.player.maxHp);
    expect(resumed.s.player.cooldowns).toEqual([0,0,0]);
    expect(resumed.s.journey?.growth?.cooldownCards?.overtureCasts).toBe(1);
    expect(resumed.s.player.invincible).toBe(REVIVAL_RULES.invincible);
    expect(resumed.s.time).toBe(time);
    expect(resumed.s.rng).toBe(rng);
    expect(resumed.s.revival).toEqual(expect.objectContaining({remaining:0,earned:0,used:0,deaths:1}));
    expect(resumed.s.revival!.freeForDeath).toBeUndefined();
    expect(resumed.cast(2,target)).toBe(true); // interrupted earlier R no longer locks the button
    expect(validateRun(resumed.s).revival?.deaths).toBe(1);
  });
  it("a free revive does not debit a real starting spark, and without 灵魂归来 it keeps ordinary half-life/cooldowns",()=>{
    const w=make(sampleSeed(true),1);expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
    expect(w.s.revival).toMatchObject({earned:1,remaining:1,used:0});
    expect(w.cast(0,target)).toBe(true);
    const cd=w.s.player.cooldowns[0];
    fatal(w);
    expect(forward(w,"dying")).toBe("reviving");
    expect(w.revive()).toBe(false);
    expect(forward(w,"reviving")).toBe("playing");
    expect(w.s.player.hp).toBe(w.s.player.maxHp*.5);
    expect(w.s.player.cooldowns[0]).toBe(cd);
    expect(w.s.revival).toMatchObject({earned:1,remaining:1,used:0,deaths:1});
  });
  it("failed free roll preserves the ordinary pay/refuse transaction; 复活满血 likewise works for a real paid spark",()=>{
    const seed=sampleSeed(false), w=make(seed,1), noSpark=make(seed);
    for(const g of [w,noSpark])expect(grantForestCard(g.s,"death_refusal","positive")).toBe(true);
    expect(grantForestCard(w.s,"soul_return","positive")).toBe(true);
    expect(w.cast(0,target)).toBe(true);
    fatal(w); fatal(noSpark);
    expect(w.s.revival!.freeForDeath).toBeUndefined();
    expect(forward(w,"dying")).toBe("revive");
    expect(forward(noSpark,"dying")).toBe("dead");
    expect(w.revive()).toBe(true);expect(w.revive()).toBe(false);
    const resumed=new World(validateRun(w.s));
    expect(resumed.s.revival).toMatchObject({earned:1,remaining:0,used:1,deaths:1});
    expect(forward(resumed,"reviving")).toBe("playing");
    expect(resumed.s.player.cooldowns).toEqual([0,0,0]);
    expect(resumed.s.player.hp).toBe(resumed.s.player.maxHp);
    expect(resumed.s.revival!.used).toBe(1);
  });
  it("free birth receipts cannot be forged, inherited from another death, stripped, or copied into the old ordinary archive",()=>{
    const w=make(sampleSeed(true),1);
    expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
    fatal(w);
    for(const edit of [
      (s:Run)=>s.revival!.freeForDeath=2,
      (s:Run)=>delete s.revival!.freeForDeath,
      (s:Run)=>delete s.player.upgrades.death_refusal,
      (s:Run)=>{s.phase="revive";s.revival!.elapsed=10;},
    ]) {
      const x=structuredClone(w.s);edit(x);expect(()=>validateRun(x)).toThrow();
    }
    expect(forward(w,"dying")).toBe("reviving");
    expect(validateRun(w.s).revival!.freeForDeath).toBe(1);
    const missing=structuredClone(w.s);delete missing.revival!.freeForDeath;
    expect(()=>validateRun(missing)).toThrow();
    const old=make(91,1,true), exact=structuredClone(old.s);
    expect(grantForestCard(old.s,"death_refusal","positive")).toBe(false);
    expect(grantForestCard(old.s,"soul_return","positive")).toBe(false);
    expect(old.s).toEqual(exact);
    fatal(old);expect(forward(old,"dying")).toBe("revive");
    expect(old.revive()).toBe(true);
    expect(new World(validateRun(old.s)).s.revival!.used).toBe(1);
    const bad=structuredClone(old.s);bad.revival!.freeForDeath=1;
    expect(()=>validateRun(bad)).toThrow();
    expect(forward(old,"reviving")).toBe("playing");
    expect(old.s.player.hp).toBe(old.s.player.maxHp*.5);
  });
  it("for 512 actual deaths counts all deaths once, a stable chance near 35%, and doesn't consume run RNG",()=>{
    let successes=0;
    for(let seed=1;seed<=512;seed++){
      const w=make(seed);
      expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
      const rng=w.s.rng;fatal(w);
      successes+=Number(hasForestFreeRevivalReceipt(w.s));
      w.hurt(1e6);
      expect(w.s.revival!.deaths).toBe(1);
      expect(w.s.rng).toBe(rng);
      if(seed%17===0)expect(hasForestFreeRevivalReceipt(validateRun(w.s))).toBe(hasForestFreeRevivalReceipt(w.s));
    }
    expect(successes).toBeGreaterThan(147);
    expect(successes).toBeLessThan(213);
  });
});
