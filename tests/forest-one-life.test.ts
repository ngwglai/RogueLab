import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {director} from "../src/core/director";
import {newWave} from "../src/core/waves";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestCombat} from "../src/core/forestCombatState";
import {forestDeathRefusesSpark} from "../src/core/forestRevivalCards";
import {CHAPTER_C22_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun} from "../src/services/chapterQaStorage";
import {DEFAULT_PROFILE,validateRun as validateDefault} from "../src/services/storage";
import type {Run} from "../src/core/types";

const runId=(seed:number)=>(seed+1).toString(16).padStart(32,"0");
const validateRun=(s:Run)=>s.chapterQa===1?decodeChapterRun(s,"chapters-c22"):validateDefault(s);

const dt=1/20,aim={x:2300,y:1800},idle={x:0,y:0,aim};
function make(seed=7,rescue=false,ordinary=false){
  const w=new World(ordinary
    ? begin(createRun("standard","ranger",seed,undefined,"ward","forest"),DEFAULT_PROFILE)
    : createChapterRun(freshChapterProgress(),"forest","warrior","standard",seed,runId(seed),undefined,CHAPTER_C22_CARD_POOL));
  if(rescue){
    // Actual wave director and boss reward; the private chapter UI never injects a talent.
    w.s.wave=newWave(5,w.s.time);
    director(w,1/60);
    const boss=w.s.enemies.find(e=>e.bossOrdinal===1)!;
    expect(boss.kind).toBe("warden");
    w.damage(boss,1e8,"qa-actual-boss",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
    w.step(dt,idle);
    while(w.s.phase==="upgrade"){
      const pick=w.s.choices.find(id=>id!=="one_life"&&id!=="soul_return"&&id!=="life_overflow"&&id!=="reflection");
      expect(pick).toBeDefined();expect(w.choose(pick!)).toBe(true);
    }
    expect(w.s.revival?.remaining).toBe(1);
  }
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
const own=(w:World)=>w.s.journey?.growth?.oneLifeShield;
const give=(w:World,id:string,kind:"positive"|"negative"="positive")=>expect(grantForestCard(w.s,id,kind)).toBe(true);
const steps=(w:World,count:number)=>{for(let i=0;i<count;i++)w.step(dt,idle);};
function hurt(w:World,net:number){
  expect(w.s.player.invincible).toBe(0);
  w.hurt(net/(1-w.forestNumbers().reduction));
}
function presentation(w:World,phase:Run["phase"]){
  for(let i=0;i<70&&w.s.phase===phase;i++)w.advancePresentation(.10);
  return w.s.phase;
}
describe("孤注一掷: captured basis, true independent shield, and existing committed death/return",()=>{
  it("a weighted acquired card alone captures the pre-lock basis once instead of using the locked one HP",()=>{
    let found=false;
    for(let seed=1;seed<=450;seed++){
      const w=make(seed);
      expect(eligibleForest(w.s,"forge").some(c=>c.id==="one_life")).toBe(false);
      const baseline=w.s.player.maxHp;
      placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
      if(!w.s.choices.includes("one_life"))continue;
      expect(w.choose("one_life")).toBe(true);expect(w.choose("one_life")).toBe(false);
      const copy=new World(validateRun(w.s));
      expect(copy.s.player.maxHp).toBe(1);
      expect(copy.s.player.hp).toBe(1);
      expect(own(copy)).toEqual({basis:baseline,balance:baseline*3});
      expect(copy.s.player.shield).toBe(baseline*3);
      found=true;break;
    }
    expect(found).toBe(true);
  });
  it("keeps E and overflow separate, routes each real heal only to the owned reserve, and never reports phantom HP restoration",()=>{
    const w=make(19),p=w.s.player;
    give(w,"life_overflow");
    w.heal(9999);steps(w,22);
    expect(w.cast(1,aim)).toBe(true);
    const stats=w.s.stats.healed,basis=p.maxHp;
    give(w,"one_life");
    expect(p.maxHp).toBe(1);
    expect(p.shield).toBe(basis*3+101); // original E=100, original overflow now capped at 1
    expect(w.s.journey!.growth!.overflowShield).toBe(1);
    hurt(w,131);
    expect(p.hp).toBe(1);
    expect(w.s.journey!.growth!.overflowShield).toBe(0);
    expect(forestCombat(w.s)?.guardRemaining).toBe(0);
    expect(own(w)?.balance).toBeCloseTo(basis*3-30,8);
    const restored=new World(validateRun(w.s));
    restored.heal(20);
    expect(own(restored)?.balance).toBeCloseTo(basis*3-10,8);
    expect(restored.s.journey!.growth!.overflowShield).toBe(0);
    restored.heal(20000);
    expect(own(restored)?.balance).toBe(basis*3);
    expect(restored.s.player.shield).toBe(basis*3);
    expect(restored.s.stats.healed).toBe(stats);
    expect(restored.s.player.hp).toBe(1);
  });
  it("uses pre-lock max for 不灭之躯; later stat cards cannot quietly move the captured ceiling or re-grant the shield",()=>{
    const w=make(88),p=w.s.player;
    expect(receiveForgeLayers(w.s,"vitality",2)).toBe(true);
    give(w,"heavy_armor");give(w,"immortal");
    const basis=p.maxHp;
    expect(basis).toBe(1520);
    give(w,"one_life");steps(w,22);
    hurt(w,100000);
    const after=basis*3-basis*.2;
    expect(own(w)).toEqual({basis,balance:after});
    expect(p.hp).toBe(1);
    give(w,"wither","negative");
    give(w,"strong_body");
    expect(p.shield).toBeCloseTo(after,8); // no effective max-HP increase or re-grant
    expect(receiveForgeLayers(w.s,"vitality",2)).toBe(true);
    expect(p.maxHp).toBe(1);
    // The real two-layer vitality treatment still heals 35 per layer; only that heal is redirected.
    expect(p.shield).toBeCloseTo(after+70,8);
    expect(own(w)).toEqual({basis,balance:after+70});
    expect(validateRun(w.s).journey!.growth!.oneLifeShield).toEqual(own(w));
  });
  it("after the shield is spent, existing fractional damage and no-heal-at-death rules still decide true final defeat",()=>{
    const w=make(62);give(w,"one_life");steps(w,22);
    const p=w.s.player,balance=own(w)!.balance;
    hurt(w,balance+.4);
    expect(p.shield).toBeCloseTo(0,8);
    expect(p.hp).toBeCloseTo(.6,8); // existing floating-point damage, no invented extra per-hit rounding
    expect(w.s.phase).toBe("playing");
    w.heal(.2);expect(p.hp).toBeCloseTo(.6,8);expect(own(w)?.balance).toBeCloseTo(.2,8);
    steps(w,15); // ordinary wound grace naturally expires; regen is shield, not HP
    expect(p.hp).toBeCloseTo(.6,8);
    hurt(w,100);
    expect(w.s.phase).toBe("dying");
    expect(w.s.revival?.deaths).toBe(1);
    expect(p.hp).toBe(0);
    expect(own(w)?.balance).toBe(0);
    w.heal(1000000);
    expect(validateRun(w.s).player.hp).toBe(0);
    expect(p.shield).toBe(0);
    expect(presentation(w,"dying")).toBe("dead");
    expect(w.revive()).toBe(false);
  });
  for(const soul of [false,true])it((soul?"soul-return":"paid ordinary")+" revival restores only the appropriate shield through the existing single receipt",()=>{
    const w=make(500, true);give(w,"one_life");if(soul)give(w,"soul_return");
    steps(w,22);
    const cap=own(w)!.balance;
    hurt(w,cap+100);
    expect(w.s.phase).toBe("dying");
    const copy=new World(validateRun(w.s));
    expect(presentation(copy,"dying")).toBe("revive");
    expect(copy.revive()).toBe(true);expect(copy.revive()).toBe(false);
    const last=new World(validateRun(copy.s));
    expect(last.s.revival).toMatchObject({remaining:0,earned:1,used:1,deaths:1});
    expect(own(last)?.balance).toBe(0);
    expect(presentation(last,"reviving")).toBe("playing");
    const restored=cap*(soul?1:.5);
    expect(last.s.player.hp).toBe(1);
    expect(last.s.player.shield).toBe(restored);
    expect(own(last)?.balance).toBe(restored);
    const saved=new World(validateRun(last.s));
    for(let i=0;i<40;i++)saved.advancePresentation(.1);
    expect(own(saved)?.balance).toBe(restored);
    expect(saved.s.revival?.used).toBe(1);
  });
  it("the true free revival path still has no spark debit and uses the ordinary half-shield ratio",()=>{
    let w:World|undefined;
    for(let seed=1;seed<100;seed++){
      const x=make(seed);give(x,"one_life");give(x,"death_refusal");
      if(forestDeathRefusesSpark(x.s,1)){w=x;break;}
    }
    expect(w).toBeDefined();
    steps(w!,22);const cap=own(w!)!.balance;hurt(w!,cap+50);
    expect(w!.s.revival!.freeForDeath).toBe(1);
    const clone=new World(validateRun(w!.s));
    expect(presentation(clone,"dying")).toBe("reviving");
    expect(presentation(clone,"reviving")).toBe("playing");
    expect(clone.s.player.hp).toBe(1);
    expect(own(clone)?.balance).toBe(cap*.5);
    expect(clone.s.revival).toMatchObject({remaining:0,earned:0,used:0,deaths:1});
  });
  it("strictly rejects bad basis, injury, unnecessary shield ownership, and any old archive sent with the new fields",()=>{
    const w=make(26);give(w,"one_life");expect(w.cast(1,aim)).toBe(true);
    const checkpoint=validateRun(w.s);
    for(const edit of [
      (s:Run)=>delete s.journey!.growth!.oneLifeShield,
      (s:Run)=>delete s.player.upgrades.one_life,
      (s:Run)=>s.journey!.growth!.oneLifeShield!.basis=0,
      (s:Run)=>s.journey!.growth!.oneLifeShield!.balance=Infinity,
      (s:Run)=>s.player.shield-=1,
      (s:Run)=>s.player.maxHp=10,
      (s:Run)=>s.player.hp=2,
    ]){
      const copy=structuredClone(checkpoint);edit(copy);expect(()=>validateRun(copy)).toThrow();
    }
    const old=make(27,false,true);
    expect(grantForestCard(old.s,"one_life","positive")).toBe(false);
    expect(old.s.player.maxHp).toBeGreaterThan(1);
    expect(validateRun(old.s).journey!.growth).toBeUndefined();
  });
});
