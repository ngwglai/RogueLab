import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {createChapterRun,readChapterProgress,type ChapterResult} from "../src/core/chapterProgress";
import {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES,supportsChapterForestPool} from "../src/core/chapterRules";
import {grantForestCard} from "../src/core/forestRewards";
import {FOREST_CARDS} from "../src/data/cards/starlight";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {supportsForestCardInRun} from "../src/core/rulesets";
import {eligibleForest,implementedForestCard} from "../src/core/forestCards";
import {forestProjectile,forestCombat} from "../src/core/forestCombatState";
import {forestMirrorRoll} from "../src/core/forestMirrorCard";
import {director,spawn} from "../src/core/director";
import {newWave} from "../src/core/waves";
import {decodeChapterRun as readRun,decodeChapterSlot as readSlot,emptyChapterSlot,
  nextChapterSlot as transact,type ChapterSlot} from "../src/services/expeditionStorage";
import {decodeCavernQa} from "../src/services/cavernQaStorage";
import {validateRun} from "../src/services/storage";
import type {Bullet,Run} from "../src/core/types";

const lane="chapters-v2" as const;
const decodeChapterRun=(value:unknown)=>readRun(value,lane);
const decodeChapterSlot=(value:unknown)=>readSlot(value,lane);
const nextChapterSlot=(slot:ChapterSlot,version:number,command:Parameters<typeof transact>[2])=>transact(slot,version,command,lane);
const ids=["life_overflow","reflection","one_life","annihilation","duet"] as const;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const idle={x:0,y:0},dt=.05;
const slots=()=>readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((chapter,i):ChapterResult=>({
  id:id(i+1000),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
}))});
const start=(seed:number,hero:"ranger"|"warrior")=>nextChapterSlot(emptyChapterSlot(),0,
  {kind:"start",chapter:"forest",hero,mode:"standard",seed,id:id(10+seed),cardPool:CHAPTER_V2_CARD_POOL});
function loaded(slot:ChapterSlot){
  return new World(decodeChapterRun(slot.current!));
}
function checkpoint(slot:ChapterSlot,world:World){
  const next=nextChapterSlot(slot,slot.revision,{kind:"save",run:world.s});
  return decodeChapterSlot(JSON.parse(JSON.stringify(next)));
}
function quiet(w:World){
  const s=w.s;
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;
  s.wave!.status="active";s.wave!.announced=true;
  s.player.weaponTimers.bow=s.player.weaponTimers.blade=1000;
}
function tick(w:World,n:number){for(let i=0;i<n;i++)w.step(dt,idle);}
function until(w:World,phase:Run["phase"]){
  for(let i=0;i<70&&w.s.phase===phase;i++)w.advancePresentation(.1);
}
function give(w:World,id:string){expect(grantForestCard(w.s,id,"positive")).toBe(true);}
function incoming(w:World,options:Partial<Bullet>={}){
  const p=w.s.player;
  expect(w.shoot({x:p.x+32,y:p.y},{x:-1,y:0},20,"enemy","crawler",true,options)).toBe(true);
  return w.s.bullets.at(-1)!;
}
const seed=Array.from({length:100},(_,i)=>i+1).find(n=>forestMirrorRoll(n,1))!;

