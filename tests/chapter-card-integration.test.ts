import {describe,expect,it} from "vitest";
import {createChapterRun,freshChapterProgress,readChapterProgress} from "../src/core/chapterProgress";
import {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {castleTollByOrdinal} from "../src/core/castleBells";
import {CASTLE_BELL_BALANCE} from "../src/data/castleBells";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {director,spawn} from "../src/core/director";
import {checkForestLevel} from "../src/core/forestProgression";
import {forestKillType} from "../src/core/forestCombatState";
import {forestGrowth} from "../src/core/forestGrowthState";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import type {Enemy,Run} from "../src/core/types";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";

const id=(n:number)=>n.toString(16).padStart(32,"0");
const idle={x:0,y:0};
const opened=()=>readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
  id:id(i+1000),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
}))});
function chapter(map:typeof PRIVATE_CHAPTERS[number],hero:typeof PRIVATE_CHAPTER_HEROES[number],seed=4027) {
  return new World(createChapterRun(opened(),map,hero,"standard",seed,id(seed)));
}
function quiet(s:Run) {
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;
  s.wave!.announced=true;s.wave!.status="active";
  for(const k of ["bow","blade","ember"] as const)s.player.weaponTimers[k]=600;
}
function strike(w:World,e:Enemy,kind:"attack"|"skill"|"card") {
  w.damage(e,1e8,"chapter-proof",false,w.s.player,{kind:kind==="card"?"proc":"hit",damageType:kind,attackId:w.s.nextId++});
  expect(e.hp).toBeLessThanOrEqual(0);
  expect(forestKillType(e)).toBe(kind);
}
function claim(w:World,id:string) {
  expect(grantForestCard(w.s,id,"positive")).toBe(true);
}

