import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {LIMITS} from "../src/data/content";
import {forestCombat,forestProjectile} from "../src/core/forestCombatState";
import {forestDuetRoll} from "../src/core/forestAttackCards";
import {orbPoints} from "../src/core/forestUniversalWeapons";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun} from "../src/services/expeditionStorage";
import {DEFAULT_PROFILE} from "../src/services/storage";
import type {Run,Vec} from "../src/core/types";

const validateRun=(s:Run)=>decodeChapterRun(s,"chapters-v2");
const dt=1/60,aim={x:2500,y:1800},idle={x:0,y:0,aim};
const first=Array.from({length:200},(_,i)=>i+1).find(i=>forestDuetRoll(i,1))!;
function make(seed=first,role:"ranger"|"warrior"="ranger",old=false){
  const w=new World(old?begin(createRun("standard",role,seed,undefined,"ward","forest"),DEFAULT_PROFILE):
    createChapterRun(freshChapterProgress(),"forest",role,"standard",seed,seed.toString(16).padStart(32,"0"),undefined,CHAPTER_V2_CARD_POOL));
  const wave=w.s.wave!;
  wave.spawned=wave.processed=wave.budget;wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
const give=(w:World,id="duet")=>expect(grantForestCard(w.s,id,"positive")).toBe(true);
const growth=(w:World)=>w.s.journey!.growth!;
const receipts=(w:World)=>growth(w).attackCards!;
const runtime=(w:World)=>growth(w).universalRuntime!;
const credit=(w:World,k="duet")=>w.s.stats.bySource[k]??0;
function target(w:World,dx=155,dy=0,at?:Vec){
  const p=w.s.player,e=spawn(w,"crawler",at??{x:p.x+dx,y:p.y+dy})!;
  e.hp=e.maxHp=1e6;e.speed=0;return e;
}
const step=(w:World,n=1)=>{for(let i=0;i<n;i++)w.step(dt,idle);};
function fire(w:World) {
  const id=w.s.character==="warrior"?"blade":"bow";
  w.s.player.weaponTimers[id]=0; // fixture removes idle cooldown, actual simulator still confirms the action
  step(w);
  w.s.player.weaponTimers[id]=999;
}
function corrupted(s: Run, f:(s:Run)=>void) {
  const copy=structuredClone(s);f(copy);expect(()=>validateRun(copy)).toThrow();
}

describe("双重奏: one 25% attack receipt emits an actual card-typed second attack",()=>{
  it("is picked from the real weighted positive offer, is not forged, and never appears on an old run",()=>{
    let offered=false;
    for(let seed=1;seed<=400;seed++){
      const w=make(seed);
      expect(eligibleForest(w.s,"forge").some(c=>c.id==="duet")).toBe(false);
      placeDrop(w.s,w.s.player,"positive",1);step(w);
      if(!w.s.choices.includes("duet"))continue;
      expect(w.choose("duet")).toBe(true);expect(w.choose("duet")).toBe(false);
      expect(receipts(new World(validateRun(w.s)))).toEqual({lastAction:0,duetActions:0});
      offered=true;break;
    }
    expect(offered).toBe(true);
    const old=make(first,"ranger",true);
    expect(grantForestCard(old.s,"duet","positive")).toBe(false);
    target(old);fire(old);step(old,60);
    expect(credit(old)).toBe(0);expect(old.s.journey?.growth).toBeUndefined();
  });
  it("rolls per real human auto release at 25%, not while waiting, and does not touch the original release",()=>{
    let copies=0;
    for(let seed=1;seed<=512;seed++){
      const w=make(seed);give(w);fire(w);expect(receipts(w).duetActions).toBe(0);
      target(w,220,18);const rng=w.s.rng;
      fire(w);
      expect(receipts(w).duetActions).toBe(1);
      expect(w.s.rng).toBe(rng); // no hit yet; the copy roll uses a separate deterministic domain
      expect(w.s.bullets.filter(b=>forestProjectile(b)?.kind==="attack")).toHaveLength(1);
      const release=w.s.bullets.filter(b=>forestProjectile(b)?.credit==="duet");
      expect(release.length).toBeLessThanOrEqual(1);
      copies+=release.length;
    }
    expect(copies).toBe(125); // frozen deterministic sample of 512 actual World releases
  });
  it("duplicates the true multi-arrow geometry, preserves its physical flight through save, and cannot arm card rewards",()=>{
    let w=make();give(w);give(w,"mana_return");
    // Advancement is not acquireable in the current candidate. Exercise its existing
    // serialized two-arrow body as a compatibility fixture, not as a public unlock.
    forestCombat(w.s)!.advanced=true;
    w=new World(validateRun(w.s));
    const e=target(w,185,0);const behind=target(w,345,0);
    fire(w);
    const regular=w.s.bullets.filter(b=>forestProjectile(b)?.kind==="attack");
    const second=w.s.bullets.filter(b=>forestProjectile(b)?.credit==="duet");
    expect(regular.length).toBeGreaterThan(1);expect(second.length).toBe(regular.length);
    expect(new Set([...regular,...second].map(b=>b.id)).size).toBe(regular.length*2);
    for(const [i,c] of second.entries()){
      const o=regular[i],d=forestProjectile(c)!;
      expect([c.x,c.y,c.vx,c.vy,c.r,c.life]).toEqual([o.x,o.y,o.vx,o.vy,o.r,o.life]);
      expect(d.attackId).toBe(forestProjectile(o)!.attackId);
      expect(d).toMatchObject({kind:"card",credit:"duet",duet:{ordinal:1,slot:i}});
      expect(c.split).toBe(false);
    }
    const s=validateRun(w.s);
    corrupted(s,k=>forestProjectile(k.bullets.find(b=>forestProjectile(b)?.credit==="duet")!)!.duet!.ordinal=2);
    corrupted(s,k=>{
      const copies=k.bullets.filter(b=>forestProjectile(b)?.credit==="duet");
      forestProjectile(copies[1])!.duet!.slot=forestProjectile(copies[0])!.duet!.slot;
    });
    corrupted(s,k=>delete k.player.upgrades.duet);
    for(const edit of [
      (d:NonNullable<ReturnType<typeof forestProjectile>>)=>d.duet!.record="f".repeat(32),
      (d:NonNullable<ReturnType<typeof forestProjectile>>)=>d.duet!.carrier++,
      (d:NonNullable<ReturnType<typeof forestProjectile>>)=>d.duet!.angle+=.1,
      (d:NonNullable<ReturnType<typeof forestProjectile>>)=>d.duet!.raw++,
      (d:NonNullable<ReturnType<typeof forestProjectile>>)=>d.kind="attack",
    ])corrupted(s,k=>edit(forestProjectile(k.bullets.find(b=>forestProjectile(b)?.duet)!)!));
    const reopening=new World(s);step(reopening,58);
    expect(credit(reopening,"lief:auto")).toBeGreaterThan(0);
    expect(credit(reopening)).toBeGreaterThan(0);
    expect(receipts(reopening).duetActions).toBe(1);
    expect(reopening.s.enemies.find(x=>x.id===e.id)!.hp).toBeLessThan(e.hp);
    expect(reopening.s.enemies.find(x=>x.id===behind.id)!.hp).toBe(behind.hp);
    expect(validateRun(reopening.s).journey!.growth!.attackCards!.duetActions).toBe(1);
  });
  it("copies the real Eileen heavy arc and dedicated broad ordinary release without re-casting Q/R or sharing rewards",()=>{
    const w=make(first,"warrior");give(w);give(w,"mana_return");
    const e=target(w,100,8),inside=target(w,115,-35),behind=target(w,-102,0);
    w.s.player.cooldowns[2]=50;
    expect(w.cast(0,aim)).toBe(true);
    expect(receipts(w).duetActions).toBe(0);
    const cd=w.s.player.cooldowns[0];
    fire(w);
    expect(credit(w,"eirin:q")).toBeGreaterThan(0);
    expect(credit(w)).toBeCloseTo(2*(70+30+.2*70),6);
    expect(e.hp).toBeLessThan(e.maxHp);expect(inside.hp).toBeLessThan(inside.maxHp);expect(behind.hp).toBe(behind.maxHp);
    expect(receipts(w).duetActions).toBe(1);expect(forestCombat(w.s)?.heavyRank).toBe(0);
    expect(w.s.player.cooldowns[0]).toBeCloseTo(cd-dt,6);
    const lethal=make(first,"warrior");give(lethal);give(lethal,"mana_return");
    const deferred=target(lethal,90,9);deferred.hp=deferred.maxHp=110;
    lethal.s.player.cooldowns=[20,20,20];
    const previous=lethal.s.stats.kills,goldBefore=lethal.s.journey!.gold;
    fire(lethal);step(lethal,4);
    expect(lethal.s.stats.kills).toBe(previous+1);expect(credit(lethal)).toBeGreaterThan(0);
    expect(growth(lethal).cooldownCards?.manaKills).toBe(0);
    expect(lethal.s.journey?.gold).toBe(goldBefore+4);
    expect(lethal.s.gems.length).toBe(1);
    expect(lethal.s.player.cooldowns[0]).toBeCloseTo(20-5*dt,6);
    expect(lethal.s.enemies.some(x=>x.id===deferred.id)).toBe(false);
    const after=credit(lethal);
    const restored=new World(validateRun(lethal.s));step(restored,12);
    expect(restored.s.stats.kills).toBe(previous+1);expect(credit(restored)).toBe(after);
  });
  it("counts a true released ranger R exactly once and its terminal copy is a real radius, not a second activation",()=>{
    const w=make();give(w);
    const reachable=target(w,125),back=target(w,-130),outside=target(w,525);
    expect(w.cast(2,aim)).toBe(true);
    expect(receipts(w).duetActions).toBe(0);step(w,6);
    expect(receipts(w).duetActions).toBe(0);
    const restored=new World(validateRun(w.s));
    step(restored,22);
    expect(credit(restored,"lief:r")).toBeGreaterThan(0);
    expect(credit(restored)).toBeGreaterThan(0);
    expect(restored.s.enemies.find(e=>e.id===reachable.id)!.hp).toBeLessThan(reachable.hp);
    expect(restored.s.enemies.find(e=>e.id===back.id)!.hp).toBeLessThan(back.hp);
    expect(restored.s.enemies.find(e=>e.id===outside.id)!.hp).toBe(outside.hp);
    expect(receipts(restored).duetActions).toBe(1);
    const applied=credit(restored);
    step(restored,42);
    expect(credit(restored)).toBe(applied);
  });
  it("a real second beam follows the same clipped range/width, without hitting behind the wall",()=>{
    const w=make();give(w);give(w,"universal_orbital_satellite");
    const a=target(w,130,-34),b=target(w,235,-34),behind=target(w,425,-34),side=target(w,171,87),p=w.s.player;
    w.s.rocks.push({x:p.x+325,y:p.y-34,r:22});
    step(w);
    expect(runtime(w).effects).toHaveLength(2);
    const [real,copy]=runtime(w).effects;
    expect(copy).toMatchObject({tag:"satellite",origin:real.origin,point:real.point,radius:real.radius,attack:{kind:"card",id:real.attack.id},duet:{ordinal:1,slot:0}});
    expect(real.point.x).toBeCloseTo(p.x+303,4);
    expect(a.hp).toBeLessThan(a.maxHp);expect(b.hp).toBeLessThan(b.maxHp);expect(behind.hp).toBe(behind.maxHp);expect(side.hp).toBe(side.maxHp);
    expect(credit(w)).toBeCloseTo(copy.attack.raw*2,6);expect(receipts(w).duetActions).toBe(1);
    const re=new World(validateRun(w.s));step(re,8);
    expect(credit(re)).toBe(credit(w));expect(receipts(re).duetActions).toBe(1);
  });
  it("a whole swordarray creates twelve independent replay paths, not damage at their creation or the wrong side of the map",()=>{
    const w=make();give(w);give(w,"universal_sword_array");
    const a=target(w,147,13),b=target(w,1000,999);
    step(w);expect(credit(w)).toBe(0);
    const initial=runtime(w).effects;
    expect(initial).toHaveLength(24);
    for(let i=0;i<12;i++){
      const real=initial[i],copy=initial[i+12];
      expect(copy).toMatchObject({tag:"sword",origin:real.origin,point:real.point,direction:real.direction,radius:real.radius,length:real.length,wait:real.wait,attack:{id:real.attack.id,kind:"card"},duet:{ordinal:1,slot:i}});
      expect(copy.hits).not.toBe(real.hits);
    }
    const recorded=validateRun(w.s);
    corrupted(recorded,k=>k.journey!.growth!.universalRuntime!.effects[13].duet!.slot=0);
    corrupted(recorded,k=>k.journey!.growth!.universalRuntime!.effects[0].duetSourceSlot=undefined);
    corrupted(recorded,k=>k.journey!.growth!.universalRuntime!.effects[12].duet!.record="f".repeat(32));
    const still=new World(structuredClone(w.s));
    const reopen=new World(recorded);
    for(let i=0;i<106;i++){
      step(still);step(reopen);
      expect(runtime(reopen)).toEqual(runtime(still));
      expect(reopen.s.stats.bySource).toEqual(still.s.stats.bySource);
      if(i%10===0)expect(validateRun(reopen.s).stats.bySource).toEqual(reopen.s.stats.bySource);
    }
    expect(reopen.s.enemies.find(e=>e.id===a.id)!.hp).toBeLessThan(a.hp);
    expect(reopen.s.enemies.find(e=>e.id===b.id)!.hp).toBe(b.hp);
    expect(credit(reopen,"universal_sword_array")).toBeGreaterThan(0);
    expect(credit(reopen)).toBeGreaterThan(0);expect(receipts(reopen).duetActions).toBe(1);
  });
  it("an empty orbit does not roll; its first real contact rolls once and copies only real contacts made at the same centers",()=>{
    const w=make();give(w);give(w,"universal_orb_guard");
    step(w,18);const clock=runtime(w).clocks.orbGuard!;
    expect(receipts(w).duetActions).toBe(0);expect(clock.cycleAction?.duet).toBeUndefined();
    const on=orbPoints(w.s,clock.angle).map(at=>target(w,0,0,at)),outside=target(w,0,0);
    step(w);
    expect(receipts(w).duetActions).toBe(1);expect(clock.cycleAction?.duet?.ordinal).toBe(1);
    expect(new Set(clock.contacts.map(h=>h.target))).toEqual(new Set(on.map(e=>e.id)));

    expect(credit(w)).toBeGreaterThan(0);expect(outside.hp).toBe(outside.maxHp);
    const archive=validateRun(w.s);
    corrupted(archive,k=>{
      const c=k.journey!.growth!.universalRuntime!.clocks.orbGuard!;
      c.cycleAction!.duet!.action=1;
    });
    const reopen=new World(archive),once=credit(reopen);step(reopen,12);
    expect(receipts(reopen).duetActions).toBe(1);expect(credit(reopen)).toBe(once);
  });
  it("skill Q, skill smite and another card's damage cannot create a new attack receipt",()=>{
    const w=make();give(w);give(w,"universal_smite");
    const e=target(w,110);
    expect(w.cast(0,aim)).toBe(true);
    w.damage(e,17,"reflection",false,w.s.player,{kind:"proc",damageType:"card"});
    step(w,85);
    expect(credit(w,"universal_smite")).toBeGreaterThan(0);
    expect(credit(w)).toBe(0);expect(receipts(w).duetActions).toBe(0);
  });
});

describe("Forest v2 keeps original attack and replay transactions disjoint",()=>{
  it("keeps C23a and every-third bonuses on the original only, without counting a copied melee hit as another direct contact",()=>{
    const seed=Array.from({length:512},(_,i)=>i+1).find(n=>forestDuetRoll(n,3))!;
    const w=make(seed,"warrior");w.s.player.level=5;growth(w).levels=4;
    for(const card of ["duet","annihilation","triple_beat","focus_stars"])give(w,card);
    target(w,100);
    fire(w);fire(w);
    const core=credit(w,"eirin:auto"),extra=credit(w),raw=w.forestNumbers().power;
    expect(growth(w).focusStreak?.contacts).toBe(2);
    fire(w);
    // Count the existing level-5 power, then separate ×2, +200% isolation
    // and earlier accepted focus hits. The echo uses only that base power.
    expect(credit(w,"eirin:auto")-core).toBeCloseTo(raw*2*3.08,6);
    expect(credit(w)-extra).toBeCloseTo(raw,6);
    expect(receipts(w)).toMatchObject({duetActions:3,tripleCount:0});
    expect(growth(w).focusStreak?.contacts).toBe(3);
  });
  it("the early Eileen storm round grants one opportunity, not an extra R cast or empowerment application",()=>{
    const w=make(first,"warrior");give(w);target(w,-105);target(w,108);step(w);
    expect(w.cast(0,aim)).toBe(true);
    expect(receipts(w).duetActions).toBe(0);
    const confirmations=w.poseEvents.cast;
    expect(w.cast(2,aim)).toBe(true);
    expect(w.poseEvents.cast).toBe(confirmations+1);
    expect(receipts(w).duetActions).toBe(1);
    const f=forestCombat(w.s)!;
    expect(f.heavyRank).toBe(0);
    expect(credit(w,"eirin:r")).toBeGreaterThan(0);
    expect(credit(w)).toBeGreaterThan(0);
    const cd=w.s.player.cooldowns[2],until=f.stormUntil,invincible=w.s.player.invincible;
    const reopen=new World(validateRun(w.s));step(reopen,12);
    expect(receipts(reopen).duetActions).toBe(1);
    expect(reopen.s.player.cooldowns[2]).toBeCloseTo(cd-12*dt,8);
    expect(forestCombat(reopen.s)?.stormUntil).toBe(until);
    expect(reopen.s.player.invincible).toBeCloseTo(Math.max(0,invincible-12*dt),8);
  });
  it("regular arrows get scarce slots before a complete echo formation, and every pooled body drops its receipt",()=>{
    const w=make();give(w);forestCombat(w.s)!.advanced=true;
    target(w,190);
    for(let i=0;i<LIMITS.bullets-2;i++)expect(w.shoot({x:2400,y:2400},{x:1,y:0},1,"bow","bow")).toBe(true);
    fire(w);
    expect(w.s.bullets.filter(b=>forestProjectile(b)?.credit==="lief:auto")).toHaveLength(2);
    expect(w.s.bullets.filter(b=>forestProjectile(b)?.duet)).toHaveLength(0);
    const reuse=make();give(reuse);target(reuse,180);fire(reuse);
    const body=reuse.s.bullets.find(b=>forestProjectile(b)?.duet)!;
    expect(body).toBeDefined();
    reuse.s.bullets.splice(reuse.s.bullets.indexOf(body),1);
    reuse.bulletPool.push(body);
    expect(reuse.shoot({x:2500,y:2200},{x:1,y:0},8,"bow","bow")).toBe(true);
    expect(reuse.s.bullets.at(-1)).toBe(body);
    expect(forestProjectile(body)).toBeUndefined();
  });
  it("a moved solid physically intercepts both volleys on replay; archive tampering cannot turn card credit into an attack",()=>{
    const w=make();give(w);target(w,225);
    fire(w);
    const initial=validateRun(w.s), moved=new World(initial),p=moved.s.player;
    moved.s.rocks.push({x:p.x+61,y:p.y,r:21});
    step(moved,35);
    expect(credit(moved)).toBe(0);
    expect(credit(moved,"lief:auto")).toBe(0);
    expect(receipts(moved).duetActions).toBe(1);
  });
});
