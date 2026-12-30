import {afterEach,expect,it,vi} from "vitest";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {behavior} from "../src/core/enemyBehavior";
import {forestKillType} from "../src/core/forestCombatState";
import {forestGrowth} from "../src/core/forestGrowthState";
import {eligibleForest} from "../src/core/forestCards";
import {grantForestCard} from "../src/core/forestRewards";
import {chapterDrawNote} from "../src/ui/chapterOfferNotes";
import {placeDrop} from "../src/core/drops";
import type {Enemy,Run} from "../src/core/types";

const lane="chapters-v2" as const;
const ids=["critical_ripple","starlight_pull","starfall","repulsion","time_walker","time_stop"] as const;
const dt=1/60;
const decode=(r:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(r)),lane);
function world(seed=47){
  const s=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",
    seed,id:seed.toString(16).padStart(32,"0")},lane).current!;
  s.rocks=[]; return new World(s);
}
function target(w:World,x:number,y=0,hp=3000,boss=false){
  const p=w.s.player;
  const e=spawn(w,boss?"warden":"crawler",{x:p.x+x,y:p.y+y})!;
  Object.assign(e,{hp,maxHp:hp,speed:0});
  w.grid.rebuild(w.s.enemies);
  return e;
}
const hit=(w:World,e:Enemy,n:number,kind:"attack"|"skill"|"card"="attack",crit=true)=>
  w.damage(e,n,"impact-trial-proof",crit,w.s.player,{kind:kind==="card"?"proc":"hit",damageType:kind,attackId:w.s.nextId++});
const enable=()=>vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");
afterEach(()=>vi.unstubAllEnvs());

it("default eligibility and old marked sample stay untouched; private real drops give two selectable, disclosed cards",()=>{
  expect(ids.every(id=>!eligibleForest(world().s,"positive").some(c=>c.id===id))).toBe(true);
  enable();
  const old=new World(createRun("standard","ranger",47,undefined,"ward","forest","forest-sample-v1"));
  expect(ids.every(id=>!grantForestCard(old.s,id,"positive"))).toBe(true);
  const found=new Map<string,number>();
  for(let seed=1;seed<=256&&found.size<ids.length;seed++){
    const w=world(seed);
    placeDrop(w.s,w.s.player,"positive",1);
    w.step(dt,{x:0,y:0});
    for(const id of ids){
      if(found.has(id)||!w.s.choices.includes(id))continue;
      expect(chapterDrawNote(w.s,id)).toContain("试行");
      expect(w.choose(id)).toBe(true);
      expect(decode(w.s).player.upgrades[id]).toBe(1);
      vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","");
      expect(()=>decode(w.s)).toThrow();
      enable();found.set(id,seed);
      break;
    }
  }
  expect(found.size).toBe(ids.length);
  console.log("native drop seeds",Object.fromEntries(found));
});

it("ripple uses only actual critical HP loss, excludes the original, and cannot recurse or grant attack-kill healing",()=>{
  enable();
  const w=world(),s=w.s;expect(grantForestCard(s,"critical_ripple","positive")).toBe(true);
  expect(grantForestCard(s,"life_harvest","positive")).toBe(true);
  // Force crit through the real stat reader; optional skill crit remains a separate permission.
  s.player.upgrades.critical=10;s.player.hp=400;
  const original=target(w,90,0,30), spill=target(w,120,25,8), other=target(w,145,-10,3000), far=target(w,400);
  hit(w,original,1000,"attack");
  expect(original.hp).toBeLessThanOrEqual(0);
  expect(forestKillType(spill)).toBe("card");
  expect(other.hp).toBeCloseTo(2991);
  expect(far.hp).toBe(3000);
  expect(s.stats.bySource.critical_wave).toBeCloseTo(17);
  expect(s.player.hp).toBeCloseTo(400.3); // original attack only
  w["settleDeaths"]();
  expect(s.stats.kills).toBe(2); // card typed reward still credited
  const protectedE=target(w,180);behavior(protectedE).shield=10000;
  const victim=target(w,220);
  const damage=s.stats.bySource.critical_wave;hit(w,protectedE,70);
  expect(victim.hp).toBe(3000);expect(s.stats.bySource.critical_wave).toBe(damage);
  const skill=target(w,260),near=target(w,275,30);
  hit(w,skill,70,"skill");expect(near.hp).toBe(3000);
  expect(grantForestCard(s,"spell_crit","positive")).toBe(true);
  const before=skill.hp;hit(w,skill,70,"skill");
  expect(3000-near.hp).toBeCloseTo((before-skill.hp)*.3);
  const stable=near.hp;hit(w,skill,10,"card");expect(near.hp).toBe(stable);
});

