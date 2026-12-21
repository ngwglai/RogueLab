import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {spawn} from "../src/core/director";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {blank} from "../src/core/campaign";
import {newWave} from "../src/core/waves";
import {forestCombat} from "../src/core/forestCombatState";
import {forestTabooStage,forestRRecastLocked} from "../src/core/forestCooldownCards";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import type {Run} from "../src/core/types";

const dt=1/60, aim={x:2360,y:1800}, idle={x:0,y:0,aim}, orderR={...idle,skills:[false,false,true]};
function demo(seed=135,role:"ranger"|"warrior"="ranger", rescue=false,ordinary=false) {
  const profile=rescue?{...DEFAULT_PROFILE,progress:{...blank(),ranks:{rescue:1}}}:DEFAULT_PROFILE;
  const w=new World(begin(createRun("standard",role,seed,undefined,"ward","forest",ordinary?undefined:FOREST_SAMPLE_RULESET),profile));
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;
  wave.status="active";wave.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
function until(w:World,stage:"first"|"ready"|"second"|undefined, limit=260) {
  for(let i=0;i<limit;i++){
    if(forestTabooStage(w.s)===stage)return;
    w.step(dt,idle);
  }
  throw new Error("Real cast did not reach "+stage);
}
function unlock(w:World,id="taboo_chant"){expect(grantForestCard(w.s,id,"positive")).toBe(true);}
describe("禁忌咏唱: two real R finishes, not repeated input or first damage frame",()=>{
  it("weighted world pickup enters the positive pool and real choose does not issue a phantom round",()=>{
    let passed=false;
    for(let seed=1;seed<=400;seed++){
      const w=demo(seed);
      expect(eligibleForest(w.s,"forge").some(c=>c.id==="taboo_chant")).toBe(false);
      placeDrop(w.s,w.s.player,"positive",1);
      w.step(dt,idle);
      if(!w.s.choices.includes("taboo_chant"))continue;
      expect(w.choose("taboo_chant")).toBe(true);
      expect(w.choose("taboo_chant")).toBe(false);
      expect(validateRun(w.s).player.upgrades.taboo_chant).toBe(1);
      expect(forestTabooStage(w.s)).toBeUndefined();
      passed=true;break;
    }
    expect(passed).toBe(true);
  });
  for(const role of ["ranger","warrior"] as const)it(role+" uses own attacks and keeps full 150% cooldown until second legitimate finish",()=>{
    let w=demo(195,role);
    unlock(w);
    const p=w.s.player,enemy=spawn(w,"crawler",{x:p.x+92,y:p.y})!;
    enemy.hp=enemy.maxHp=10000;enemy.speed=0;
    const credit=role==="ranger"?"lief:r":"eirin:r";
    w.step(dt,orderR);
    expect(w.poseEvents.cast).toBe(1);
    expect(forestTabooStage(w.s)).toBe("first");
    expect(forestRRecastLocked(w.s)).toBe(true);
    const oldStart=w.s.time;
    expect(w.cast(2,aim)).toBe(false);
    for(let i=0;i<20;i++)w.step(dt,orderR);
    expect(w.poseEvents.cast).toBe(1);
    expect(w.s.stats.bySource[credit]).toBeGreaterThan(0); // actual real attack but not full R finish
    expect(w.s.player.cooldowns[2]).toBe(0);
    expect(forestTabooStage(w.s)).toBe("first");
    const stored=validateRun(w.s);
    for(const edit of [
      (s:Run)=>delete s.journey!.growth!.tabooChant,
      (s:Run)=>s.journey!.growth!.tabooChant={stage:"ready"},
      (s:Run)=>s.journey!.growth!.tabooChant={stage:"first",started:oldStart+.9},
      (s:Run)=>s.player.cooldowns[2]=1,
      (s:Run)=>delete s.player.upgrades.taboo_chant,
    ]) {
      const forged=structuredClone(stored);edit(forged);expect(()=>validateRun(forged)).toThrow();
    }
    w=new World(stored);
    until(w,"ready");
    expect(forestRRecastLocked(w.s)).toBe(false);
    expect(w.s.time-oldStart).toBeGreaterThanOrEqual(role==="ranger"?1.2-1e-7:4-1e-7);
    expect(w.s.player.cooldowns[2]).toBe(0);
    for(let i=0;i<30;i++)w.step(dt,idle);
    w=new World(validateRun(w.s));
    expect(forestTabooStage(w.s)).toBe("ready");
    const dealt=w.s.stats.bySource[credit];
    w.step(dt,orderR);
    expect(w.poseEvents.cast).toBe(1);
    expect(forestTabooStage(w.s)).toBe("second");
    expect(w.cast(2,aim)).toBe(false);
    expect(w.s.player.cooldowns[2]).toBe(0);
    const proof=w.s.journey!.growth!.tabooChant;
    expect(proof).toMatchObject({stage:"second",normal:role==="ranger"?70:55});
    w=new World(validateRun(w.s));
    until(w,undefined);
    expect(w.s.stats.bySource[credit]).toBeGreaterThan(dealt);
    const cooldown=(role==="ranger"?70:55)*1.5;
    expect(w.s.player.cooldowns[2]).toBeCloseTo(cooldown,8);
    expect(w.cast(2,aim)).toBe(false);
    w.step(dt,idle);
    expect(w.s.player.cooldowns[2]).toBeCloseTo(cooldown-dt,8);
    expect(validateRun(w.s).journey?.growth?.tabooChant).toBeUndefined();
  });
  it("the normal base includes true earned hunter scale and haste once, and cannot accrue R reduction while casting",()=>{
    const w=demo(551,"warrior");unlock(w);unlock(w,"ultimate_hunter");unlock(w,"final_overture");unlock(w,"extreme_focus");
    expect(receiveForgeLayers(w.s,"haste")).toBe(true);
    w.s.wave=newWave(5,w.s.time);
    w.step(dt,idle); // actual wave authority assigns and spawns, not a minted Boss receipt
    const boss=w.s.enemies.find(e=>e.hp>0&&e.bossOrdinal===1)!;
    expect(boss).toBeDefined();
    w.damage(boss,1e7,"blade",false,w.s.player,{damageType:"attack",attackId:w.forestAttack("attack").id});
    w.step(dt,idle);
    expect(w.s.stats.bosses).toBe(1);
    for(let i=0;i<12&&(w.s.phase as string)==="upgrade";i++){
      const choice=w.s.choices.find(c=>!["cleanse_light","silver_chest","gold_chest","forbidden_book","star_baptism"].includes(c));
      expect(choice).toBeDefined();
      expect(w.choose(choice!)).toBe(true);
    }
    expect(w.s.phase).toBe("playing");
    expect(w.s.journey?.growth?.cooldownCards?.hunterBosses).toBe(1);
    expect(w.cast(2,aim)).toBe(true);until(w,"ready");
    expect(w.cast(2,aim)).toBe(true);
    const basis=55*.92/1.12;
    expect(w.s.journey?.growth?.tabooChant).toMatchObject({stage:"second",normal:basis});
    expect(w.cast(1,aim)).toBe(true);
    for(let i=0;i<5;i++){
      w.s.player.cooldowns[0]=0; // repeat actual Q while isolating this card interaction
      expect(w.cast(0,aim)).toBe(true);
    }
    expect(w.s.player.cooldowns[2]).toBe(0);
    expect(w.s.journey!.growth!.cooldownCards!.overtureCasts).toBe(0);
    const before=w.s.player.cooldowns[0];
    w.step(dt,idle);
    expect(w.s.player.cooldowns[0]).toBeCloseTo(before-dt,8); // both Q and E use original clock; active R is not cooling
    until(w,undefined);
    expect(w.s.player.cooldowns[2]).toBeCloseTo(basis*1.5,8);
  });
  it("acquiring while a normal R is active does not retroactively grant a recast",()=>{
    const w=demo(15);
    expect(w.cast(2,aim)).toBe(true);
    unlock(w);
    expect(forestTabooStage(w.s)).toBeUndefined();
    const loaded=new World(validateRun(w.s));
    for(let i=0;i<90;i++)loaded.step(dt,idle);
    expect(forestCombat(loaded.s)?.volleyUntil).toBe(0);
    expect(forestTabooStage(loaded.s)).toBeUndefined();
    expect(loaded.s.player.cooldowns[2]).toBeCloseTo(68.5,8);
    expect(loaded.cast(2,aim)).toBe(false);
  });
  it("paid soul revival clears the interrupted cycle and legacy does not accept the new card or altered slot",()=>{
    const w=demo(62,"warrior",true);
    unlock(w);unlock(w,"soul_return");
    for(let i=0;i<65;i++)w.step(dt,idle);
    expect(w.cast(2,aim)).toBe(true);until(w,"ready");
    expect(w.cast(2,aim)).toBe(true);
    w.hurt(1e7);
    expect(w.s.phase).toBe("dying");
    const load=new World(validateRun(w.s));
    for(let i=0;i<28&&load.s.phase==="dying";i++)load.advancePresentation(.2);
    expect(load.revive()).toBe(true);
    for(let i=0;i<28&&(load.s.phase as string)==="reviving";i++)load.advancePresentation(.2);
    expect(load.s.phase).toBe("playing");
    expect(load.s.revival?.used).toBe(1);
    expect(forestTabooStage(load.s)).toBeUndefined();
    expect(forestCombat(load.s)?.stormUntil).toBe(0);
    expect(load.s.player.cooldowns).toEqual([0,0,0]);
    expect(load.cast(2,aim)).toBe(true);
    expect(forestTabooStage(load.s)).toBe("first");
    expect(validateRun(load.s).revival?.deaths).toBe(1);
    const old=demo(63,"ranger",false,true);
    expect(grantForestCard(old.s,"taboo_chant","positive")).toBe(false);
    expect(old.cast(2,aim)).toBe(true);
    expect(old.s.player.cooldowns[2]).toBeGreaterThan(0);
    expect(forestTabooStage(validateRun(old.s))).toBeUndefined();
    expect(()=>validateRun({...load.s,ruleset:undefined})).toThrow();
  });
});
