import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {placeDrop} from "../src/core/drops";
import {eligibleForest} from "../src/core/forestCards";
import {grantForestCard} from "../src/core/forestRewards";
import {forestGrowth} from "../src/core/forestGrowthState";
import {forestDashReady,forestDashStock,forestDodgeAttackRate} from "../src/core/forestMobilityCards";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import {FOREST_SAMPLE_RULESET,runSlotKeys} from "../src/core/rulesets";
import type {Run} from "../src/core/types";

const frames=1/60, aim={x:2500,y:1800}, idle={x:0,y:0,aim}, dash={...idle,dash:true,dashAim:{x:1,y:0}};
function fresh(seed:number,role:"ranger"|"warrior"="ranger",mark=true) {
  const w=new World(begin(createRun("standard",role,seed,undefined,"ward","forest",mark?FOREST_SAMPLE_RULESET:undefined),DEFAULT_PROFILE));
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;
  wave.status="active";wave.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
function acquire(id:string) {
  for(let seed=1;seed<=500;seed++){
    const w=fresh(seed);
    expect(eligibleForest(w.s,"forge").some(c=>c.id===id)).toBe(false);
    placeDrop(w.s,w.s.player,"positive",1);
    w.step(frames,idle);
    if(w.s.choices.includes(id)){
      expect(w.choose(id)).toBe(true);
      expect(w.choose(id)).toBe(false);
      return {w,seed};
    }
  }
  throw new Error("No real drop/draw/choose for "+id);
}
const mobility=(w:World)=>forestGrowth(w.s)?.mobilityCards;
function receiver(w:World,dx:number,dy=0) {
  const p=w.s.player,e=spawn(w,"crawler",{x:p.x+dx,y:p.y+dy})!;
  e.hp=e.maxHp=850;
  e.speed=0;
  return e;
}
function ticks(w:World,n:number) {for(let i=0;i<n;i++)w.step(frames,idle);}
describe("C20a: real dash segments, typed contact and the independent landing timer",()=>{
  it("acquires each only through the normal weighted draw and selectable positive card flow",()=>{
    for(const id of ["star_dash","dodge_response"]){
      const {w,seed}=acquire(id);
      expect(seed).toBeGreaterThan(0);
      const s=validateRun(w.s);
      expect(s.player.upgrades[id]).toBe(1);
      expect(runSlotKeys(s.ruleset)).not.toEqual(runSlotKeys());
      expect(s.journey?.growth?.mobilityCards).toBeUndefined(); // no action manufactured on grant
      expect(eligibleForest(s,"positive").some(c=>c.id===id)).toBe(false);
    }
  });
  it("hits an enemy once across actual animated steps, survives mid-dash load, and leaves all other damage types unmixed",()=>{
    const {w}=acquire("star_dash"), expected=2*w.forestNumbers().power;
    const a=receiver(w,23,0), b=receiver(w,137,-6), away=receiver(w,100,123);
    const x=w.s.player.x;
    w.step(frames,dash);
    expect(w.s.player.x-x).toBeGreaterThan(10);
    expect(a.hp).toBeCloseTo(850-expected,6);
    expect(mobility(w)?.starHits).toEqual([a.id]);
    const accepted=validateRun(w.s);
    const before=structuredClone(accepted);
    for(const invalid of [
      (s:Run)=>delete s.journey!.growth!.mobilityCards,
      (s:Run)=>s.journey!.growth!.mobilityCards!.starHits!.push(a.id),
      (s:Run)=>s.journey!.growth!.mobilityCards!.starHits!.push(s.nextId),
      (s:Run)=>delete s.player.upgrades.star_dash,
    ]) {
      const forged=structuredClone(before);invalid(forged);expect(()=>validateRun(forged)).toThrow();
    }
    const loaded=new World(accepted);
    ticks(w,15);ticks(loaded,15);
    expect(w.s.stats.bySource).toEqual(loaded.s.stats.bySource);
    expect(loaded.s.stats.bySource.star_dash).toBeCloseTo(2*expected,6);
    expect(Object.keys(loaded.s.stats.bySource)).toEqual(["star_dash"]);
    expect(loaded.s.enemies.find(e=>e.id===a.id)?.hp).toBeCloseTo(850-expected,6);
    expect(loaded.s.enemies.find(e=>e.id===b.id)?.hp).toBeCloseTo(850-expected,6);
    expect(loaded.s.enemies.find(e=>e.id===away.id)?.hp).toBe(850);
    expect(validateRun(loaded.s).journey?.growth?.mobilityCards).toBeUndefined();
  });
  it("physical rock and world edge deny phantom path hits; mere normal walking has no effect",()=>{
    const w=fresh(10), p=w.s.player;
    expect(grantForestCard(w.s,"star_dash","positive")).toBe(true);
    const behind=receiver(w,125,0), y=p.y, x=p.x;
    w.s.rocks.push({x:x+65,y,r:34});
    w.step(frames,dash);ticks(w,20);
    expect(p.x).toBeLessThanOrEqual(x+15.001);
    expect(behind.hp).toBe(850);
    expect(w.s.stats.bySource.star_dash).toBeUndefined();
    w.step(frames,{...idle,x:1});
    expect(w.s.stats.bySource.star_dash).toBeUndefined();
    const edge=fresh(99);
    expect(grantForestCard(edge.s,"star_dash","positive")).toBe(true);
    edge.s.player.x=3584;
    const edgeTarget=receiver(edge,7,0);
    edge.step(frames,dash);ticks(edge,20);
    expect(edge.s.player.x).toBe(3584);
    expect(edgeTarget.hp).toBe(850);
  });
  it("typed dash kill gets only ordinary rewards and never arms attack/kill cards",()=>{
    const w=fresh(55),s=w.s;
    expect(grantForestCard(s,"star_dash","positive")).toBe(true);
    expect(grantForestCard(s,"mana_return","positive")).toBe(true);
    const e=receiver(w,24);e.hp=4;
    const gold=s.journey!.gold;
    w.step(frames,dash);
    expect(s.stats.kills).toBe(1);
    expect(s.journey!.gold).toBeGreaterThan(gold);
    expect(s.journey!.growth!.cooldownCards!.manaKills).toBe(0);
    expect(s.journey!.growth!.forcedCrit).toBe(false);
    ticks(w,12);
    expect(s.stats.kills).toBe(1);
    expect(s.stats.bySource.star_dash).toBe(4);
  });
  it("landing boosts real ordinary attack cadence for 2 game seconds, not on press/cooldown; paused load does not extend",()=>{
    const {w}=acquire("dodge_response"),s=w.s,p=s.player;
    const shootingTarget=receiver(w,435);
    w.step(frames,dash);
    expect(forestDodgeAttackRate(s,1,3)).toBe(1);
    expect(mobility(w)?.responseUntil).toBeUndefined();
    ticks(w,15);
    const expiry=mobility(w)!.responseUntil!;
    expect(expiry-s.journey!.growth!.lastDash).toBeCloseTo(2.18,8);
    expect(forestDodgeAttackRate(s,1,3)).toBeCloseTo(1.2,8);
    expect(forestDodgeAttackRate(s,2.8,3)).toBe(3);
    p.weaponTimers.bow=0;
    const loaded=new World(validateRun(s));
    expect(mobility(loaded)?.responseUntil).toBe(expiry);
    expect(loaded.s.enemies.some(e=>e.id===shootingTarget.id)).toBe(true);
    loaded.step(frames,dash); // cooling, not another confirmed dash/end
    expect(loaded.s.player.weaponTimers.bow).toBeCloseTo(1/(1.05*1.2)-frames,7);
    expect(mobility(loaded)?.responseUntil).toBe(expiry);
    ticks(loaded,125);
    expect(mobility(loaded)).toBeUndefined();
    expect(forestDodgeAttackRate(loaded.s,1,3)).toBe(1);
    for(const change of [
      (copy:Run)=>copy.journey!.growth!.mobilityCards!.responseUntil=Infinity,
      (copy:Run)=>copy.journey!.growth!.mobilityCards!.responseUntil=copy.time+2.2,
      (copy:Run)=>delete copy.player.upgrades.dodge_response,
    ]) {
      const forged=structuredClone(s);change(forged);expect(()=>validateRun(forged)).toThrow();
    }
  });
  it("ordinary old slots and movement/attack behavior do not pick up the marked hooks",()=>{
    const old=fresh(78,"ranger",false);
    expect(grantForestCard(old.s,"star_dash","positive")).toBe(false);
    expect(grantForestCard(old.s,"dodge_response","positive")).toBe(false);
    const x=old.s.player.x;
    old.step(frames,dash);
    expect(old.s.player.x).toBeGreaterThan(x);
    expect(old.s.stats.bySource.star_dash).toBeUndefined();
    const restored=validateRun(old.s);
    expect(restored.ruleset).toBeUndefined();
    expect(restored.journey?.growth).toBeUndefined();
    expect(runSlotKeys()).toEqual({current:"run",backup:"backup"});
  });
});
function hostileContact(w:World,damage=30) {
  const p=w.s.player;
  expect(w.shoot({x:p.x+6,y:p.y},{x:-1,y:0},damage,"orb","crawler",true)).toBe(true);
}
describe("C20b: stored charges and real hostile contacts in the current dash's own window",()=>{
  it("both cards enter through the weighted positive drop and their legitimate initial archives",()=>{
    for(const id of ["shadowstep","perfect_dodge"]){
      const {w}=acquire(id),s=validateRun(w.s);
      expect(s.player.upgrades[id]).toBe(1);
      expect(eligibleForest(s,"positive").some(c=>c.id===id)).toBe(false);
      expect(mobility(w)?.dodgeWindow).toBeUndefined();
      expect(forestDashStock(s)?.available).toBe(id==="shadowstep"?2:undefined);
    }
  });
  it("two legal starts, no reset of existing recharge, no third launch, exact restoration and recharging",()=>{
    const {w}=acquire("shadowstep"),s=w.s;
    const a=w.poseEvents.dash;
    w.step(frames,dash);
    expect(forestDashStock(s)).toEqual({available:1,capacity:2,recharge:2.7});
    expect(forestDashReady(s)).toBe(false);
    w.step(frames,dash);
    expect(w.poseEvents.dash-a).toBe(1); // active dash must finish
    ticks(w,13);
    expect(forestDashReady(s)).toBe(true);
    const first=forestDashStock(s)!.recharge;
    w.step(frames,dash);
    expect(mobility(w)?.dashDebts?.[0]).toBeCloseTo(first-frames);
    expect(forestDashStock(s)?.available).toBe(0);
    expect(s.player.dashCd).toBeCloseTo(first-frames);
    const replay=new World(validateRun(s));
    ticks(w,16);ticks(replay,16);
    const used=w.poseEvents.dash;
    w.step(frames,dash);replay.step(frames,dash);
    expect(w.poseEvents.dash).toBe(used);
    expect(replay.s.player.x).toBeCloseTo(s.player.x);
    expect(forestDashStock(replay.s)).toEqual(forestDashStock(s));
    ticks(replay,150);
    expect(forestDashStock(replay.s)!.available).toBe(1);
    expect(replay.s.player.dashCd).toBe(0);
    ticks(replay,165);
    expect(forestDashStock(replay.s)).toEqual({available:2,capacity:2,recharge:0});
    for(const corrupt of [
      (copy:Run)=>delete copy.journey!.growth!.mobilityCards!.dashDebts,
      (copy:Run)=>copy.journey!.growth!.mobilityCards!.dashDebts=[0],
      (copy:Run)=>copy.journey!.growth!.mobilityCards!.dashDebts=[1,1,1],
      (copy:Run)=>copy.player.dashCd=0,
      (copy:Run)=>delete copy.player.upgrades.shadowstep,
    ]) {
      const forged=structuredClone(s);corrupt(forged);expect(()=>validateRun(forged)).toThrow();
    }
  });
  it("gaining the new slot mid-cooldown neither drains nor resets the original countdown",()=>{
    const w=fresh(877);
    w.step(frames,dash);ticks(w,20);
    const original=w.s.player.dashCd;
    expect(original).toBeGreaterThan(2);
    expect(grantForestCard(w.s,"shadowstep","positive")).toBe(true);
    expect(forestDashStock(w.s)).toEqual({available:1,capacity:2,recharge:original});
    expect(validateRun(w.s).player.dashCd).toBe(0);
  });
  it("only colliding positive projectiles replenish exactly one missing slot, never two hits or future stale windows",()=>{
    const {w}=acquire("perfect_dodge");
    expect(grantForestCard(w.s,"shadowstep","positive")).toBe(true);
    ticks(w,75); // let spawn grace expire normally
    expect(w.s.player.invincible).toBe(0);
    w.step(frames,dash);ticks(w,18);
    expect(forestDashStock(w.s)?.available).toBe(1);
    w.step(frames,dash);
    const oldDebt=mobility(w)!.dashDebts![0],auth=mobility(w)!.dodgeWindow!;
    expect(forestDashStock(w.s)?.available).toBe(0);
    expect(auth.used).toBe(false);
    expect(validateRun(w.s).journey!.growth!.mobilityCards!.dodgeWindow!.used).toBe(false);
    const replay=new World(validateRun(w.s)), p=replay.s.player, hp=p.hp, taken=replay.s.stats.taken;
    hostileContact(replay,0);
    replay.step(frames,idle);
    expect(forestDashStock(replay.s)?.available).toBe(0);
    expect(mobility(replay)?.dodgeWindow?.used).toBe(false);
    hostileContact(replay);hostileContact(replay,50);
    replay.step(frames,idle);
    expect(replay.s.bullets.filter(b=>b.enemy)).toHaveLength(0);
    expect(forestDashStock(replay.s)?.available).toBe(1);
    expect(mobility(replay)?.dashDebts?.[0]).toBeCloseTo(oldDebt-frames*2,8);
    expect(mobility(replay)?.dodgeWindow?.used).toBe(true);
    expect(replay.effects.filter(e=>e.text==="完美闪避")).toHaveLength(1);
    expect(p.hp).toBe(hp);
    expect(replay.s.stats.taken).toBe(taken);
    const reloaded=new World(validateRun(replay.s));
    hostileContact(reloaded,60);reloaded.step(frames,idle);
    expect(forestDashStock(reloaded.s)?.available).toBe(1);
    expect(reloaded.effects.filter(e=>e.text==="完美闪避")).toHaveLength(0);
    const forged=structuredClone(reloaded.s);
    forged.journey!.growth!.mobilityCards!.dodgeWindow!.until+=.5;
    expect(()=>validateRun(forged)).toThrow();
    ticks(reloaded,23); // dash window and ordinary invulnerability now exhausted; debt still held
    const previous=reloaded.s.player.hp;
    hostileContact(reloaded);reloaded.step(frames,idle);
    expect(reloaded.s.player.hp).toBeLessThan(previous);
    expect(mobility(reloaded)?.dodgeWindow).toBeUndefined();
  });
  it("spawn, earlier hurt grace, and the real R's independent invincibility cannot grant a refund",()=>{
    const w=fresh(100);
    expect(grantForestCard(w.s,"perfect_dodge","positive")).toBe(true);
    w.step(frames,dash);hostileContact(w);w.step(frames,idle);
    expect(w.s.player.dashCd).toBeGreaterThan(2);
    expect(mobility(w)?.dodgeWindow?.used).toBe(false);
    const next=fresh(101);
    expect(grantForestCard(next.s,"perfect_dodge","positive")).toBe(true);
    ticks(next,75);hostileContact(next);next.step(frames,idle);
    expect(next.s.player.invincible).toBeCloseTo(.65);
    next.step(frames,dash);hostileContact(next);next.step(frames,idle);
    expect(mobility(next)?.dodgeWindow?.used).toBe(false);
    expect(next.s.player.dashCd).toBeGreaterThan(2);
    const r=fresh(102);
    expect(grantForestCard(r.s,"perfect_dodge","positive")).toBe(true);
    ticks(r,75);r.step(frames,dash);
    expect(r.cast(2,aim)).toBe(true);
    hostileContact(r);r.step(frames,idle);
    expect(mobility(r)?.dodgeWindow?.used).toBe(false);
    expect(r.s.player.dashCd).toBeGreaterThan(2);
    expect(validateRun(r.s).player.cooldowns[2]).toBeGreaterThan(0);
  });
  it("perfect-dodge alone refunds the sole stock during real dash grace and never opens legacy cards",()=>{
    const w=fresh(728);
    expect(grantForestCard(w.s,"perfect_dodge","positive")).toBe(true);
    ticks(w,65);w.step(frames,dash);ticks(w,12);
    expect(w.s.player.dash).toBe(0); // last 0.1s is still the original dash's invincibility
    expect(w.s.player.invincible).toBeGreaterThan(0);
    expect(forestDashReady(w.s)).toBe(false);
    hostileContact(w);w.step(frames,idle);
    expect(w.s.player.dashCd).toBe(0);
    expect(forestDashReady(w.s)).toBe(true);
    expect(validateRun(w.s).journey!.growth!.mobilityCards!.dodgeWindow!.used).toBe(true);
    const old=fresh(19,"ranger",false);
    expect(grantForestCard(old.s,"perfect_dodge","positive")).toBe(false);
    expect(grantForestCard(old.s,"shadowstep","positive")).toBe(false);
    ticks(old,65);old.step(frames,dash);hostileContact(old);old.step(frames,idle);
    expect(old.s.player.dashCd).toBeGreaterThan(2);
    expect(validateRun(old.s).journey!.growth).toBeUndefined();
  });
});