it("pull uses first real hit, won't pull Boss/elite/walled targets, and survives same-version read without double fire",()=>{
  enable();
  let w=world();let s=w.s;
  expect(grantForestCard(s,"starlight_pull","positive")).toBe(true);
  const source=target(w,100), swarm=target(w,193),wallMinion=target(w,250,38),boss=target(w,140,120,3000,true),elite=target(w,230,-24);
  elite.elite=true;
  s.rocks.push({x:(source.x+wallMinion.x)/2+25,y:wallMinion.y+20,r:24});
  const old=[swarm.x,boss.x,elite.x,wallMinion.x];
  const initial=forestGrowth(s)!.impactCards;
  hit(w,source,5,"card",false);expect(forestGrowth(s)!.impactCards).toBe(initial);
  hit(w,source,100,"skill",false);
  expect(swarm.x).toBeLessThan(old[0]);expect(boss.x).toBe(old[1]);expect(elite.x).toBe(old[2]);
  expect(wallMinion.x).toBe(old[3]);
  expect(forestGrowth(s)!.impactCards?.pullUntil).toBe(30);
  expect(w.effects.filter(x=>x.kind==="forestPull")).toHaveLength(1);
  const copy=decode(s);
  const orphan=structuredClone(copy);delete orphan.player.upgrades.starlight_pull;
  expect(()=>decode(orphan)).toThrow();
  const forged=structuredClone(copy);forestGrowth(forged)!.impactCards!.pullUntil=99;
  expect(()=>decode(forged)).toThrow();
  w=new World(copy);s=w.s;w.grid.rebuild(s.enemies);
  hit(w,s.enemies.find(e=>e.id===source.id)!,100,"attack",false);
  expect(w.effects.filter(x=>x.kind==="forestPull")).toHaveLength(0);
  s.time=30;
  hit(w,s.enemies.find(e=>e.id===source.id)!,100,"attack",false);
  expect(w.effects.filter(x=>x.kind==="forestPull")).toHaveLength(1);
  expect(forestGrowth(s)!.impactCards?.pullUntil).toBe(60);
});

it("arms starfall exactly once on a real in-flight attack, resumes same pending ID, and spends nothing for skills/duplicates",async()=>{
  enable();
  const {forestStarfallRoll}=await import("../src/core/forestImpactCards");
  const {forestProjectile}=await import("../src/core/forestCombatState");
  let w=world();
  for(let seed=1;seed<=128;seed++){
    w=world(seed);target(w,150);target(w,171,35);
    if(forestStarfallRoll(seed,w.s.nextId))break;
  }
  let s=w.s;
  expect(forestStarfallRoll(s.seed,s.nextId)).toBe(true);
  expect(grantForestCard(s,"starfall","positive")).toBe(true);
  s.player.weaponTimers.bow=0;
  w.auto(dt);
  const original=s.bullets.find(b=>forestProjectile(b)?.credit==="lief:auto")!;
  const strike=forestProjectile(original)!.attackId;
  expect(forestGrowth(s)!.impactCards?.starfalls).toEqual([strike]);
  const spoof=structuredClone(s);
  forestGrowth(spoof)!.impactCards!.starfalls=[strike+1];
  expect(()=>decode(spoof)).toThrow();
  w=new World(decode(s));s=w.s;w.grid.rebuild(s.enemies);
  for(let i=0;i<25;i++)w.projectiles(dt);
  expect(w.effects.filter(f=>f.kind==="forestStarfall")).toHaveLength(1);
  expect(s.stats.bySource.starfall).toBeGreaterThan(0);
  expect(forestGrowth(s)!.impactCards?.starfalls).toBeUndefined();
  w.damage(s.enemies[1],10,"dup",false,s.player,{kind:"hit",damageType:"attack",attackId:strike});
  w.damage(s.enemies[1],10,"echo",false,s.player,{kind:"proc",damageType:"card",attackId:strike});
  expect(w.effects.filter(f=>f.kind==="forestStarfall")).toHaveLength(1);
  expect(forestGrowth(decode(s))!.impactCards?.starfalls).toBeUndefined();
});
it("repulsion uses real accumulated HP loss with no shield credit and game-time cooldown persists through reopen",()=>{
  enable();
  let w=world(),s=w.s;
  expect(grantForestCard(s,"repulsion","positive")).toBe(true);
  const mob=target(w,55),boss=target(w,90,-35,3000,true),elite=target(w,90,17);elite.elite=true;
  const origin=[mob.x,boss.x,elite.x];
  const hurt=(n:number)=>{w.s.player.invincible=0;w.hurt(n);};
  s.player.shield=150;hurt(60);
  expect(forestGrowth(s)?.impactCards).toBeUndefined();
  s.player.shield=0;hurt(60);
  expect(forestGrowth(s)?.impactCards?.repulseLoss).toBeCloseTo(57.6);
  w=new World(decode(s));s=w.s;w.grid.rebuild(s.enemies);
  hurt(60);
  expect(w.effects.filter(x=>x.kind==="forestRepulse")).toHaveLength(1);
  expect(forestGrowth(s)?.impactCards).toEqual({repulseUntil:5});
  expect(s.enemies.map(e=>e.x)).toEqual([origin[0]+55,origin[1],origin[2]]);
  w=new World(decode(s));s=w.s;w.grid.rebuild(s.enemies);
  hurt(110);
  expect(w.effects.filter(x=>x.kind==="forestRepulse")).toHaveLength(0);
  expect(forestGrowth(s)?.impactCards).toEqual({repulseUntil:5});
  s.time=5;hurt(110);
  expect(w.effects.filter(x=>x.kind==="forestRepulse")).toHaveLength(1);
  const detached=structuredClone(s);delete detached.player.upgrades.repulsion;
  expect(()=>decode(detached)).toThrow();
});

