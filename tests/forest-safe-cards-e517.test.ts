import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {behavior} from "../src/core/enemyBehavior";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {grantForestCard,receiveForgeLayers,addForestNegative} from "../src/core/forestRewards";
import {growthStats,syncForestGrowth} from "../src/core/forestGrowth";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";

const make=(role:"ranger"|"warrior"="ranger")=>new World(begin(createRun("standard",role,1827,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
const aim={x:2080,y:1800};
describe("five recovered safe cards use existing real battle transactions",()=>{
 it("life harvest restores only on eligible kills; no damage-decorator recursive award",()=>{
  const w=make(),s=w.s,p=s.player;p.hp=250;
  expect(grantForestCard(s,"life_harvest","positive")).toBe(true);
  const alive=(x:number)=>spawn(w,"crawler",{x,y:1800})!;
  const normal=alive(1930);
  w.damage(normal,10000,"bow",false,p,{kind:"hit",damageType:"attack",attackId:s.nextId++});
  expect(normal.hp).toBeLessThanOrEqual(0);expect(p.hp).toBeCloseTo(250.3,10);
  const rewardless=alive(1950);behavior(rewardless).rewardless=true;
  w.damage(rewardless,10000,"bow",false,p,{kind:"hit",damageType:"attack",attackId:s.nextId++});
  const proc=alive(1970);
  w.damage(proc,10000,"extra",false,p,{kind:"proc",damageType:"card",attackId:s.nextId++});
  expect(rewardless.hp).toBeLessThanOrEqual(0);expect(proc.hp).toBeLessThanOrEqual(0);
  expect(p.hp).toBeCloseTo(250.3,10);
  w.step(1/60,{x:0,y:0,aim}); // ordinary tick settles dead actors before save.
  const restored=validateRun(s);expect(restored.player.upgrades.life_harvest).toBe(1);
 });
 it("immortal caps a single real incoming attack after numeric mitigation and before armor/shield absorption",()=>{
  const w=make("warrior"),s=w.s,p=s.player;p.hp=500;p.shield=50;p.invincible=0;
  expect(grantForestCard(s,"immortal","positive")).toBe(true);
  w.hurt(1000);
  expect(p.shield).toBe(0);expect(p.hp).toBe(414);expect(s.stats.taken).toBe(86);
  w.hurt(1000);expect(p.hp).toBe(414); // original brief i-frames still apply
  expect(validateRun(s).player.upgrades.immortal).toBe(1);
 });
 it.each(["ranger","warrior"] as const)("after-E grants exactly 5% of actual max and does not treat a failed cast as a release (%s)",role=>{
  const w=make(role),s=w.s,p=s.player;p.hp=250;
  expect(grantForestCard(s,"after_e","positive")).toBe(true);
  expect(w.cast(1,aim)).toBe(true);expect(p.hp).toBe(250+p.maxHp*.05);
  expect(w.cast(1,aim)).toBe(false);expect(p.hp).toBe(250+p.maxHp*.05);
 });
 it("steady uses valid runtime dash timing and remains continuous through load",()=>{
  const w=make(),s=w.s;
  expect(grantForestCard(s,"steady_fight","positive")).toBe(true);
  const before=growthStats(s)!.allDamage;
  s.time=3.157;
  expect(growthStats(s)!.allDamage).toBeCloseTo(before*1.15);
  w.step(1/60,{x:0,y:0,aim,dash:true,dashAim:{x:1,y:0}});
  expect(s.player.dashCd).toBeGreaterThan(0);
  expect(growthStats(s)!.allDamage).toBeCloseTo(before);
  const recovered=validateRun(s);
  expect(growthStats(recovered)!.allDamage).toBeCloseTo(before);
  recovered.time=s.time+3.001;
  expect(growthStats(recovered)!.allDamage).toBeCloseTo(before*1.15);
 });
 it("strong body heals half of actual max HP gain once, independently from the existing +35 Vitality",()=>{
  const w=make(),s=w.s,p=s.player;p.hp=200;
  expect(grantForestCard(s,"strong_body","positive")).toBe(true);
  expect(p.hp).toBe(200);expect(receiveForgeLayers(s,"vitality",1)).toBe(true);
  expect(p.maxHp).toBe(620);expect(p.hp).toBe(255);expect(s.stats.healed).toBe(55);
  syncForestGrowth(s);expect(p.hp).toBe(255);
  const copy=validateRun(structuredClone(s));
  expect(copy.player.hp).toBe(255);expect(copy.stats.healed).toBe(55);
  expect(addForestNegative(s,"wither")).toBe(true);
  const before=p.hp, oldMax=p.maxHp,healed=s.stats.healed;
  expect(grantForestCard(s,"cleanse_light","positive")).toBe(true);
  expect(s.player.upgrades.wither).toBeUndefined();
  expect(p.hp).toBeCloseTo(before+(p.maxHp-oldMax)*.5,10);
  expect(s.stats.healed).toBeCloseTo(healed+(p.maxHp-oldMax)*.5,10);
 });
 it("ordinary legacy profile cannot get these sample-only effects",()=>{
  const w=new World(begin(createRun("standard","ranger",188),DEFAULT_PROFILE));
  expect(grantForestCard(w.s,"strong_body","positive")).toBe(false);
  expect(grantForestCard(w.s,"after_e","positive")).toBe(false);
  expect(w.s.player.maxHp).toBe(110);
  expect(validateRun(w.s).ruleset).toBeUndefined();
 });
});
