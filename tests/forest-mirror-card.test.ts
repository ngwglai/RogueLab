import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestProjectile} from "../src/core/forestCombatState";
import {forestMirrorRoll} from "../src/core/forestMirrorCard";
import {CHAPTER_C22_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun} from "../src/services/chapterQaStorage";
import {DEFAULT_PROFILE,validateRun as validateDefault} from "../src/services/storage";
import type {Bullet,Run} from "../src/core/types";

const runId=(seed:number)=>(seed+1).toString(16).padStart(32,"0");
const validateRun=(s:Run)=>s.chapterQa===1?decodeChapterRun(s,"chapters-c22"):validateDefault(s);

const dt=1/20,aim={x:2250,y:1800},idle={x:0,y:0,aim};
function make(seed=8,old=false){
  const w=new World(old
    ? begin(createRun("standard","ranger",seed,undefined,"ward","forest"),DEFAULT_PROFILE)
    : createChapterRun(freshChapterProgress(),"forest","ranger","standard",seed,runId(seed),undefined,CHAPTER_C22_CARD_POOL));
  const wave=w.s.wave!;
  wave.processed=wave.spawned=wave.budget;wave.status="active";wave.announced=true;
  w.s.player.weaponTimers.bow=999;
  return w;
}
const give=(w:World,id:string)=>expect(grantForestCard(w.s,id,"positive")).toBe(true);
const attempts=(w:World)=>w.s.journey?.growth?.mirrorContacts;
function steps(w:World,count:number){for(let i=0;i<count;i++)w.step(dt,idle);}
const clear=(w:World)=>{steps(w,21);expect(w.s.player.invincible).toBe(0);};
function catcher(w:World,dx=147){
  const p=w.s.player,e=spawn(w,"crawler",{x:p.x+dx,y:p.y})!;
  e.hp=e.maxHp=560;e.speed=0;return e;
}
function shot(w:World,amount=20,dy=0,options:Partial<Bullet>={}){
  const p=w.s.player;
  expect(w.shoot({x:p.x+32,y:p.y+dy},{x:-1,y:0},amount,"enemy","crawler",true,options)).toBe(true);
  return w.s.bullets.at(-1)!;
}
const seedFor=(expected:boolean)=>Array.from({length:100},(_,i)=>i+1).find(i=>forestMirrorRoll(i,1)===expected)!;