it("time walker stamps actual dash landing, slows action and movement, and never refreshes on reading",()=>{
  enable();
  let w=world(),s=w.s;
  expect(grantForestCard(s,"time_walker","positive")).toBe(true);
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;s.wave!.status="active";
  s.player.weaponTimers.bow=1000;
  const enemy=target(w,120);
  enemy.speed=12;enemy.timer=5;
  const boss=target(w,210,0,3000,true);
  w.step(dt,{x:1,y:0,dash:true});
  expect(s.player.dash).toBeGreaterThan(0);
  expect(forestGrowth(s)?.impactCards?.walked).toBeUndefined();
  for(let i=0;i<24&&s.player.dash>0;i++)w.step(dt,{x:0,y:0});
  const lease=forestGrowth(s)?.impactCards?.walked;
  expect(lease?.map(x=>x[0])).toEqual([enemy.id]);
  expect(lease![0][1]-s.time).toBeGreaterThan(.96);
  w=new World(decode(s));s=w.s;
  const v=s.enemies.find(e=>e.id===enemy.id)!, at=v.x, clock=v.timer;
  w.step(dt,{x:0,y:0});
  expect(Math.hypot(v.x-at)).toBeCloseTo(12*dt*.2);
  expect(clock-v.timer).toBeCloseTo(dt*.2);
  expect(forestGrowth(s)?.impactCards?.walked).toEqual(lease);
  expect(s.enemies.some(e=>e.id===boss.id)).toBe(true);
  s.time=lease![0][1];w.step(dt,{x:0,y:0});
  expect(forestGrowth(s)?.impactCards?.walked).toBeUndefined();
});
it("time stop pauses owned ordinary bullets and mobs, not player, wave, boss tells, or boss shots",()=>{
  enable();
  let w=world(),s=w.s;
  expect(grantForestCard(s,"time_stop","positive")).toBe(true);
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;s.wave!.status="active";
  s.player.weaponTimers.bow=1000;
  const normal=target(w,220,30),boss=target(w,380,55,3000,true);
  normal.speed=20;normal.timer=6;boss.speed=65;boss.timer=6;
  expect(w.shoot(normal,{x:1,y:0},9,"enemy","enemy",true)).toBe(true);
  expect(w.shoot(boss,{x:1,y:0},9,"enemy","warden",true)).toBe(true);
  expect(w.shoot({x:s.player.x+20,y:s.player.y},{x:1,y:0},7,"proof","bow",false)).toBe(true);
  expect(s.bullets[0].forestTimeOwner?.id).toBe(normal.id);
  expect(s.bullets[1].forestTimeOwner).toBeUndefined();
  s.time=30;
  w=new World(decode(s));s=w.s;
  const corrupt=structuredClone(s);corrupt.bullets[0].forestTimeOwner!.kind="warden";
  expect(()=>decode(corrupt)).toThrow();
  const control=new World(cloneWithoutTimeStop(s));
  const bossAt={...s.enemies[1]}, mobAt={...s.enemies[0]}, shot=[...s.bullets.map(b=>({x:b.x,life:b.life}))];
  const currentX=s.player.x, waveTime=s.wave!.startedAt+s.wave!.duration-s.time;
  w.step(dt,{x:1,y:0});control.step(dt,{x:1,y:0});
  expect(s.time).toBeCloseTo(30+dt);
  expect(s.player.x).toBeGreaterThan(currentX);
  expect(s.wave!.startedAt+s.wave!.duration-s.time).toBeCloseTo(waveTime-dt);
  expect(s.enemies[0].x).toBe(mobAt.x);expect(s.enemies[0].timer).toBe(mobAt.timer);
  const travel=(e:Enemy)=>Math.hypot(e.x-bossAt.x,e.y-bossAt.y);
  expect(travel(s.enemies[1])).toBeGreaterThan(0);
  expect(travel(s.enemies[1])).toBeCloseTo(travel(control.s.enemies[1])*.65);
  expect(s.enemies[1].timer).toBe(control.s.enemies[1].timer);
  expect(s.bullets[0].x).toBe(shot[0].x);expect(s.bullets[0].life).toBe(shot[0].life);
  expect(s.bullets[1].x).toBeGreaterThan(shot[1].x);expect(s.bullets[2].x).toBeGreaterThan(shot[2].x);
  w=new World(decode(s));s=w.s;
  const still=s.bullets[0].x;w.step(dt,{x:0,y:0});expect(s.bullets[0].x).toBe(still);
  s.time=33;w.step(dt,{x:0,y:0});expect(s.bullets[0].x).toBeGreaterThan(still);
  expect(forestGrowth(s)?.impactCards?.stopFirst).toBe(30);
});
function cloneWithoutTimeStop(s:Run){
 const copy=structuredClone(s);
 delete copy.player.upgrades.time_stop;delete forestGrowth(copy)!.impactCards;
 return copy;
}