describe("private chapter card composition",()=>{
  it("an empty private archive draws a real cooldown card and reopens only its own slot",()=>{
    let observed=0;
    for(let seed=1;seed<=256;seed++){
      const old=emptyChapterSlot(), label=id(seed);
      const started=nextChapterSlot(old,0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed,id:label});
      const w=new World(decodeChapterRun(started.current!));
      placeDrop(w.s,w.s.player,"positive",1);
      w.step(1/60,idle);
      if(!w.s.choices.includes("echo_q"))continue;
      expect(w.choose("echo_q")).toBe(true);
      expect(w.cast(0,{x:w.s.player.x+100,y:w.s.player.y})).toBe(true);
      const saved=nextChapterSlot(started,1,{kind:"save",run:w.s});
      const committed=decodeChapterRun(JSON.parse(JSON.stringify(saved.current)));
      expect(committed).toMatchObject({recordId:label,player:{upgrades:{echo_q:1}}});
      expect(forestGrowth(committed)?.cooldownCards?.echoCasts).toBe(1);
      expect(started.current?.player.upgrades.echo_q).toBeUndefined();
      expect(()=>validateRun(committed)).toThrow();
      expect(()=>nextChapterSlot(saved,1,{kind:"save",run:w.s})).toThrow();
      expect(()=>nextChapterSlot(saved,2,{kind:"settle",run:w.s})).toThrow();
      observed=seed;break;
    }
    expect(observed).toBeGreaterThan(0);
    expect(freshChapterProgress().results).toEqual([]);
  });

  it("all five characters send exactly one confirmed Q and retain their native caster",()=>{
    for(const role of PRIVATE_CHAPTER_HEROES){
      const w=chapter("forest",role), s=w.s;
      claim(w,"echo_q");claim(w,"final_overture");
      const aim={x:s.player.x+100,y:s.player.y};
      expect(w.cast(7,aim)).toBe(false);
      expect(forestGrowth(s)?.cooldownCards?.echoCasts).toBe(0);
      expect(w.cast(0,aim)).toBe(true);
      expect(forestGrowth(s)?.qCasts).toBe(1);
      expect(forestGrowth(s)?.cooldownCards).toMatchObject({echoCasts:1,overtureCasts:1});
      expect(decodeChapterRun(JSON.parse(JSON.stringify(s))).forestedCombat?.character).toBe(role);
    }
  });

  it("Castle consumes one mana-tide-adjusted cooldown, including the exact E/R overlap",()=>{
    const seed=Array.from({length:256},(_,i)=>i+1).find(n=>castleTollByOrdinal(n,1)?.kind==="manaTide")!;
    expect(seed).toBeGreaterThan(0);
    const toll=castleTollByOrdinal(seed,1)!;
    const w=chapter("castle","ranger",seed),s=w.s,tick=.04;
    quiet(s);
    s.time=toll.at-.02;
    s.environment!.castleBell!.elapsed=s.time;
    claim(w,"extreme_focus");
    s.player.cooldowns=[2,.038,3];
    w.step(tick,idle);
    const effective=tick+.02*(CASTLE_BELL_BALANCE.manaTideRate-1);
    expect(s.player.cooldowns[0]).toBeCloseTo(2-effective-.038,10);
    expect(s.player.cooldowns[1]).toBe(0);
    expect(s.player.cooldowns[2]).toBeCloseTo(3-effective,10);
    expect(s.environment!.castleBell!.elapsed).toBeCloseTo(toll.at+.02,10);
    expect(decodeChapterRun(s).player.cooldowns).toEqual(s.player.cooldowns);
  });

  it("a mirror encounter settles once, and its final real lethal source determines Hunter credit",()=>{
    for(const finishing of ["skill","card"] as const){
      const w=chapter("cavern","warrior"),s=w.s;
      claim(w,"ultimate_hunter");
      s.wave=newWave(15,s.time);s.bossIndex=2;director(w,1/60);
      const twin=s.enemies.find(e=>e.kind==="narlie")!, other=s.enemies.find(e=>e.kind==="noya")!;
      expect(twin.cavernTwin?.partner).toBe(other.id);
      expect(other.cavernTwin?.partner).toBe(twin.id);
      quiet(s);
      const fake=structuredClone(s);
      Object.assign(fake.enemies.find(e=>e.id===other.id)!,{forestDeathKind:"attack"});
      expect(()=>decodeChapterRun(fake)).toThrow();
      strike(w,twin,"attack");w.step(1/60,idle);
      expect(s.stats.bosses).toBe(0);expect(s.revival?.earned).toBe(0);
      strike(w,other,finishing);w.step(1/60,idle);
      expect(s.stats.bosses).toBe(1);expect(s.revival?.earned).toBe(1);
      expect(s.journey?.bossMask).toBe(4);
      expect(forestGrowth(s)?.cooldownCards?.hunterBosses).toBe(finishing==="skill"?1:0);
      expect(Object.hasOwn(other,"forestDeathKind")).toBe(false);
      expect(decodeChapterRun(JSON.parse(JSON.stringify(s))).revival?.earned).toBe(1);
    }
  });

  it("keeps unverified R cancellation out of experimental offers and saves, not out of released heroes",()=>{
    for(const role of PRIVATE_CHAPTER_HEROES){
      const s=chapter("forest",role).s, supported=role==="ranger"||role==="warrior";
      expect(eligibleForest(s,"positive").some(c=>c.id==="soul_return")).toBe(supported);
      expect(grantForestCard(s,"soul_return","positive")).toBe(supported);
      if(!supported)s.player.upgrades.soul_return=1;
      if(supported)expect(decodeChapterRun(s).player.upgrades.soul_return).toBe(1);
      else expect(()=>decodeChapterRun(s)).toThrow();
    }
    const old=begin(createRun("standard","ranger",10),DEFAULT_PROFILE);
    expect(grantForestCard(old,"soul_return","positive")).toBe(false);
    const sample=begin(createRun("standard","ranger",10,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE);
    expect(grantForestCard(sample,"soul_return","positive")).toBe(true);
    expect(validateRun(sample).player.upgrades.soul_return).toBe(1);
  });
});