describe("镜面反射: true incoming impact, same physical projectile returned as non-recursive card damage",()=>{
  it("appears in the actual weighted positive draw only and initializes no phantom contacted projectile",()=>{
    let done=false;
    for(let seed=1;seed<=400;seed++){
      const w=make(seed);
      expect(eligibleForest(w.s,"forge").some(c=>c.id==="reflection")).toBe(false);
      placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
      if(!w.s.choices.includes("reflection"))continue;
      expect(w.choose("reflection")).toBe(true);expect(w.choose("reflection")).toBe(false);
      const replay=new World(validateRun(w.s));
      expect(attempts(replay)).toBe(0);expect(replay.s.bullets).toHaveLength(0);
      done=true;break;
    }
    expect(done).toBe(true);
  });
  it("a real positive incoming hit rolls once, reverses its collision path and strips hostile behavior; a replay cannot reroll it",()=>{
    const w=make(seedFor(true));give(w,"reflection");give(w,"mana_return");
    expect(receiveForgeLayers(w.s,"power",2)).toBe(true);
    clear(w);
    const e=catcher(w),p=w.s.player,hp=p.hp,raw=20;
    const b=shot(w,raw,0,{status:"curseHaste",split:true,pierce:5,hits:[e.id],motion:{owner:e.id,wait:0,bounces:0,track:0,turn:0}});
    const id=b.id,r=b.r;
    const before=new World(validateRun(w.s));
    w.step(dt,idle);before.step(dt,idle);
    expect(w.s.bullets).toEqual(before.s.bullets);
    expect(attempts(w)).toBe(1);
    expect(w.s.player.hp).toBe(hp);
    expect(w.s.stats.taken).toBe(0);
    expect(w.s.environment!.buffs).toHaveLength(0);
    expect(w.s.bullets).toHaveLength(1);
    expect(w.s.bullets[0]).toBe(b);
    expect(b).toMatchObject({id,r,x:p.x+23,damage:60,enemy:false,reflected:true,homing:false,split:false,pierce:0,hits:[]});
    expect(b.vx).toBeCloseTo(190,7);
    expect(b.motion).toBeUndefined();expect(b.status).toBeUndefined();
    expect(forestProjectile(b)?.mirror).toEqual({ordinal:1,originalDamage:20});
    const data=validateRun(w.s),after=new World(data);
    steps(after,17);
    expect(after.s.bullets).toHaveLength(0);
    expect(after.s.enemies.find(x=>x.id===e.id)?.hp).toBe(500);
    expect(after.s.stats.bySource.reflection).toBe(60); // not player multiplier, critical or inherited pierce
    expect(attempts(after)).toBe(1);
    expect(after.s.journey!.growth!.cooldownCards!.manaKills).toBe(0);
    expect(after.s.player.hp).toBe(hp);
  });
  it("a returning projectile still collides with a real rock and does not hit an enemy behind it",()=>{
    const w=make(seedFor(true));give(w,"reflection");clear(w);
    const e=catcher(w),p=w.s.player;
    w.s.rocks.push({x:p.x+79,y:p.y,r:20});
    shot(w);w.step(dt,idle);
    expect(attempts(w)).toBe(1);expect(w.s.bullets[0].enemy).toBe(false);
    steps(w,21);
    expect(w.s.enemies.find(x=>x.id===e.id)?.hp).toBe(560);
    expect(w.s.stats.bySource.reflection).toBeUndefined();
    expect(w.s.bullets).toHaveLength(0);
  });
  it("a Witch rewind uses actual incoming displacement rather than stale old velocity; drops owner, flight and status",()=>{
    const w=make(seedFor(true));give(w,"reflection");clear(w);
    const p=w.s.player,witch=spawn(w,"witch",{x:p.x+480,y:p.y+200})!;
    const b=shot(w,18,0,{source:"witch",vx:190,motion:{owner:witch.id,wait:0,bounces:0,track:0,turn:0},status:"slow"});
    b.x=p.x+30;
    b.forestFlight={points:[{x:p.x+5,y:p.y},{x:p.x+30,y:p.y}],rewind:0};
    w.step(dt,idle);
    expect(b.enemy).toBe(false);
    expect(b.damage).toBe(54);
    expect(b.vx).toBeCloseTo(190*.82,7); // true displacement was negative even though inherited vx was positive
    expect(b.motion).toBeUndefined();expect(b.forestFlight).toBeUndefined();expect(b.status).toBeUndefined();
    expect(validateRun(w.s).bullets.find(x=>x.id===b.id)?.damage).toBe(54);
  });
  it("uses one 25% contact stream; misses, ambient damage, already-immune contacts and old archives cannot create receipts",()=>{
    const no=make(seedFor(false));give(no,"reflection");clear(no);
    shot(no,20,85);no.step(dt,idle);expect(attempts(no)).toBe(0);
    const p=no.s.player,hp=p.hp;
    no.hurt(12);expect(attempts(no)).toBe(0);expect(p.hp).toBeLessThan(hp);
    shot(no);no.step(dt,idle);expect(attempts(no)).toBe(0); // existing grace
    steps(no,14);
    shot(no,20,0,{status:"slow"});const before=p.hp;no.step(dt,idle);
    expect(p.hp).toBeLessThan(before);expect(attempts(no)).toBe(1);
    expect(no.s.environment?.buffs.some(b=>b.kind==="slow")).toBe(true);
    expect(no.s.bullets.some(b=>b.source==="reflection")).toBe(false);
    let bounced=0;
    for(let seed=1;seed<=512;seed++){
      const sim=make(seed);give(sim,"reflection");clear(sim);
      shot(sim);sim.step(dt,idle);
      expect(attempts(sim)).toBe(1);
      bounced+=Number(sim.s.bullets.some(b=>b.source==="reflection"));
    }
    expect(bounced).toBeGreaterThan(101);
    expect(bounced).toBeLessThan(155);
    const old=make(seedFor(true),true);clear(old);
    expect(grantForestCard(old.s,"reflection","positive")).toBe(false);
    const h=old.s.player.hp;shot(old);old.step(dt,idle);
    expect(old.s.player.hp).toBeLessThan(h);expect(attempts(old)).toBeUndefined();
    expect(validateRun(old.s).journey?.growth).toBeUndefined();
  });
  it("rejects duplicate/incorrect collision receipts, damage, inherited status and old-mode clipboard imports",()=>{
    const w=make(seedFor(true));give(w,"reflection");clear(w);
    shot(w);w.step(dt,idle);
    const good=validateRun(w.s),id=good.bullets[0].id;
    for(const alter of [
      (s:Run)=>delete s.journey!.growth!.mirrorContacts,
      (s:Run)=>delete s.player.upgrades.reflection,
      (s:Run)=>s.bullets[0].damage++,
      (s:Run)=>s.bullets[0].status="slow",
      (s:Run)=>s.bullets[0].homing=true,
      (s:Run)=>forestProjectile(s.bullets[0])!.mirror!.ordinal=2,
      (s:Run)=>{const b=structuredClone(s.bullets[0]);b.id=s.nextId++;forestProjectile(b)!.attackId=b.id;s.bullets.push(b);},
    ]){
      const bad=structuredClone(good);alter(bad);expect(()=>validateRun(bad)).toThrow();
    }
    const old=make(12,true);
    old.s.bullets.push(structuredClone(good.bullets[0]));old.s.nextId=Math.max(old.s.nextId,id+1);
    expect(()=>validateRun(old.s)).toThrow();
  });
});
