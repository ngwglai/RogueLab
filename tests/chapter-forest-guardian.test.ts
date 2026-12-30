import {describe,expect,it} from "vitest";
import {rating,talents} from "../src/core/campaign";
import {
  CHAPTER_ARMAMENT_TALENTS, CHAPTER_CONSTELLATION_MAX_SPEND, CHAPTER_EXPEDITION_TALENTS,
  CHAPTER_GUARDIAN_MAX_SPEND, CHAPTER_GUARDIAN_TALENTS, CHAPTER_REWRITE_COST,
  chapterTalentPath, chapterTalentSpend, readChapterTalentRanks, trainChapterTalent, type ChapterTalentRanks,
} from "../src/core/chapterForestTalents";
import {createChapterRun,readChapterProgress} from "../src/core/chapterProgress";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {eligibleForest} from "../src/core/forestCards";
import {activeUniversalWeapons,universalCapacity} from "../src/core/forestGrowthState";
import {grantForestCard} from "../src/core/forestRewards";
import {earn,forge,price} from "../src/core/market";
import type {Run} from "../src/core/types";
import {World} from "../src/core/world";
import {FOREST_WEAPONS,universalIds} from "../src/data/cards/starlight";
import {forestCharacter} from "../src/data/characters";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";

const lane="chapters-v2" as const, dt=1/60, stay={x:0,y:0};
const clone=structuredClone, id=(n:number)=>n.toString(16).padStart(32,"0");
const shieldRank={renew:1,body:1,shield:3,aegis:1} as const;
const guardian={renew:5,body:5,shield:3,aegis:1,breath:1,rescue:1,arsenalSlots:1} as const;
const start=(ranks:ChapterTalentRanks={},hero="ranger",seed=31)=>nextChapterSlot(emptyChapterSlot(),0,
  {kind:"start",chapter:"forest",mode:"standard",hero,seed,id:id(seed)},lane,ranks);
const decode=(s:Run)=>decodeChapterRun(clone(s),lane);