it("admits all six cards via legal positive eligibility in the four-chapter five-role official lane and actual hits round-trip",async()=>{
  enable();
  const {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES}=await import("../src/core/chapterRules");
  const {forestStarfallRoll}=await import("../src/core/forestImpactCards");
  const {tickRevival}=await import("../src/core/revival");
  const base={...emptyChapterSlot(),progress:{version:1 as const,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
    id:(80+i).toString(16).padStart(32,"0"),chapter,hero:"ranger" as const,mode:"standard" as const,
    victory:true,stars:3 as const,bosses:4,deaths:0,seconds:800,
  }))}};
  for(const [m,map] of PRIVATE_CHAPTERS.entries())for(const [h,hero] of PRIVATE_CHAPTER_HEROES.entries()){
    const start=nextChapterSlot(base,0,{kind:"start",chapter:map,hero,seed:31,mode:"standard",
      id:(500+m*5+h).toString(16).padStart(32,"0")},lane);
    const w=new World(decode(start.current!));
    const s=w.s;
    expect(s.chapterImpactTrial).toBe(1);
    expect(ids.every(id=>eligibleForest(s,"positive").some(x=>x.id===id))).toBe(true);
    for(const id of ids)expect(grantForestCard(s,id,"positive")).toBe(true);
    const obsolete=structuredClone(s);delete obsolete.chapterImpactTrial;
    expect(()=>decode(obsolete)).toThrow();
    expect(forestGrowth(s)?.impactCards?.stopFirst).toBe(30);
    s.wave!.processed=s.wave!.spawned=s.wave!.budget;s.wave!.status="active";
    for(const k of ["bow","blade","ember"] as const)s.player.weaponTimers[k]=1000;
    s.player.upgrades.critical=10;
    const e=target(w,130),splash=target(w,175,7);
    for(let n=0;n<128&&!forestStarfallRoll(s.seed,s.nextId);n++)w.forestAttack("skill");
    expect(forestStarfallRoll(s.seed,s.nextId)).toBe(true);
    const action=w.forestAttack("attack");expect(forestGrowth(s)?.impactCards?.starfalls).toEqual([action.id]);
    w.damage(e,20,"proof",true,s.player,{kind:"hit",damageType:"attack",attackId:action.id});
    expect(s.stats.bySource.critical_wave).toBeGreaterThan(0);
    expect(s.stats.bySource.starfall).toBeGreaterThan(0);
    expect(forestGrowth(s)?.impactCards?.pullUntil).toBe(30);
    expect(splash.x).toBeLessThan(s.player.x+175);
    w.step(dt,{x:1,y:0,dash:true});
    for(let i=0;i<20&&s.player.dash>0;i++)w.step(dt,{x:0,y:0});
    expect(forestGrowth(s)?.impactCards?.walked?.length).toBeGreaterThan(0);
    s.player.invincible=0;s.player.shield=0;w.hurt(180);
    expect(forestGrowth(s)?.impactCards?.repulseUntil).toBeCloseTo(s.time+5);
    const persisted=nextChapterSlot(start,start.revision,{kind:"save",run:s},lane);
    expect(decode(persisted.current!).journey?.growth?.impactCards).toEqual(s.journey?.growth?.impactCards);
    expect(()=>decodeChapterRun(persisted.current!,"chapters")).toThrow();
    for(let j=0;j<1850&&s.time<30;j++){
      s.player.invincible=2;
      w.step(dt,{x:0,y:0});
      while(s.phase==="upgrade")expect(w.choose(s.choices[0])).toBe(true);
    }
    expect(s.time).toBeGreaterThanOrEqual(30);
    w.grid.rebuild(s.enemies);
    const origin=s.player.x;const mob=target(w,250,60);
    expect(w.shoot(mob,{x:1,y:0},8,"enemy","enemy",true)).toBe(true);
    const shot=s.bullets.at(-1)!,before=shot.x;
    w.step(dt,{x:1,y:0});
    expect(s.player.x).toBeGreaterThan(origin);expect(shot.x).toBe(before);
    s.player.invincible=0;w.hurt(1e8);
    expect(s.phase).toBe("dying");
    const t=s.time,wave=s.wave!.number,clock=structuredClone(forestGrowth(s)?.impactCards);
    for(let j=0;j<20&&s.phase==="dying";j++)tickRevival(s,.25);
    expect(s.phase).toBe("dead");
    expect(s.time).toBe(t);expect(s.wave!.number).toBe(wave);
    const result=nextChapterSlot(persisted,persisted.revision,{kind:"settle",run:s},lane);
    expect(decode(result.current!).journey?.growth?.impactCards).toEqual(clock);
    expect(result.progress.results.at(-1)?.stars).toBe(0);
    expect(nextChapterSlot(result,result.revision,{kind:"settle",run:s},lane)).toBe(result);
  }
},30000);

