import {describe,expect,it} from "vitest";
import {talents} from "../src/core/campaign";
import {chapterTalentPath,CHAPTER_ARMAMENT_TALENTS,CHAPTER_EXPEDITION_TALENTS,CHAPTER_GUARDIAN_TALENTS,
  chapterRerollQuotes,readChapterTalentRanks,type ChapterTalentRanks} from "../src/core/chapterForestTalents";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {readChapterProgress} from "../src/core/chapterProgress";
import {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES,supportsChapterForestPool,type ChapterId,type ChapterHero} from "../src/core/chapterRules";
import {chapterWeaponQuotes,buyChapterWeapon} from "../src/core/chapterUniversalShop";
import {spawn} from "../src/core/director";
import {addCandy,hitCrystals,tickEnvironment} from "../src/core/environment";
import {growthStats} from "../src/core/forestGrowth";
import {forestGrowth,universalCapacity} from "../src/core/forestGrowthState";
import {grantForestCard,receiveForgeLayers} from "../src/core/forestRewards";
import {gardenWorldTick,settleGardenBoss} from "../src/core/gardenWorld";
import {price} from "../src/core/market";
import {supportsForestCardInRun} from "../src/core/rulesets";
import {type Mode,type Run} from "../src/core/types";
import {newWave} from "../src/core/waves";
import {World} from "../src/core/world";
import {forestCharacter} from "../src/data/characters";
import {ENEMIES} from "../src/data/content";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";

const chapterLane="chapters-v2" as const, dt=1/60, stay={x:0,y:0};
const id=(n:number)=>n.toString(16).padStart(32,"0");
const progress=readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
  id:id(10+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3,
}))});
const full=readChapterTalentRanks(Object.fromEntries(
  [...CHAPTER_EXPEDITION_TALENTS,...CHAPTER_ARMAMENT_TALENTS,...CHAPTER_GUARDIAN_TALENTS].map(k=>[k,talents[k][1]])));
const start=(map:ChapterId,ranks:ChapterTalentRanks={},hero:ChapterHero="ranger",mode:Mode="standard")=>nextChapterSlot(
  {...emptyChapterSlot(),progress},0,{kind:"start",chapter:map,hero,mode,seed:31,id:id(999)},chapterLane,ranks);
const read=(r:unknown)=>decodeChapterRun(structuredClone(r),chapterLane);
const fresh=(map:ChapterId,ranks:ChapterTalentRanks={})=>new World(read(start(map,ranks).current));
const explorer={capital:1,bounty:1,study:5} as const;
const trophy={capital:1,bounty:1,interest:1,trophy:1} as const;

