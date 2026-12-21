import { describe, expect, it, vi } from "vitest";
import { createRun } from "../src/core/create";
import { World } from "../src/core/world";
import { begin } from "../src/core/market";
import { blank } from "../src/core/campaign";
import { FOREST_SAMPLE_RULESET, runSlotKeys } from "../src/core/rulesets";
import { forestGrowth } from "../src/core/forestGrowthState";
import { eligibleForest } from "../src/core/forestCards";
import { grantForestCard, receiveForgeLayers } from "../src/core/forestRewards";
import { placeDrop } from "../src/core/drops";
import { DEFAULT_PROFILE, loadRun, saveRun, validateRun } from "../src/services/storage";
import { director, spawn } from "../src/core/director";
import { childSpawn, behavior } from "../src/core/creatureAI";
import { newWave } from "../src/core/waves";
import { forestKillType, FOREST_ARROW_GROUP_CAP } from "../src/core/forestCombatState";
import { forestSkill } from "../src/data/forestSkills";
import { xpNeeded } from "../src/data/content";
import type { Enemy } from "../src/core/types";

const IDS = ["mana_return","echo_q","extreme_focus","final_overture","ultimate_hunter"] as const;
const aim={x:2070,y:1800}, step=1/60, idle={x:0,y:0,aim};
type Aid=(typeof IDS)[number];
function run(seed=813, role:"ranger"|"warrior"="ranger", mode:"standard"|"endless"="standard") {
  const profile={...DEFAULT_PROFILE,progress:{...blank(),stars:{forest:3}}};
  return new World(begin(createRun(mode,role,seed,undefined,"ward","forest",FOREST_SAMPLE_RULESET),profile));
}
const ledger=(w:World)=>forestGrowth(w.s)?.cooldownCards;
function card(w:World,id:Aid){ expect(grantForestCard(w.s,id,"positive")).toBe(true); }
function muteBackground(w:World) {
  const wave = w.s.wave!;
  wave.processed = wave.spawned = wave.budget;
  wave.status="active"; wave.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=900;
}
function continueChoices(w:World) {
  for(let i=0;i<30&&w.s.phase==="upgrade";i++) {
    // All offered picks are legal; avoid introducing an untracked second
    // cooldown, forge or instant gold/heal mechanic into this specific check.
    const safe=w.s.choices.find((id)=>!IDS.includes(id as Aid)&&
      !["windfall","midas","lucky_merchant","delayed_gratification"].includes(id));
    expect(w.choose(safe??w.s.choices[0])).toBe(true);
  }
  expect(w.s.phase).toBe("playing");
}
function defeat(w:World,e:Enemy,type:"attack"|"skill"|"card"="attack") {
  w.damage(e,10e6,"fixture-actual-damage",false,w.s.player,
    {kind:type==="card"?"proc":"hit",damageType:type, attackId:w.s.nextId++});
  expect(e.hp).toBeLessThanOrEqual(0);
  expect(forestKillType(e)).toBe(type);
}
function boss(w:World,ordinal:number,type:"attack"|"skill"|"card"="attack") {
  // Move the fixture to a real scheduled wave; director, award and aftermath
  // still own enemy ID/ordinal, death source, reward and persisted consumption.
  w.s.wave=newWave(ordinal*5,w.s.time);
  director(w,step);
  const actual=w.s.enemies.find((e)=>e.bossOrdinal===ordinal && e.hp>0);
  expect(actual).toBeDefined();
  defeat(w,actual!,type);
  muteBackground(w);
  w.step(step,idle);
  continueChoices(w);
}
describe("the five documented cooldown cards are true earned forest candidates",()=>{
  it("naturally offers each from real reward collection, then persists one legal choice with a bounded holder state",()=>{
    for(const id of IDS){
      let found;
      for(let seed=1;seed<=400;seed++){
        const w=run(seed);
        placeDrop(w.s,w.s.player,"positive",1); w.step(step,idle);
        if(!w.s.choices.includes(id))continue;
        expect(w.s.phase).toBe("upgrade");
        expect(w.choose(id)).toBe(true);
        expect(w.choose(id)).toBe(false);
        const restored=new World(validateRun(w.s));
        expect(restored.s.player.upgrades[id]).toBe(1);
        expect(eligibleForest(restored.s,"positive").some(c=>c.id===id)).toBe(false);
        expect(eligibleForest(restored.s,"forge").some(c=>c.id===id)).toBe(false);
        expect(receiveForgeLayers(restored.s,id)).toBe(false);
        if(id==="extreme_focus")expect(ledger(restored)).toBeUndefined(); // no hidden state for pure interval math
        else expect(Object.keys(ledger(restored)!)).toHaveLength(2);
        found=seed;break;
      }
      expect(found, id).toBeDefined();
    }
  });
  it("guards legacy slot and marked old saves, rejects malformed or orphaned cooldown progress",()=>{
    const old=new World(begin(createRun("standard","ranger",313),DEFAULT_PROFILE));
    const oldSnapshot=structuredClone(old.s);
    expect(runSlotKeys()).toEqual({current:"run",backup:"backup"});
    expect(runSlotKeys(FOREST_SAMPLE_RULESET)).toEqual({current:"forest-sample-run",backup:"forest-sample-backup"});
    for(const id of IDS) expect(grantForestCard(old.s,id,"positive")).toBe(false);
    expect(eligibleForest(old.s,"positive")).toEqual([]);
    expect(old.s).toEqual(oldSnapshot);
    expect(validateRun(old.s).journey?.growth).toBeUndefined();
    const oldMarked=run();expect(ledger(oldMarked)).toBeUndefined();
    expect(ledger(new World(validateRun(oldMarked.s)))).toBeUndefined();
    card(oldMarked,"mana_return");
    for(const modify of [
      (s:any)=>delete s.journey.growth.cooldownCards,
      (s:any)=>s.journey.growth.cooldownCards.manaKills=10,
      (s:any)=>s.journey.growth.cooldownCards.manaKills=.2,
      (s:any)=>s.journey.growth.cooldownCards.schema=3,
      (s:any)=>s.journey.growth.cooldownCards.echoCasts=1,
      (s:any)=>delete s.player.upgrades.mana_return,
      (s:any)=>delete s.ruleset,
      (s:any)=>s.environment.mapId="eclipse",
    ]) {
      const altered=structuredClone(oldMarked.s); modify(altered);
      expect(()=>validateRun(altered)).toThrow();
    }
  });
});
it("normal saveRun/loadRun separate current+backup from the marked card run, without reapplying effects",async()=>{
  // Only the IndexedDB transport is in memory; both actual archive operations
  // and admission/slot validators are the production functions.
  const transport = new Map<string, unknown>();
  const db = {transaction(_store: string,_mode:string){
    const tx={oncomplete:undefined as (()=>void)|undefined, objectStore(_name:string) {
      return {
        get(key:string){
          const req={result:undefined as unknown, onsuccess:undefined as (()=>void)|undefined};
          queueMicrotask(()=>{req.result=structuredClone(transport.get(key));req.onsuccess?.();});
          return req;
        },
        put(value:unknown,key:string) {
          transport.set(key,structuredClone(value));
          queueMicrotask(()=>tx.oncomplete?.());
        },
      };
    }};
    return tx;
  }};
  vi.stubGlobal("indexedDB",{open() {
    const req={result:db, onsuccess:undefined as (()=>void)|undefined};
    queueMicrotask(()=>req.onsuccess?.());
    return req;
  }});
  try {
    const old=new World(begin(createRun("standard","ranger",1627),DEFAULT_PROFILE));
    await saveRun(old.s);
    old.s.journey!.gold=157;
    await saveRun(old.s);
    const w=run(329,"warrior");card(w,"final_overture");
    w.s.player.cooldowns[2]=10;
    for(let i=0;i<4;i++){w.s.player.cooldowns[0]=0;expect(w.cast(0,aim)).toBe(true);}
    await saveRun(w.s);
    w.s.player.cooldowns[0]=0;expect(w.cast(0,aim)).toBe(true);
    await saveRun(w.s);
    expect([...transport.keys()].sort()).toEqual(["backup","forest-sample-backup","forest-sample-run","run"]);
    expect((await loadRun())?.journey?.gold).toBe(157);
    expect((await loadRun(true))?.journey?.gold).toBe(150);
    const previous=await loadRun(true,FOREST_SAMPLE_RULESET), current=await loadRun(false,FOREST_SAMPLE_RULESET);
    expect(previous?.journey?.growth?.cooldownCards?.overtureCasts).toBe(4);
    expect(current?.journey?.growth?.cooldownCards?.overtureCasts).toBe(0);
    expect(previous?.player.cooldowns[2]).toBe(10);
    expect(current?.player.cooldowns[2]).toBe(8);
    expect((await loadRun(false,FOREST_SAMPLE_RULESET))?.player.cooldowns[2]).toBe(8);
    transport.set("run", structuredClone(current));
    await expect(loadRun()).rejects.toThrow();
    expect((await loadRun(true))?.journey?.gold).toBe(150);
  } finally { vi.unstubAllGlobals(); }
});
describe("casting and time come from the actual World, not visual or repeated input",()=>{
  it("余音未散 rolls 30% independently of the wave RNG and repeats the same outcome on the same save",()=>{
    const outcomes=[];
    for(let seed=1;seed<=160;seed++){
      const vote=run(seed),control=run(seed);
      card(vote,"echo_q");
      const before=validateRun(vote.s),a=new World(structuredClone(before)),b=new World(structuredClone(before));
      expect(a.cast(0,aim)).toBe(true);
      expect(b.cast(0,aim)).toBe(true);
      expect(control.cast(0,aim)).toBe(true);
      expect(a.s.rng).toBe(b.s.rng);
      expect(a.s.rng).toBe(control.s.rng);
      expect(a.s.player.cooldowns[0]).toBe(b.s.player.cooldowns[0]);
      expect(ledger(new World(validateRun(a.s)))?.echoCasts).toBe(1);
      expect(a.s.player.cooldowns[0]===0 || a.s.player.cooldowns[0]===control.s.player.cooldowns[0]).toBe(true);
      expect(a.s.player.cooldowns[1]).toBe(control.s.player.cooldowns[1]);
      expect(a.s.player.cooldowns[2]).toBe(control.s.player.cooldowns[2]);
      outcomes.push(a.s.player.cooldowns[0]===0);
    }
    const resets=outcomes.filter(Boolean).length;
    expect(resets).toBeGreaterThan(34);
    expect(resets).toBeLessThan(62);
  });
  it("failed or non-Q casts and real automatic attacks never increment either Q card",()=>{
    const w=run(); for(const k of ["echo_q","final_overture"] as const)card(w,k);
    expect(w.cast(0,{x:NaN,y:1800})).toBe(false);
    w.s.player.cooldowns[0]=6;expect(w.cast(0,aim)).toBe(false);
    expect(w.cast(1,aim)).toBe(true);
    const e=spawn(w,"guard",{x:2070,y:1800})!;
    w.s.player.weaponTimers.bow=0;w.grid.rebuild(w.s.enemies);w.auto(step);
    expect(w.s.bullets.length).toBeGreaterThan(0);
    expect(e.hp).toBeGreaterThan(0);
    expect(ledger(w)).toEqual({schema:1,echoCasts:0,overtureCasts:0});
    // Real aim-confirmed Q actions fill actual projectile-group capacity.
    for(let i=0;i<FOREST_ARROW_GROUP_CAP;i++) {
      w.s.player.cooldowns[0]=0;expect(w.cast(0,aim)).toBe(true);
    }
    w.s.player.cooldowns[0]=0;
    expect(w.cast(0,aim)).toBe(false);
    expect(w.s.player.cooldowns[0]).toBe(0);
    expect(ledger(w)?.echoCasts).toBe(FOREST_ARROW_GROUP_CAP);
    expect(ledger(w)?.overtureCasts).toBe(FOREST_ARROW_GROUP_CAP%5);
    expect(forestGrowth(w.s)?.qCasts).toBe(FOREST_ARROW_GROUP_CAP);
  });
  it("终焉序曲 restarts at acquisition, persists 4/5 progress, and only reduces current R once",()=>{
    const w=run(44,"warrior");
    for(let i=0;i<4;i++) { w.s.player.cooldowns[0]=0;expect(w.cast(0,aim)).toBe(true); }
    expect(forestGrowth(w.s)?.qCasts).toBe(4);
    card(w,"final_overture");expect(ledger(w)?.overtureCasts).toBe(0);
    w.s.player.cooldowns[2]=10;
    for(let i=0;i<4;i++){w.s.player.cooldowns[0]=0;expect(w.cast(0,aim)).toBe(true);}
    expect(w.s.player.cooldowns[2]).toBe(10);
    const resumed=new World(validateRun(w.s));
    expect(ledger(resumed)?.overtureCasts).toBe(4);
    expect(resumed.cast(0,aim)).toBe(false);
    resumed.s.player.cooldowns[0]=0;
    expect(resumed.cast(0,aim)).toBe(true);
    expect(resumed.s.player.cooldowns[2]).toBe(8);
    expect(ledger(new World(validateRun(resumed.s)))?.overtureCasts).toBe(0);
    resumed.s.player.cooldowns[2]=0;
    for(let i=0;i<5;i++){resumed.s.player.cooldowns[0]=0;expect(resumed.cast(0,aim)).toBe(true);}
    expect(resumed.s.player.cooldowns[2]).toBe(0);
    expect(resumed.cast(2,aim)).toBe(true);
    expect(resumed.s.player.cooldowns[2]).toBe(forestSkill(resumed.s,2)!.cooldown);
  });
  it("极限专注 uses only simultaneous E/R cooldown duration, including a zero crossing and paused game",()=>{
    const c=run(), stock=run();
    card(c,"extreme_focus"); muteBackground(c);muteBackground(stock);
    const localStep=.05;
    for(const w of [c,stock])w.s.player.cooldowns=[5,.02,1.0];
    c.step(localStep,idle);stock.step(localStep,idle);
    expect(c.s.player.cooldowns[0]).toBeCloseTo(4.93,10);
    expect(stock.s.player.cooldowns[0]).toBeCloseTo(4.95,10);
    expect(c.s.player.cooldowns.slice(1)).toEqual(stock.s.player.cooldowns.slice(1));
    const restored=new World(validateRun(c.s));restored.step(localStep,idle);
    expect(restored.s.player.cooldowns[0]).toBeCloseTo(4.88,10);
    restored.s.phase="upgrade";restored.step(localStep,idle);
    expect(restored.s.player.cooldowns[0]).toBeCloseTo(4.88,10);
    restored.s.phase="playing";restored.s.player.cooldowns=[.021,.017,.030];
    restored.step(step,idle);
    expect(restored.s.player.cooldowns[0]).toBe(0);
    expect(restored.s.player.cooldowns[1]).toBeCloseTo(.017-step,10);
    expect(restored.s.player.cooldowns[2]).toBeCloseTo(.030-step,10);
  });
});
describe("reward and boss admissions do not duplicate resources or feed card-chain kills",()=>{
  it("魔力回流 counts only real eligible kill source; 9/10 reload, 10th kills once, no cooldown banking",()=>{
    const w=run(), p=w.s.player;
    card(w,"mana_return"); muteBackground(w);
    p.cooldowns=[34,12,20];
    for(let i=0;i<9;i++){
      const e=spawn(w,"crawler",{x:2050+6*i,y:1790})!;
      defeat(w,e,i%2?"attack":"skill");
    }
    expect(ledger(w)?.manaKills).toBe(9);
    const a=spawn(w,"crawler",{x:2200,y:1880})!;
    const child=childSpawn(w,a,"crawler",{x:2190,y:1850})!;
    defeat(w,a,"card");defeat(w,child);
    const defended=spawn(w,"crawler",{x:2280,y:1850})!;
    behavior(defended).shield=25;
    w.damage(defended,1,"same-source",false,p,{damageType:"attack"});
    expect(defended.hp).toBe(defended.maxHp);
    expect(ledger(w)?.manaKills).toBe(9);
    const beforeGold=w.s.journey!.gold;
    w.step(step,idle);continueChoices(w);
    expect(w.s.journey!.gold-beforeGold).toBe(10*4); // primary nine + card kill; rewardless child grants no gold
    expect(w.s.stats.kills).toBe(11);
    const resume=new World(validateRun(w.s)), r=resume.s.player;
    expect(ledger(resume)?.manaKills).toBe(9);
    r.cooldowns=[1,.29,10];
    const hp=resume.s.enemies.find(e=>e.id===defended.id)!;
    defeat(resume,hp,"skill");
    expect(r.cooldowns).toEqual([.5,0,10]);
    resume.damage(hp,1e6,"same-source",false,r,{damageType:"skill"});
    expect(ledger(resume)?.manaKills).toBe(0);
    expect(r.cooldowns).toEqual([.5,0,10]);
    resume.step(step,idle);continueChoices(resume);
    const loaded=new World(validateRun(resume.s));
    expect(ledger(loaded)?.manaKills).toBe(0);
    expect(loaded.s.player.cooldowns).toEqual(resume.s.player.cooldowns);
    r.cooldowns=[0,0,10];
    for(let i=0;i<10;i++)defeat(resume,spawn(resume,"crawler",{x:2300,y:1900})!,"skill");
    expect(r.cooldowns).toEqual([0,0,10]);
    expect(ledger(resume)?.manaKills).toBe(0);
  });
  it("one real Q projectile hit counts only the actual fallen actor, not movement or projectile generation",()=>{
    const w=run(944,"ranger");card(w,"mana_return");muteBackground(w);
    const p=w.s.player, victim=spawn(w,"crawler",{x:p.x+110,y:p.y})!;
    victim.hp=Math.min(victim.maxHp,5); // one real impact in the starting clearing
    expect(p.xp).toBeLessThan(xpNeeded(p.level));
    w.step(step,{...idle,skills:[true,false,false],skillAims:[victim]});
    expect(ledger(w)?.manaKills).toBe(0);
    for(let i=0;i<20 && w.s.enemies.includes(victim);i++)w.step(step,idle);
    expect(w.s.enemies.includes(victim)).toBe(false);
    expect(forestKillType(victim)).toBe("skill");
    expect(ledger(w)?.manaKills).toBe(1);
    expect(w.s.stats.kills).toBe(1);
    expect(w.s.journey!.gold).toBe(154);
    expect(validateRun(w.s).stats.kills).toBe(1);
  });
  it("终极猎手 starts when obtained, obeys rewarded-boss identity and cap, affects only a future R",()=>{
    const w=run(731,"ranger","endless");
    boss(w,1);
    card(w,"ultimate_hunter");
    expect(ledger(w)?.hunterBosses).toBe(0);
    w.s.player.cooldowns[2]=28;
    boss(w,2,"attack");
    expect(w.s.player.cooldowns[2]).toBeCloseTo(28-step,10);
    expect(ledger(w)?.hunterBosses).toBe(1);
    const paid=w.s.journey!.gold;
    boss(w,3,"card");
    expect(ledger(w)?.hunterBosses).toBe(1);
    expect(w.s.journey!.gold).toBe(paid+125); // card-sourced boss still pays real ordinary bounty
    const restored=new World(validateRun(w.s));
    restored.step(step,idle);
    expect(ledger(restored)?.hunterBosses).toBe(1);
    for(let i=4;i<=8;i++)boss(restored,i,i%2?"attack":"skill");
    expect(ledger(restored)?.hunterBosses).toBe(5);
    expect(restored.s.stats.bosses).toBe(8);
    expect(restored.s.revival!.rewardedBoss).toBe(8);
    expect(receiveForgeLayers(restored.s,"haste",2)).toBe(true);
    restored.s.player.cooldowns[2]=0;
    expect(restored.cast(2,aim)).toBe(true);
    expect(restored.s.player.cooldowns[2]).toBeCloseTo(70*.60/(1+.24),10);
    expect(new World(validateRun(restored.s)).s.player.cooldowns[2]).toBe(restored.s.player.cooldowns[2]);
  });
});