describe("chapter-native motion and hit hooks retain their own boundaries",()=>{
  it("the real painted cage clips a dash damage trace before the clamp, without suppressing an inside target",()=>{
    const w=chapter("castle","ranger"),s=w.s;
    claim(w,"star_dash");
    s.wave=newWave(5,s.time);director(w,1/60);
    quiet(s);w.step(1/60,idle);
    const painter=s.enemies.find(e=>e.kind==="eina")!;
    if(painter.castleBoss?.kind!=="eina")throw Error("no native painter");
    painter.castleBoss.cool=0;painter.castleBoss.cycle=3;quiet(s);
    for(let i=0;i<200&&!s.castleTrap;i++)w.step(1/60,idle);
    const trap=s.castleTrap!;
    expect(trap).toMatchObject({owner:painter.id,half:109});
    expect(trap.center.x+160).toBeLessThan(3580);
    const wall=trap.center.x+trap.half-16;
    // Dedicated close approach fixture, not a modified delivery position.
    s.player.x=wall-3;s.player.y=trap.center.y+4;
    const inside=spawn(w,"crawler",{x:wall-5,y:s.player.y+20})!,
      outside=spawn(w,"crawler",{x:wall+34,y:s.player.y})!;
    for(const target of [inside,outside]){target.hp=target.maxHp=1e4;target.freeze=10;}
    w.step(.04,{x:1,y:0,dash:true});
    expect(s.player.x).toBeLessThanOrEqual(wall+1e-9);
    expect(inside.hp).toBeLessThan(1e4);
    expect(outside.hp).toBe(1e4);
    expect(s.stats.bySource.star_dash).toBeGreaterThan(0);
    expect(forestGrowth(s)?.mobilityCards?.starHits).toContain(inside.id);
    expect(forestGrowth(s)?.mobilityCards?.starHits).not.toContain(outside.id);
  });

  it("the three extra heroes double only a real ordinary weapon clock after the twentieth action",()=>{
    for(const [role,weapon] of [["forest-luna","ember"],["forest-meilu","blade"],["forest-feiye","ember"]] as const){
      const w=chapter("forest",role),s=w.s;claim(w,"barrage");quiet(s);
      const target=spawn(w,"crawler",{x:s.player.x+95,y:s.player.y})!;
      target.hp=target.maxHp=1e6;target.freeze=20;
      for(let i=0;i<19;i++){
        s.player.weaponTimers[weapon]=0;
        w.step(1/60,idle);
      }
      expect(forestGrowth(s)?.attackCards).toMatchObject({barrageCount:19});
      expect(forestGrowth(s)?.attackCards?.barrageUntil).toBeUndefined();
      s.player.weaponTimers[weapon]=0;
      w.step(1/60,idle);
      const active=forestGrowth(s)?.attackCards;
      expect(active).toMatchObject({barrageCount:0,barrageFrom:s.time,barrageUntil:s.time+2});
      s.player.weaponTimers[weapon]=.9;
      s.player.cooldowns[0]=2;
      w.step(.04,idle);
      expect(s.player.weaponTimers[weapon]).toBeCloseTo(.82,10);
      expect(s.player.cooldowns[0]).toBeCloseTo(1.96,10);
      expect(decodeChapterRun(JSON.parse(JSON.stringify(s))).journey?.growth?.attackCards).toEqual(active);
    }
  });

  it("count an actual Castle shield contact once, exclude a prop and an impossible legacy packet",()=>{
    const w=chapter("castle","ranger"),s=w.s;
    s.player.xp=2000;checkForestLevel(s);
    while(s.phase==="upgrade")expect(w.choose(s.choices.find(id=>id!=="focus_stars")??s.choices[0])).toBe(true);
    claim(w,"focus_stars");
    s.wave=newWave(15,s.time);s.bossIndex=2;director(w,1/60);
    const mia=s.enemies.find(e=>e.kind==="mia")!;
    if(mia.castleLate?.kind!=="mia")throw Error("no native Mia");
    mia.castleLate.shield=120;
    const p=s.player,hp=mia.hp,oldShield=mia.castleLate.shield;
    w.damage(mia,8,"bow",false,p,{kind:"hit",damageType:"attack",attackId:s.nextId++});
    expect(mia.hp).toBe(hp);
    expect(mia.castleLate.shield).toBeLessThan(oldShield);
    expect(forestGrowth(s)?.focusStreak).toEqual({target:mia.id,contacts:1});
    const prop=spawn(w,"crawler",{x:p.x+30,y:p.y})!;
    // Give the test target the exact distinct lane prop tag (not a forest target).
    prop.castleProp={owner:mia.id,local:999};
    w.damage(prop,1,"bow",false,p,{kind:"hit",damageType:"attack",attackId:s.nextId++});
    expect(forestGrowth(s)?.focusStreak).toEqual({target:mia.id,contacts:1});
    s.enemies=s.enemies.filter(e=>e!==prop);
    expect(decodeChapterRun(s).journey?.growth?.focusStreak).toEqual({target:mia.id,contacts:1});
    const mismatch=structuredClone(s);
    mismatch.player.upgrades.taboo_chant=1;
    mismatch.journey!.growth!.tabooChant={stage:"second",normal:30,started:0};
    expect(()=>decodeChapterRun(mismatch)).toThrow();
  });

  it("Garden timer hazards cannot refund a real dash, but the next true projectile can",()=>{
    const w=chapter("garden","ranger"),s=w.s,p=s.player;
    claim(w,"perfect_dodge");quiet(s);p.invincible=0;
    w.step(1/60,{x:1,y:0,dash:true});
    const before=p.hp;
    s.gardenPlayer={poison:3,poisonTick:.007,bomb:.008,inertia:0,dx:0,dy:0};
    w.step(1/60,idle);
    expect(s.gardenPlayer.bomb).toBe(0);
    expect(p.hp).toBe(before);
    expect(p.dashCd).toBeGreaterThan(2);
    expect(forestGrowth(s)?.mobilityCards?.dodgeWindow?.used).toBe(false);
    expect(w.shoot({x:p.x+13,y:p.y},{x:-1,y:0},30,"enemy","dash-proof",true,{vx:-150,vy:0})).toBe(true);
    w.step(1/60,idle);
    expect(p.dashCd).toBe(0);
    expect(forestGrowth(s)?.mobilityCards?.dodgeWindow?.used).toBe(true);
    expect(decodeChapterRun(s).player.hp).toBe(before);
  });
});