function bossWorld(map:ChapterId,ordinal:number,ranks:ChapterTalentRanks={}){
  const w=fresh(map,ranks),s=w.s;
  // Bounded production scheduler fixture: arrive at a particular actual boss wave.
  s.wave=newWave(ordinal*5,s.time);
  s.bossIndex=ordinal-1;
  w.step(dt,stay);
  expect(s.bossIndex).toBe(ordinal);
  return w;
}
function kill(w:World,e:Run["enemies"][number]){
  w.damage(e,1e9,"cross-constellation-test",false,w.s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
  expect(e.hp).toBeLessThanOrEqual(0);
  w["settleDeaths"]();
}

describe("four-chapter constellation launch matrix",()=>{
  for(const map of PRIVATE_CHAPTERS)it(map+" uses the same frozen constellation for all five heroes and both new modes",()=>{
    const restricted=["annihilation","duet","life_overflow","reflection","one_life"];
    for(const hero of PRIVATE_CHAPTER_HEROES)for(const mode of ["standard","endless"] as const){
      const previous=start(map,{},hero,mode),base=read(previous.current),box=start(map,full,hero,mode),s=read(box.current);
      const classWeapon=forestCharacter(hero)!.weapon,isForestSample=supportsChapterForestPool(map,hero);
      expect(base.journey?.ranks).toEqual({});expect(base.journey?.gold).toBe(150);expect(base.phase).toBe("playing");
      expect(base.player.weapons[classWeapon]).toBe(1);expect(universalCapacity(base)).toBe(3);
      expect(base.player.shield).toBe(0);expect(base.revival?.remaining).toBe(0);
      expect(s.journey?.ranks).toEqual(full);expect(s.journey?.gold).toBe(325);
      expect(s.player.maxHp-base.player.maxHp).toBeCloseTo(30,8);expect(s.player.shield).toBe(24);
      expect(s.revival?.remaining).toBe(1);expect(s.player.weapons[classWeapon]).toBe(2);expect(universalCapacity(s)).toBe(4);
      expect(s.chapterCardPool).toBe(isForestSample?CHAPTER_V2_CARD_POOL:undefined);
      expect(restricted.every(id=>supportsForestCardInRun(s,id)===isForestSample)).toBe(true);
      expect(growthStats(s)?.experienceMultiplier).toBeCloseTo(1.2);
      expect(s.phase).toBe("upgrade");expect(s.time).toBe(0);expect(s.choices.length).toBe(3);
      expect(forestGrowth(s)?.offers).toEqual({source:"talent",polarity:"positive",picks:1});
      expect(s.build?.draws.positive).toBe(0);expect(s.deck?.pending.positive).toBe(0);
      expect(chapterRerollQuotes(s,"draw").length).toBe(3);
      const w=new World(s),chosen=s.choices[0];expect(w.choose(chosen)).toBe(true);expect(w.choose(chosen)).toBe(false);
      expect(forestGrowth(s)?.offers).toBeUndefined();
      expect(price(s)).toBe(60);expect(price(s,classWeapon)).toBe(238);
      if(!s.player.upgrades.universal_smite)expect(grantForestCard(s,"universal_smite","positive")).toBe(true);
      const q=chapterWeaponQuotes(s).find(x=>x.id==="smite")!;
      expect(q.cost).toBe(153);expect(buyChapterWeapon(s,q)).toBe(true);
      const saved=nextChapterSlot(box,box.revision,{kind:"save",run:s},chapterLane);
      expect(read(saved.current).journey?.growth?.universals.smite?.tier).toBe(2);
      expect(()=>nextChapterSlot(saved,saved.revision,{kind:"save",run:read(box.current)},chapterLane)).toThrow();
      const fake=read(box.current);fake.time=1;
      expect(()=>read(fake)).toThrow(/星兆/);
      const hot=read(saved.current);hot.journey!.ranks={};
      expect(()=>nextChapterSlot(saved,saved.revision,{kind:"save",run:hot},chapterLane)).toThrow();
      expect(read(nextChapterSlot(previous,previous.revision,{kind:"save",run:base},chapterLane,full).current).journey?.ranks).toEqual({});
    }
    expect(chapterTalentPath(full,6210,"guardian").every(x=>x.state==="learned")).toBe(true);
  });

  it("does not pass a camp snapshot into the ordinary/older four-chapter lane",()=>{
    const pre={...emptyChapterSlot(),progress};
    for(const map of PRIVATE_CHAPTERS){
      const make={kind:"start" as const,chapter:map,hero:"ranger",seed:31,id:id(999),mode:"standard" as const};
      expect(nextChapterSlot(pre,0,make,"chapters",full)).toEqual(nextChapterSlot(pre,0,make,"chapters"));
    }
  });

  it("only awards Trophy after the unique scheduled reward; the Cave twin pair pays once",()=>{
    for(const map of PRIVATE_CHAPTERS){
      const payout=(ranks:ChapterTalentRanks)=>{
        const twin=map==="cavern", w=bossWorld(map,twin?3:1,ranks),s=w.s;
        const actors=s.enemies.filter(e=>e.bossOrdinal===(twin?3:1));
        const gold=s.journey!.gold;
        if(twin){
          expect(actors).toHaveLength(2);
          kill(w,actors[0]);expect(s.journey!.gold).toBe(gold);
        }else expect(actors).toHaveLength(1);
        const last=actors.at(-1)!;
        kill(w,last);
        expect(s.revival?.rewardedBoss).toBe(twin?3:1);
        expect(s.stats.bosses).toBe(1);
        const awarded=s.journey!.gold-gold;
        const duplicate=spawn(w,last.kind,last)!;
        duplicate.bossOrdinal=last.bossOrdinal;kill(w,duplicate);
        expect(s.journey!.gold-gold-awarded).toBe(130); // old base bounty, not a second Trophy
        return awarded;
      };
      const control={...trophy};delete (control as ChapterTalentRanks).trophy;
      expect(payout(control)).toBe(130);
      expect(payout(trophy)).toBe(180);
    }
  });

  it("precision raises normal criticals but not spell criticals or card hits in all four chapters",()=>{
    const base={power:1,rapid:1,crit:1,speed:1,haste:1} as const;
    const attempt=(map:ChapterId,marker:boolean,type:"attack"|"skill"|"card")=>{
      const w=fresh(map,marker?{...base,precision:5}:base);
      const s=w.s,e=spawn(w,"guard",{x:s.player.x+80,y:s.player.y})!;
      expect(receiveForgeLayers(s,"critical",10)).toBe(true);
      expect(grantForestCard(s,"spell_crit","positive")).toBe(true);
      const hp=e.hp,a=w.forestAttack(type);
      w.damage(e,10,"cross-crit-test",true,s.player,{kind:type==="card"?"proc":"hit",damageType:type,attackId:a.id});
      return hp-e.hp;
    };
    for(const map of PRIVATE_CHAPTERS){
      expect(attempt(map,true,"attack")).toBeGreaterThan(attempt(map,false,"attack"));
      expect(attempt(map,true,"skill")).toBe(attempt(map,false,"skill"));
      expect(attempt(map,true,"card")).toBe(attempt(map,false,"card"));
    }
  });
});

describe("chapter Scholar native XP entry points",()=>{
  it("credits the authored golden crystal and the ordinary blue sweet with only the snapshot multiplier",()=>{
    for(const leveled of [false,true]){
      const factor=leveled?1.2:1,ranks=leveled?explorer:{};
      const crystal=fresh("cavern",ranks),x=crystal.s.environment!.crystals.find(g=>g.type==="xp")!;
      expect(receiveForgeLayers(crystal.s,"experience",1)).toBe(true); // not reapplied to the authored reward
      expect(hitCrystals(crystal,x,0,1e6)).toBe(1);
      expect(crystal.s.player.xp).toBeCloseTo(24*factor);
      expect(hitCrystals(new World(read(crystal.s)),x,0,1e6)).toBe(0);
      const garden=fresh("garden",ranks), s=garden.s;
      expect(receiveForgeLayers(s,"experience",1)).toBe(true);
      expect(addCandy(s,s.player,"xp")).toBeDefined();tickEnvironment(garden,dt);
      expect(s.player.xp).toBeCloseTo(18*factor);
      const resumed=new World(read(s));tickEnvironment(resumed,dt);
      expect(resumed.s.player.xp).toBeCloseTo(18*factor);
    }
  });

  it("uses the same fixed +18 basis for a blue sweet genuinely picked up from Mimi",()=>{
    for(const leveled of [false,true]){
      const w=bossWorld("garden",1,leveled?explorer:{}),s=w.s,e=s.enemies.find(x=>x.kind==="mimi")!,g=e.gardenBoss!;
      if(g.kind!=="mimi")throw Error("expected live Mimi");
      g.drops.push({id:g.serial++,p:{x:s.player.x,y:s.player.y},kind:"blue",ttl:4});
      const baseline=s.player.xp;
      expect(gardenWorldTick(w,e,dt,spawn)).toBe(true);
      expect(s.player.xp-baseline).toBeCloseTo(18*(leveled?1.2:1));
      expect(g.drops[0]?.ttl).toBe(0); // collected now, removed at the next native tick
      const reopened=new World(read(s)),live=reopened.s.enemies.find(x=>x.id===e.id)!;
      gardenWorldTick(reopened,live,dt,spawn);
      expect(live.gardenBoss!.kind==="mimi"&&live.gardenBoss!.drops.length).toBe(0);
      expect(reopened.s.player.xp).toBeCloseTo(s.player.xp);
    }
  });

  it("stores raw swallowed XP and credits it once after same-version read, on burst or Boss defeat without changing its coins",()=>{
    for(const leveled of [false,true])for(const via of ["burst","death"] as const){
      const w=bossWorld("garden",2,leveled?explorer:{}), s=w.s, e=s.enemies.find(x=>x.kind==="pudding")!;
      const st=e.gardenBoss!;
      if(st.kind!=="pudding")throw Error("expected live Pudding");
      st.move="vacuum";st.stage="active";st.timer=1;st.dir={x:1,y:0};st.fullness=87;
      const ordinary=spawn(w,"crawler",{x:e.x+22,y:e.y},false)!;
      const raw=ENEMIES[ordinary.kind].xp,xp=s.player.xp,gold=s.journey!.gold;
      gardenWorldTick(w,e,dt,spawn);
      expect(st.swallowed).toContain(ordinary.id);expect(st.purse).toEqual({coins:4,xp:raw});
      w["settleDeaths"]();expect(s.player.xp).toBe(xp);expect(s.journey!.gold).toBe(gold);
      const reopen=new World(read(s)),boss=reopen.s.enemies.find(x=>x.id===e.id)!;
      const saved=boss.gardenBoss!;
      if(saved.kind!=="pudding")throw Error("expected saved Pudding");
      expect(saved.purse.xp).toBe(raw);
      if(via==="burst"){saved.timer=.001;gardenWorldTick(reopen,boss,dt,spawn);}
      else{boss.hp=0;settleGardenBoss(reopen.s,boss);}
      expect(reopen.s.player.xp-xp).toBeCloseTo(raw*(leveled?1.2:1));
      expect(reopen.s.journey!.gold-gold).toBe(4);
      expect(saved.purse).toEqual({coins:0,xp:0});
      const paid=reopen.s.player.xp;
      settleGardenBoss(reopen.s,boss);
      expect(reopen.s.player.xp).toBe(paid);expect(reopen.s.journey!.gold-gold).toBe(4);
    }
  });
});