describe("four-chapter Forest Guardian",()=>{
  it("trains only the seven documented Guardian nodes, and all 27 ranks total 79 steps/6210 dust",()=>{
    expect(CHAPTER_GUARDIAN_TALENTS).toEqual(["renew","body","shield","aegis","breath","rescue","arsenalSlots"]);
    expect(chapterTalentPath({},1455,"guardian").map(x=>[x.key,x.branch,x.previous,x.max,x.fee])).toEqual([
      ["renew","主干",undefined,5,30],["body","主干","复苏",5,30],
      ["shield","左支","强健",3,30],["aegis","左支","月幕",1,180],
      ["breath","左支","晨盾",1,180],["rescue","左支","调息",1,180],["arsenalSlots","右支","强健",1,180],
    ]);
    expect(trainChapterTalent({renew:1,body:1},240,"arsenalSlots")).toEqual({renew:1,body:1,arsenalSlots:1});
    expect(()=>trainChapterTalent({renew:1,body:1},239,"arsenalSlots")).toThrow(/星尘不足/);
    expect(()=>trainChapterTalent({renew:1,body:5},1455,"breath")).toThrow();
    for(const bad of [{renew:1,body:1,shield:4},{renew:1,body:1,rescue:1},{renew:1,arsenalSlots:1},
      {renew:1,body:1,arsenalSlots:2},{renew:1,body:1,affinity:1}])expect(()=>readChapterTalentRanks(bad)).toThrow();
    const all=[...CHAPTER_EXPEDITION_TALENTS,...CHAPTER_ARMAMENT_TALENTS,...CHAPTER_GUARDIAN_TALENTS];
    expect(new Set(all).size).toBe(27);
    let ranks:ChapterTalentRanks={}, steps=0;
    const staminaFees:number[]=[];
    for(const key of all)for(let i=0;i<talents[key][1];i++){
      const before=chapterTalentSpend(ranks);ranks=trainChapterTalent(ranks,6210,key);steps++;
      if(key==="shield")staminaFees.push(chapterTalentSpend(ranks)-before);
    }
    expect(staminaFees).toEqual([30,45,60]);
    expect(steps).toBe(79);
    expect(CHAPTER_GUARDIAN_MAX_SPEND).toBe(1455);
    expect(CHAPTER_CONSTELLATION_MAX_SPEND).toBe(6210);
    expect(chapterTalentSpend(ranks)).toBe(6210);
    expect(chapterTalentSpend(guardian)).toBe(1455);
    expect(CHAPTER_REWRITE_COST).toBe(480);
    expect(chapterTalentPath(ranks,6210,"guardian").every(x=>x.state==="learned"&&x.fee===0)).toBe(true);
  });

  it("grants actual max HP, shield and one spark in new chapters, and heals through the real World",()=>{
    for(const hero of PRIVATE_CHAPTER_HEROES){
      const control=decode(start({},hero).current!), ready=decode(start(guardian,hero).current!);
      expect(ready.journey?.ranks).toEqual(guardian);
      expect(ready.player.maxHp-control.player.maxHp).toBeCloseTo(30,8);
      expect(ready.player.hp).toBe(ready.player.maxHp);expect(ready.player.shield).toBe(24);
      expect(ready.revival).toMatchObject({remaining:1,earned:1,used:0,deaths:0,rewardedBoss:0});
      expect(ready.stats.healed).toBe(0);
      const observed=[{}, {renew:5,body:5}].map(ranks=>{
        const w=new World(decode(start(ranks,hero).current!)), p=w.s.player;
        for(let i=0;i<62;i++)w.step(dt,stay);
        w.hurt(90);const before=p.hp, healed=w.s.stats.healed;
        expect(before).toBeLessThan(p.maxHp);
        for(let i=0;i<60;i++)w.step(dt,stay);
        expect(p.hp-before).toBeCloseTo(w.s.stats.healed-healed,8);
        return p.hp-before;
      });
      expect(observed[1]-observed[0]).toBeCloseTo(.40,8);
    }
    const progress=readChapterProgress({version:1,results:["forest","cavern","garden"].map((chapter,i)=>({
      id:id(i+140),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
    }))});
    for(const chapter of ["cavern","garden","castle"]){
      const a=createChapterRun(progress,chapter,"ranger","standard",4,id(1400),undefined,undefined,guardian);
      const b=createChapterRun(progress,chapter,"ranger","standard",4,id(1400));
      expect(a.journey?.ranks).toEqual(guardian);
      expect(a.player.maxHp-b.player.maxHp).toBeCloseTo(30,8);
      expect(a.player.shield).toBe(24);expect(a.revival?.remaining).toBe(1);
      expect(b.journey?.ranks).toEqual({});
    }
  });

  it("fills shield exactly once at a native wave boundary, never caps other existing shields or refills on read",()=>{
    const observe=(shield:number,ranks:ChapterTalentRanks=shieldRank)=>{
      let box=start(ranks),s=decode(box.current!);
      s.time=s.wave!.duration-dt/2; // isolated, valid W1 scheduler boundary; no wave/RNG override in World
      s.player.shield=shield;
      box=nextChapterSlot(box,box.revision,{kind:"save",run:s},lane);
      const w=new World(decode(box.current!));
      w.step(dt,stay);
      expect(w.s.wave?.number).toBe(2);
      const once=w.s.player.shield;
      box=nextChapterSlot(box,box.revision,{kind:"save",run:w.s},lane);
      const restored=new World(decode(box.current!));
      restored.step(dt,stay);
      expect(restored.s.player.shield).toBe(once);
      return once;
    };
    expect([observe(24),observe(37),observe(52),observe(0,{renew:1,body:1,shield:1}),observe(24,{})])
      .toEqual([36,40,52,4,24]);
  });

  it("heals on successful paid purchases 5 and 10 through the real shop; free gifts, chest and rejected purchase do not count",()=>{
    let box=start(guardian),s=decode(box.current!);
    const j=()=>s.journey!;
    // Register fixture gold through the production economy; these synthetic kill credits are not a playthrough.
    for(let i=0;i<120;i++)earn(s,false,true);
    const pick=()=>j().offers.findIndex(o=>o.id!=="vitality");
    s.player.hp=80;
    for(let i=1;i<=4;i++){
      const old=s.stats.healed;
      expect(forge(s,pick())).toBe(true);expect(j().rolls).toBe(i);expect(s.stats.healed).toBe(old);
    }
    const fee=price(s), coins=j().gold, offers=clone(j().offers);
    const paired=clone(s);delete paired.journey!.ranks.breath;delete paired.journey!.ranks.rescue;
    expect(grantForestCard(s,"silver_chest","positive")).toBe(true);
    expect(grantForestCard(paired,"silver_chest","positive")).toBe(true);
    expect(j().rolls).toBe(4);expect(j().gold).toBe(coins);expect(price(s)).toBe(fee);
    expect(j().offers).toEqual(offers);
    expect(s.stats.healed).toBe(paired.stats.healed); // intrinsic vitality, if any, isn't Breath
    const gold=j().gold;j().gold=fee-1;
    const rejected=clone(s);
    expect(forge(s,pick())).toBe(false);expect(forge(s,-1)).toBe(false);expect(s).toEqual(rejected);
    j().gold=gold;
    box=nextChapterSlot(box,box.revision,{kind:"save",run:s},lane);s=decode(box.current!);
    const fifthHp=s.player.hp,fifthHealed=s.stats.healed;
    expect(forge(s,pick())).toBe(true);
    expect(j().rolls).toBe(5);expect(s.player.hp-fifthHp).toBeCloseTo(s.player.maxHp*.1,8);
    expect(s.stats.healed-fifthHealed).toBeCloseTo(s.player.maxHp*.1,8);
    box=nextChapterSlot(box,box.revision,{kind:"save",run:s},lane);
    s=decode(box.current!);expect(s.stats.healed-fifthHealed).toBeCloseTo(s.player.maxHp*.1,8);
    for(let i=6;i<=10;i++){
      const before=s.stats.healed;expect(forge(s,pick())).toBe(true);expect(j().rolls).toBe(i);
      expect(s.stats.healed-before).toBeCloseTo(i===10?s.player.maxHp*.1:0,8);
    }
  });

  it("keeps the opening spark across read, debits it once on real revival, and never erases the death star penalty",()=>{
    let box=start(guardian),w=new World(decode(box.current!));
    for(let i=0;i<62;i++)w.step(dt,stay);
    w.hurt(1e9);expect(w.s.phase).toBe("dying");
    expect(w.s.revival).toMatchObject({earned:1,remaining:1,used:0,deaths:1});
    box=nextChapterSlot(box,box.revision,{kind:"save",run:w.s},lane);w=new World(decode(box.current!));
    for(let i=0;i<400&&w.s.phase==="dying";i++)w.advancePresentation(dt);
    expect(w.s.phase).toBe("revive");
    expect(w.revive()).toBe(true);expect(w.revive()).toBe(false);
    expect(w.s.revival).toMatchObject({earned:1,remaining:0,used:1,deaths:1});
    box=nextChapterSlot(box,box.revision,{kind:"save",run:w.s},lane);w=new World(decode(box.current!));
    expect(w.revive()).toBe(false);
    for(let i=0;i<400&&w.s.phase==="reviving";i++)w.advancePresentation(dt);
    expect(w.s.phase).toBe("playing");expect(w.s.player.hp).toBeCloseTo(w.s.player.maxHp/2,8);
    expect(w.s.player.invincible).toBe(3);
    expect(w.s.revival).toMatchObject({earned:1,remaining:0,used:1,deaths:1,rewardedBoss:0});
    // Existing rating consumer is given the observed revival state, not a fabricated settlement.
    expect(rating({...w.s,phase:"victory",stats:{...w.s.stats,bosses:4}})).toBe(2);
    expect(rating({...w.s,phase:"victory",mode:"endless"})).toBe(0);
  });

  it("adds capacity, never equipment: exact four/five actual universals survive read, out-of-cap options are refused",()=>{
    const cards=universalIds.map(id=>FOREST_WEAPONS[id].card);
    const available=(s:Run)=>eligibleForest(s,"positive").filter(x=>x.universal).length;
    const basic=decode(start().current!), upgraded=decode(start({renew:1,body:1,arsenalSlots:1}).current!);
    expect(universalCapacity(basic)).toBe(3);expect(universalCapacity(upgraded)).toBe(4);
    expect(upgraded.player.weapons).toEqual({[forestCharacter(upgraded.character)!.weapon]:1});
    expect(activeUniversalWeapons(upgraded)).toEqual([]);
    for(const id of cards.slice(0,3)){expect(grantForestCard(basic,id,"positive")).toBe(true);expect(grantForestCard(upgraded,id,"positive")).toBe(true);}
    expect(grantForestCard(basic,cards[3],"positive")).toBe(false);expect(available(basic)).toBe(0);
    expect(available(upgraded)).toBe(5);
    expect(grantForestCard(upgraded,cards[3],"positive")).toBe(true);
    expect(available(upgraded)).toBe(0);expect(grantForestCard(upgraded,cards[4],"positive")).toBe(false);
    expect(eligibleForest(upgraded,"positive").some(x=>x.id==="rack_expansion")).toBe(true);
    expect(grantForestCard(upgraded,"rack_expansion","positive")).toBe(true);
    expect(universalCapacity(upgraded)).toBe(5);expect(available(upgraded)).toBe(4);
    expect(grantForestCard(upgraded,cards[4],"positive")).toBe(true);
    expect(available(upgraded)).toBe(0);
    expect(activeUniversalWeapons(decode(upgraded)).length).toBe(5);
    expect(activeUniversalWeapons(decode(basic)).length).toBe(3);
    delete upgraded.journey!.ranks.arsenalSlots;
    expect(()=>decode(upgraded)).toThrow();
  });
});