it("same-run forest continuation keeps a heroine's real private card ownership and original period anchor",async()=>{
  enable();
  vi.stubEnv("VITE_CHAPTER_DUET_TRIAL","private-duet-v1");
  vi.stubEnv("VITE_CHAPTER_ANNIHILATION_TRIAL","private-annihilation-v1");
  const {newWave}=await import("../src/core/waves");
  const {duration}=await import("../src/core/market");
  const {checkForestLevel}=await import("../src/core/forestProgression");
  const {emptyForestLedger,transitionForestWithCampaign,applyForestAction,decodeForestLedger}=await import("../src/services/chapterForestContinuation");
  const base=emptyChapterSlot(), started=nextChapterSlot(base,0,{kind:"start",chapter:"forest",hero:"forest-luna",
    seed:401,id:"1".repeat(32),mode:"standard"},lane);
  const enrolled=transitionForestWithCampaign(base,started,emptyForestLedger(),"start");
  const w=new World(decode(started.current!)),s=w.s;
  expect(grantForestCard(s,"time_stop","positive")).toBe(true);
  expect(grantForestCard(s,"starfall","positive")).toBe(true);
  for(const id of ["duet","annihilation"])expect(grantForestCard(s,id,"positive")).toBe(true);
  for(const [i,time] of [144,343,542,741].entries()){
    s.time=time;s.wave=newWave((i+1)*5,time);s.wave.duration=duration(true);
    w.step(dt,{x:0,y:0});
    const enemy=s.enemies.find(e=>e.bossOrdinal===i+1)!;
    expect(enemy).toBeDefined();hit(w,enemy,1e9,"skill",false);
    w["settleDeaths"]();checkForestLevel(s);
    while(s.phase==="upgrade")expect(w.choose(s.choices[0])).toBe(true);
  }
  s.time=s.wave!.startedAt+s.wave!.duration-dt/2;w.step(dt,{x:0,y:0});
  expect(s.phase).toBe("victory");
  const finished=nextChapterSlot(started,started.revision,{kind:"settle",run:s},lane);
  const ledger=transitionForestWithCampaign(started,finished,enrolled,"settle");
  const active=applyForestAction(finished,ledger,{kind:"continue-forest"},raw=>decodeChapterRun(raw,lane));
  expect(active.current?.chapterImpactTrial).toBe(1);
  expect(active.current?.journey?.growth?.impactCards?.stopFirst).toBe(30);
  expect(active.current?.player.upgrades.starfall).toBe(1);
  const again=decodeForestLedger(finished,JSON.parse(JSON.stringify(active)),x=>decodeChapterRun(x,lane));
  expect(again.current?.journey?.growth?.impactCards?.stopFirst).toBe(30);
  const resumed=new World(decode(again.current!));resumed.step(dt,{x:0,y:0});
  expect(resumed.s.wave?.number).toBe(21);
  const actual=spawn(resumed,"crawler",{x:resumed.s.player.x+40,y:resumed.s.player.y})!;
  Object.assign(actual,{hp:50000,maxHp:50000,speed:0});
  resumed.s.player.weaponTimers.ember=0;
  const actions=resumed.s.journey!.growth!.attackCards!.duetActions!;
  resumed.step(dt,{x:0,y:0});
  expect(resumed.s.journey!.growth!.attackCards!.duetActions).toBe(actions+1);
  expect(decode(resumed.s).player.upgrades.annihilation).toBe(1);
  expect(decode(resumed.s).player.upgrades.duet).toBe(1);
  expect(resumed.s.chapterImpactTrial).toBe(1);
  const lostMarker=structuredClone(resumed.s);delete lostMarker.chapterImpactTrial;
  expect(()=>applyForestAction(finished,again,{kind:"save-forest",run:lostMarker},x=>decodeChapterRun(x,lane))).toThrow();
});