describe("Forest v2 edition and the five admitted catalogue additions",()=>{
  it("admits only the explicit two Forest roles in both genuine modes, retaining the old catalogue everywhere else",()=>{
    for(const mode of ["standard","endless"] as const){
      for(const [m,map] of PRIVATE_CHAPTERS.entries())for(const [r,role] of PRIVATE_CHAPTER_HEROES.entries()){
        const progress=slots(), seed=4101+m*10+r, record=id(20+m*10+r);
        const ordinaryChapter=createChapterRun(progress,map,role,mode,seed,record);
        const allowed=map==="forest"&&(role==="ranger"||role==="warrior");
        expect(supportsChapterForestPool(map,role)).toBe(allowed);
        if(!allowed)expect(()=>createChapterRun(progress,map,role,mode,seed,record,undefined,CHAPTER_V2_CARD_POOL)).toThrow();
        const active=allowed
          ? createChapterRun(progress,map,role,mode,seed,record,undefined,CHAPTER_V2_CARD_POOL)
          : ordinaryChapter;
        const count=(s:Run)=>[...FOREST_CARDS.keys()].filter(id=>implementedForestCard(id)&&supportsForestCardInRun(s,id)).length;
        const baseline=role==="ranger"||role==="warrior"?98:96;
        expect(count(ordinaryChapter)).toBe(baseline);
        expect(count(active)).toBe(baseline+(allowed?5:0));
        for(const key of ids){
          expect(eligibleForest(ordinaryChapter,"positive").some(c=>c.id===key)).toBe(false);
          expect(eligibleForest(active,"positive").some(c=>c.id===key)).toBe(allowed);
          const candidate=structuredClone(active);
          expect(grantForestCard(candidate,key,"positive")).toBe(allowed);
          if(allowed)expect(decodeChapterRun(candidate).player.upgrades[key]).toBe(1);
          else {
            candidate.player.upgrades[key]=1;
            expect(()=>decodeChapterRun(candidate)).toThrow();
          }
        }
        expect(decodeChapterRun(active).forestedCombat?.character).toBe(role);
        expect(readRun(ordinaryChapter).chapterCardPool).toBeUndefined();
        if(allowed)expect(()=>readRun(active)).toThrow();
      }
    }
  });

  it("cannot widen a started old run, remove the marked epoch, or export it to other save lanes",()=>{
    const old=transact(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",seed:19,mode:"standard",id:id(1)});
    expect(old.current?.chapterCardPool).toBeUndefined();
    const marked=structuredClone(old.current!);marked.chapterCardPool=CHAPTER_V2_CARD_POOL;
    expect(()=>nextChapterSlot(old,old.revision,{kind:"save",run:marked})).toThrow();
    const own=start(75,"ranger"),missing=structuredClone(own.current!);delete missing.chapterCardPool;
    expect(()=>nextChapterSlot(own,own.revision,{kind:"save",run:missing})).toThrow();
    expect(()=>transact(own,own.revision,{kind:"save",run:own.current!})).toThrow();
    expect(()=>readSlot({...old,backup:own.current})).toThrow();
    for(const prior of ["forest-life-c22-v1","forest-annihilation-c23a-v1","forest-duet-c23b-v1"]){
      const foreign={...own.current!,chapterCardPool:prior};
      expect(()=>decodeChapterRun(foreign)).toThrow();
    }
    expect(()=>validateRun(own.current!)).toThrow();
    expect(()=>decodeCavernQa(own.current!)).toThrow();
    expect(()=>decodeChapterSlot(old)).toThrow();
    expect(readSlot(old)).toEqual(old);
  });

  it("keeps paid HP, E reserve and separate overflow ownership through actual JSON save and restore",()=>{
    const started=start(706,"warrior"),w=loaded(started),p=w.s.player;
    give(w,"life_overflow");quiet(w);tick(w,22);
    w.heal(190);
    expect(w.s.journey?.growth?.overflowShield).toBeCloseTo(190+22*dt*p.regen,7);
    const armBefore=w.s.journey!.growth!.overflowShield!;
    expect(w.cast(1,{x:p.x+100,y:p.y})).toBe(true);
    const eGuard=forestCombat(w.s)!.guardRemaining;
    expect(eGuard).toBeGreaterThan(0);
    const save=checkpoint(started,w);
    expect(started.current?.journey?.growth?.overflowShield).toBeUndefined();
    expect(()=>validateRun(save.current!)).toThrow();
    expect(()=>decodeCavernQa(save.current!)).toThrow();
    const restored=loaded(save);
    restored.chapterFeedback=new Set();
    expect(restored.s.player.shield).toBeCloseTo(eGuard+armBefore,7);
    restored.hurt((eGuard+30)/(1-restored.forestNumbers().reduction));
    expect(forestCombat(restored.s)!.guardRemaining).toBe(0);
    expect(restored.s.player.hp).toBe(restored.s.player.maxHp);
    expect(restored.s.journey!.growth!.overflowShield).toBeCloseTo(armBefore-30,7);
    expect(restored.chapterFeedback.has("hurt")).toBe(false); // no actual HP loss for D8
    restored.s.player.invincible=0;
    restored.hurt((restored.s.player.shield+20)/(1-restored.forestNumbers().reduction));
    expect(restored.s.player.hp).toBeLessThan(restored.s.player.maxHp);
    expect(restored.chapterFeedback.has("hurt")).toBe(true);
    const changed=checkpoint(save,restored);
    const invalid=structuredClone(changed.current!);
    invalid.journey!.growth!.overflowShield=invalid.player.shield+40;
    expect(()=>decodeChapterRun(invalid)).toThrow();
    expect(()=>nextChapterSlot(changed,save.revision,{kind:"save",run:restored.s})).toThrow();
  });

  it("restores the same mid-flight reflected entity once, rejecting re-reflection and foreign or inflated receipts",()=>{
    const started=start(seed,"ranger"),w=loaded(started);give(w,"reflection");quiet(w);tick(w,22);
    const p=w.s.player,e=spawn(w,"crawler",{x:p.x+145,y:p.y})!;
    e.hp=e.maxHp=600;e.speed=0;
    w.chapterFeedback=new Set();
    const bullet=incoming(w,{status:"slow",motion:{owner:e.id,wait:0,bounces:0,track:0,turn:0}});
    w.step(dt,idle);
    expect(w.chapterFeedback.has("hurt")).toBe(false);
    expect(w.chapterFeedback.has("attackBow")).toBe(false);
    const legit=checkpoint(started,w),restored=loaded(legit);
    expect(restored.s.bullets[0].id).toBe(bullet.id);
    expect(forestProjectile(restored.s.bullets[0])?.mirror).toEqual({ordinal:1,originalDamage:20});
    expect(restored.s.bullets[0].status).toBeUndefined();
    expect(restored.s.journey?.growth?.mirrorContacts).toBe(1);
    const wrong=structuredClone(legit.current!);
    wrong.environment!.mapId="cavern";
    expect(()=>decodeChapterRun(wrong)).toThrow();
    const inflated=structuredClone(legit.current!);inflated.bullets[0].damage++;
    expect(()=>decodeChapterRun(inflated)).toThrow();
    tick(restored,17);
    expect(restored.s.stats.bySource.reflection).toBe(60);
    expect(restored.s.journey?.growth?.mirrorContacts).toBe(1);
    expect(restored.s.player.hp).toBe(p.hp);
    expect(loaded(checkpoint(legit,restored)).s.bullets).toHaveLength(0);

    const already=loaded(started);give(already,"reflection");quiet(already);tick(already,22);
    const h=already.s.player.hp;incoming(already,{reflected:true,source:"mirror"});
    tick(already,1);expect(already.s.player.hp).toBeLessThan(h);
    expect(already.s.journey?.growth?.mirrorContacts).toBe(0);
  });

  for(const soul of [false,true])it(`uses only the recorded ${soul?"full":"half"} reserve through actual boss-earned revival and reopening`,()=>{
    let slot=start(641,"warrior");let w=loaded(slot);let s=w.s;
    s.wave=newWave(5,s.time);director(w,1/60);
    const boss=s.enemies.find(e=>e.bossOrdinal===1)!;
    expect(boss.kind).toBe("warden");
    quiet(w);w.damage(boss,1e8,"test-native",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
    w.step(dt,idle);
    while(s.phase==="upgrade")expect(w.choose(s.choices.find(key=>!ids.includes(key as typeof ids[number])&&key!=="soul_return"&&key!=="immortal")??s.choices[0])).toBe(true);
    expect(s.player.upgrades.immortal).toBeUndefined(); // This arm isolates revival, not the damage-cap card.
    expect(s.revival).toMatchObject({remaining:1,earned:1,used:0});
    give(w,"one_life");if(soul)give(w,"soul_return");
    expect(s.player.hp).toBe(1);
    const basis=s.journey!.growth!.oneLifeShield!.basis,cap=basis*3;
    tick(w,22);s.player.invincible=0;w.hurt(1e8);expect(s.phase).toBe("dying");
    expect(s.player.shield).toBe(0);expect(s.player.hp).toBe(0);
    slot=checkpoint(slot,w);w=loaded(slot);s=w.s;
    until(w,"dying");expect(s.phase).toBe("revive");
    expect(w.revive()).toBe(true);expect(w.revive()).toBe(false);
    slot=checkpoint(slot,w);w=loaded(slot);s=w.s;
    expect(s.revival).toMatchObject({remaining:0,earned:1,used:1,deaths:1});
    until(w,"reviving");expect(s.phase).toBe("playing");
    expect(s.player.hp).toBe(1);
    expect(s.player.shield).toBe(cap*(soul?1:.5));
    expect(loaded(checkpoint(slot,w)).s.journey?.growth?.oneLifeShield)
      .toEqual({basis,balance:cap*(soul?1:.5)});
    expect(s.revival?.used).toBe(1);
  });
});
