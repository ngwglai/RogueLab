import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {eligibleForest} from "../src/core/forestCards";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {forestGrowth} from "../src/core/forestGrowthState";
import {childSpawn, behavior} from "../src/core/creatureAI";
import {spawn} from "../src/core/director";
import {placeDrop} from "../src/core/drops";
import {random} from "../src/core/math";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import {xpNeeded} from "../src/data/content";
import type {Enemy,Run} from "../src/core/types";
const step=1/60, idle={x:0,y:0,aim:{x:2100,y:1800}};
function fresh(seed:number,role:"ranger"|"warrior"="ranger") {
  const w=new World(begin(createRun("standard",role,seed,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;
  wave.status="active"; wave.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
function readyHunt(w:World, search=false) {
  const p=w.s.player;
  p.xp+=Array.from({length:4},(_,i)=>xpNeeded(i+1)).reduce((a,b)=>a+b);
  w.step(step,idle);
  expect(p.level).toBe(5);
  expect(w.s.phase).toBe("upgrade");
  // A legal incidental choice must not silently provide this test's forge prerequisite.
  const chosen=w.s.choices.find(id=>!["silver_chest","gold_chest","forbidden_book","star_baptism"].includes(id));
  if (!chosen&&search)return false;
  expect(chosen).toBeDefined();
  expect(w.choose(chosen!)).toBe(true);
  expect(w.s.phase).toBe("playing");
  expect(eligibleForest(w.s,"positive").some(c=>c.id==="blood_hunt")).toBe(false);
  expect(receiveForgeLayers(w.s,"critical")).toBe(true);
  return true;
}
function typeHit(w:World,e:Enemy,damage:number,id:number,kind:"attack"|"skill"|"card"="attack",crit=true) {
  const hp=e.hp;
  w.damage(e,damage,"valid-fixture-hit",crit,w.s.player,{kind:kind==="card"?"proc":"hit",damageType:kind,attackId:id});
  return hp-e.hp;
}
function testRng(makesCrit:boolean) {
  for(let rng=1;rng<=500;rng++)if((random({rng} as Run)<.18)===makesCrit) return rng;
  throw new Error("No deterministic crit fixture seed");
}
const mob=(w:World)=>spawn(w,"crawler",{x:2050,y:1850})!;
const meter=(w:World)=>forestGrowth(w.s)!;
function take(w:World,actual:number) {
  w.s.player.invincible=0;
  w.hurt(actual/(w.s.character==="warrior"?.9:.96));
}
describe("eligible receipts for 血色追猎 and 鲜血契机",()=>{
  it("both show up through true weighted draws; 血色追猎 needs actual level 5 and an acquired 鹰眼",()=>{
    let unlocked=false, low=fresh(22);
    expect(grantForestCard(low.s,"blood_hunt","positive")).toBe(false);
    expect(receiveForgeLayers(low.s,"critical")).toBe(true);
    expect(grantForestCard(low.s,"blood_hunt","positive")).toBe(false);
    for (const id of ["blood_hunt","blood_opportunity"]) {
      let got=false;
      for(let seed=1;seed<=1000;seed++){
        const w=fresh(seed);
        if (id==="blood_hunt"&&!readyHunt(w,true))continue;
        expect(eligibleForest(w.s,"forge").some(c=>c.id===id)).toBe(false);
        placeDrop(w.s,w.s.player,"positive",1);
        w.step(step,idle);
        if(!w.s.choices.includes(id))continue;
        expect(w.choose(id)).toBe(true);expect(w.choose(id)).toBe(false);
        expect(validateRun(w.s).player.upgrades[id]).toBe(1);
        got=true;
        if(id==="blood_hunt")unlocked=true;
        break;
      }
      expect(got,id).toBe(true);
    }
    expect(unlocked).toBe(true);
  });
  it("arms from a genuine critical attack kill and consumes one distinct attack, not own volley, skill, card or summoned child",()=>{
    const w=fresh(69);readyHunt(w);
    expect(grantForestCard(w.s,"blood_hunt","positive")).toBe(true);
    expect(grantForestCard(w.s,"spell_crit","positive")).toBe(true);
    const a=mob(w), action=w.forestAttack("attack").id;
    a.hp=5;w.s.rng=testRng(true);
    expect(typeHit(w,a,20,action)).toBeGreaterThan(5);
    expect(meter(w).forcedCrit).toBe(true);
    expect(meter(w).huntFromAttack).toBe(action);
    const b=mob(w), c=mob(w),d=mob(w), child=childSpawn(w,d,"crawler",{x:2200,y:1860})!;
    w.s.rng=testRng(false);
    const ordinary=typeHit(w,b,2,action);
    expect(ordinary).toBeCloseTo(2,6);
    expect(meter(w).forcedCrit).toBe(true);
    w.s.rng=testRng(true);
    expect(typeHit(w,c,2,w.forestAttack("skill").id,"skill")).toBeCloseTo(4,6);
    expect(meter(w).forcedCrit).toBe(true);
    expect(typeHit(w,d,2,w.forestAttack("card").id,"card")).toBeCloseTo(2,6);
    expect(meter(w).forcedCrit).toBe(true);
    w.s.rng=testRng(false);
    expect(typeHit(w,child,2,w.forestAttack("attack").id)).toBeCloseTo(2,6);
    expect(meter(w).forcedCrit).toBe(true);
    w.step(step,idle); // exact rewarded-death settlement before archiving
    const loaded=new World(validateRun(w.s)), next=mob(loaded), again=loaded.forestAttack("attack").id;
    loaded.s.rng=testRng(false);
    expect(typeHit(loaded,next,2,again)).toBeCloseTo(4.5,6);
    expect(meter(loaded).forcedCrit).toBe(false);
    loaded.s.rng=testRng(false);
    expect(typeHit(loaded,next,2,again)).toBeCloseTo(2,6);
    expect(meter(new World(validateRun(loaded.s))).huntFromAttack).toBeUndefined();
  });
  it("a hit absorbed entirely by shield still spends exactly one attack bonus, and exceptions never arm it",()=>{
    const w=fresh(43);readyHunt(w);
    expect(grantForestCard(w.s,"blood_hunt","positive")).toBe(true);
    const d=mob(w);d.hp=1;typeHit(w,d,10,w.forestAttack("card").id,"card");
    expect(meter(w).forcedCrit).toBe(false);
    const owner=mob(w),fake=childSpawn(w,owner,"crawler",{x:2160,y:1850})!;
    fake.hp=1;w.s.rng=testRng(true);typeHit(w,fake,10,w.forestAttack("attack").id);
    expect(meter(w).forcedCrit).toBe(false);
    const same=mob(w);same.hp=1;w.s.rng=testRng(true);typeHit(w,same,10,w.forestAttack("attack").id);
    expect(meter(w).forcedCrit).toBe(true);
    const shielded=mob(w);behavior(shielded).shield=25;
    const s=w.forestAttack("attack").id;
    w.s.rng=testRng(false);
    expect(typeHit(w,shielded,2,s)).toBe(0);
    expect(shielded.behavior!.shield).toBeCloseTo(20.5,6);
    expect(meter(w).forcedCrit).toBe(false);
    w.s.rng=testRng(false);
    expect(typeHit(w,shielded,2,s)).toBe(0);
    expect(shielded.behavior!.shield).toBeCloseTo(18.5,6);
    expect(meter(w).forcedCrit).toBe(false);
  });
  it("血色追猎 rejects a missing, future or unowned charge receipt",()=>{
    const w=fresh(773);readyHunt(w);expect(grantForestCard(w.s,"blood_hunt","positive")).toBe(true);
    const own=w.forestAttack("attack").id, e=mob(w);
    e.hp=1;w.s.rng=testRng(true);typeHit(w,e,10,own);w.step(step,idle);
    expect(meter(w).forcedCrit).toBe(true);expect(validateRun(w.s).journey?.growth?.huntFromAttack).toBe(own);
    for(const edit of [
      (s:Run)=>delete forestGrowth(s)!.huntFromAttack,
      (s:Run)=>forestGrowth(s)!.huntFromAttack=s.nextId,
      (s:Run)=>forestGrowth(s)!.forcedCrit=false,
      (s:Run)=>delete s.player.upgrades.blood_hunt,
    ]) {
      const copy=structuredClone(w.s);edit(copy);expect(()=>validateRun(copy)).toThrow();
    }
  });
  it("鲜血契机 uses post-shield paid HP with the max for each hit and persists fractions across changed max health",()=>{
    const w=fresh(171,"warrior"), p=w.s.player;
    expect(grantForestCard(w.s,"blood_opportunity","positive")).toBe(true);
    p.shield=60;take(w,50);
    expect(p.shield).toBeCloseTo(10);
    expect(meter(w).bloodLossRatio).toBe(0);
    p.shield=0;
    const initial=p.maxHp;
    take(w,initial*.4);expect(meter(w).bloodLossRatio).toBeCloseTo(.4);
    w.heal(initial*.4);
    take(w,initial*.55);expect(meter(w).bloodLossRatio).toBeCloseTo(.95);
    const reopened=new World(validateRun(w.s)), q=reopened.s.player;
    expect(receiveForgeLayers(reopened.s,"vitality")).toBe(true);
    const now=q.maxHp, previous=q.hp, healed=reopened.s.stats.healed;
    expect(now).toBe(initial+40);
    take(reopened,now*.10);
    expect(q.hp).toBeCloseTo(previous-now*.10+now*.50,8);
    expect(reopened.s.stats.healed-healed).toBeCloseTo(now*.50,8);
    expect(meter(reopened).bloodLossRatio).toBeCloseTo(.05,8);
    const data=validateRun(reopened.s);
    expect(data.player.hp).toBe(q.hp);
    expect(data.stats.healed).toBe(reopened.s.stats.healed);
    take(reopened,now*.05);
    expect(meter(reopened).bloodLossRatio).toBeCloseTo(.10,8);
  });
  it("鲜血契机 neither preempts a lethal hit nor grants legacy effects or a forged restored heal",()=>{
    const w=fresh(216,"warrior"), p=w.s.player;
    expect(grantForestCard(w.s,"blood_opportunity","positive")).toBe(true);
    take(w,p.maxHp*.86);
    const healed=w.s.stats.healed;
    take(w,p.maxHp*.40);
    expect(w.s.phase).toBe("dying");
    expect(w.s.revival!.deaths).toBe(1);
    expect(p.hp).toBe(0);
    expect(w.s.stats.healed).toBe(healed);
    expect(meter(w).bloodLossRatio).toBeCloseTo(.86,8);
    expect(validateRun(w.s).player.hp).toBe(0);
    const evil=structuredClone(w.s);forestGrowth(evil)!.bloodLossRatio=1;
    expect(()=>validateRun(evil)).toThrow();
    const old=new World(begin(createRun("standard","ranger",57),DEFAULT_PROFILE));
    expect(grantForestCard(old.s,"blood_opportunity","positive")).toBe(false);
    expect(grantForestCard(old.s,"blood_hunt","positive")).toBe(false);
    expect(forestGrowth(validateRun(old.s))).toBeUndefined();
  });
});