it("trial stasis slows actual cave/garden/castle roaming without stretching their attack clock",async()=>{
  enable();
  const {PRIVATE_CHAPTERS}=await import("../src/core/chapterRules");
  const {newWave}=await import("../src/core/waves");
  const base={...emptyChapterSlot(),progress:{version:1 as const,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
    id:(100+i).toString(16).padStart(32,"0"),chapter,hero:"ranger" as const,mode:"standard" as const,
    victory:true,stars:3 as const,bosses:4,deaths:0,seconds:800,
  }))}};
  for(const [i,spec] of [{map:"cavern",wave:5,kind:"titan"},{map:"garden",wave:5,kind:"mimi"},
    {map:"castle",wave:15,kind:"mia"}].entries()){
    const started=nextChapterSlot(base,0,{kind:"start",chapter:spec.map,hero:"warrior",mode:"standard",seed:31,
      id:(700+i).toString(16).padStart(32,"0")},lane);
    const w=new World(decode(started.current!)),s=w.s;
    expect(grantForestCard(s,"time_stop","positive")).toBe(true);
    s.time=150;s.wave=newWave(spec.wave,s.time);s.bossIndex=spec.wave/5-1;
    w.step(dt,{x:0,y:0});
    const body=s.enemies.find(e=>e.kind===spec.kind&&e.bossOrdinal===spec.wave/5)!;
    expect(body).toBeDefined();
    // Keep an open movement neighborhood while probing the live battle adapter.
    s.rocks=[];const old={x:body.x,y:body.y};
    const ctl=new World(cloneWithoutTimeStop(s));
    w.step(dt,{x:0,y:0});ctl.step(dt,{x:0,y:0});
    const normal=ctl.s.enemies.find(e=>e.id===body.id)!;
    const dist=(e:Enemy)=>Math.hypot(e.x-old.x,e.y-old.y);
    expect(dist(normal)).toBeGreaterThan(0);
    expect(dist(body)).toBeCloseTo(dist(normal)*.65);
    expect(body.cavernBoss?.clock??body.gardenBoss?.cool??body.castleLate?.t).toBe(
      normal.cavernBoss?.clock??normal.gardenBoss?.cool??normal.castleLate?.t);
  }
});
