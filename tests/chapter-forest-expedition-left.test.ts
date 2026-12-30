import {describe, expect, it} from "vitest";
import {chapterRerollQuotes, rerollChapterOption, type ChapterTalentRanks} from "../src/core/chapterForestTalents";
import {createChapterRun, freshChapterProgress} from "../src/core/chapterProgress";
import {spawn} from "../src/core/director";
import {earn, forge, price} from "../src/core/market";
import {World} from "../src/core/world";
import {decodeChapterRun, emptyChapterSlot, nextChapterSlot} from "../src/services/expeditionStorage";
import type {Run} from "../src/core/types";

const lane="chapters-v2" as const, id=(i:number)=>i.toString(16).padStart(32,"0");
const basics={capital:1,bounty:1} as const;
const interest={...basics,interest:1} as const;
const trophy={...interest,trophy:1} as const;
const right={study:1,draw:1,magnet:1,rewrite:1} as const;
const rank5={...trophy,discount:5} as const;
const fortune={...rank5,fortune:1} as const;
const dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}};
const clone=<T>(s:T):T=>structuredClone(s);
const checked=(s:Run)=>decodeChapterRun(clone(s),lane);
const gold=(s:Run)=>s.journey!.gold;
function start(ranks:ChapterTalentRanks,seed=27,hero="ranger") {
  return nextChapterSlot(emptyChapterSlot(),0,
    {kind:"start",chapter:"forest",hero,mode:"standard",seed,id:id(seed+1)},lane,ranks);
}
function resolveChoices(w:World) {
  while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
}
function nearWave2(ranks:ChapterTalentRanks) {
  const initial=start(ranks),w=new World(checked(initial.current!));
  // Isolate a native transition with no simultaneous base kill income.
  w.s.player.weaponTimers.bow=600;
  while(w.s.time+dt<36){resolveChoices(w);w.step(dt,input);}
  expect(w.s.wave?.number).toBe(1);
  const before=nextChapterSlot(initial,1,{kind:"save",run:w.s},lane);
  return {before,w};
}
function creditNear(w:World,target:NonNullable<ReturnType<typeof spawn>>) {
  w.grid.rebuild(w.s.enemies);
  w.damage(target,1e9,"test-expedition-boss",false,w.s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
}
function beforeNativeBoss(ranks:ChapterTalentRanks) {
  const w=new World(checked(start(ranks).current!));
  // Controlled native World; fixed input, ordinary admission, no forced wave, ordinal or reward.
  // A direct hit and recovery neutralize unrelated damage so we can isolate boss income.
  for(let i=0;i<8700&&!w.s.enemies.some(e=>e.bossOrdinal===1);i++){
    resolveChoices(w);
    if(i%30===0)w.heal(w.s.player.maxHp);
    for(const e of w.s.enemies)if(e.hp>0&&!e.behavior?.rewardless)creditNear(w,e);
    w.step(dt,input);
  }
  expect(w.s.wave?.number).toBe(5);
  expect(w.s.bossIndex).toBe(1);
  expect(w.s.enemies.find(e=>e.bossOrdinal===1)?.kind).toBe("warden");
  return w;
}

describe("real Forest Expedition left talents",()=>{
  it("pays no interest at launch, then floors/caps each real wave transition once across save and reopen",()=>{
    const rows=[], source=nearWave2(interest).before;
    for(const [amount,pay] of [[0,0],[19,0],[20,1],[185,9],[799,39],[800,40],[1234,40]]){
      expect(source.current?.journey?.gold).toBe(185);
      const boundary=checked(source.current!);
      // Fixed test balances on a genuine scheduler boundary; no invented claim/transition codes.
      boundary.journey!.gold=amount;
      const w=new World(boundary);
      w.step(dt,input);
      expect(w.s.wave?.number).toBe(2);
      expect(gold(w.s)).toBe(amount+pay);
      const saved=nextChapterSlot(source,source.revision,{kind:"save",run:w.s},lane);
      const next=new World(checked(saved.current!));
      for(let i=0;i<20;i++)next.step(dt,input);
      expect([next.s.wave?.number,gold(next.s)]).toEqual([2,amount+pay]);
      rows.push([amount,gold(next.s),next.s.wave?.number]);
    }
    const control=nearWave2(basics).w;control.step(dt,input);
    expect([control.s.wave?.number,gold(control.s)]).toEqual([2,185]);
    console.info("FOREST_LEFT_INTEREST",JSON.stringify(rows));
  });

  it("adds +50 only once to the real Boss grant, not to its bounty-multiplied base, duplicates or rewardless bodies",()=>{
    const once=(talents:ChapterTalentRanks,duplicate=false)=>{
      const w=beforeNativeBoss(talents),s=w.s;
      const e=s.enemies.find(e=>e.bossOrdinal===1)!;
      const before=gold(s), oldSparks=s.revival!.earned;
      creditNear(w,e);
      if(duplicate){
        // Controlled negative: two bodies share the same ordinal in one death pass.
        const second=spawn(w,"warden",{x:s.player.x+150,y:s.player.y})!;
        second.bossOrdinal=1;creditNear(w,second);
      }
      w.step(dt,input);
      expect(s.revival!.earned).toBe(oldSparks+1);
      expect(s.journey!.bossMask).toBe(1);expect(s.journey!.growth!.bossMask).toBe(1);
      const paid=checked(s);
      return {paid,delta:gold(s)-before,kills:s.stats.bosses,id:e.id};
    };
    const base=once(interest),extra=once(trophy),sameFrame=once(trophy,true);
    expect(base.id).toBe(extra.id);expect(base.kills).toBe(1);expect(extra.kills).toBe(1);
    expect([base.delta,extra.delta,sameFrame.delta]).toEqual([130,180,310]);

    const w=new World(extra.paid);
    resolveChoices(w);const s=w.s;
    const replay=(ordinal:number|undefined,rewardless=false)=>{
      const body=spawn(w,"warden",{x:s.player.x+150,y:s.player.y})!;
      if(ordinal!==undefined)body.bossOrdinal=ordinal;
      if(rewardless)body.behavior={...body.behavior!,rewardless:true};
      creditNear(w,body);
    };
    const begin=gold(s),oldSparks=s.revival!.earned;
    // Two test-only duplicate representations of the same already-settled ordinal.
    replay(1);replay(1);w.step(dt,input);
    expect(gold(s)-begin).toBe(2*130);
    expect(s.revival!.earned).toBe(oldSparks);
    expect(s.journey!.growth!.bossMask).toBe(1);
    resolveChoices(w);
    const again=gold(s);
    replay(undefined,true);w.step(dt,input);
    expect(gold(s)-again).toBe(0);
    // No open/repeated forecast may award the +50 without actual receipt.
    const noReceipt=gold(s);earn(s,true,false);
    expect(gold(s)-noReceipt).toBe(130);
    console.info("FOREST_LEFT_TROPHY",JSON.stringify({base:base.delta,ranked:extra.delta,bossId:extra.id,
      sameFrameTwoBodies:sameFrame.delta,afterTwoDuplicateBodies:2*130,extraDuplicate:0,rewardless:0}));
  });

  it("shows the actual ceiling price, charges once and awards the selected layers without changing weapon prices",()=>{
    const fees=[70,68,66,64,62,60];
    for(let rank=0;rank<=5;rank++){
      const slot=start(rank?{...trophy,discount:rank}:trophy),s=checked(slot.current!);
      expect(price(s)).toBe(fees[rank]);
      expect(price(s,"bow")).toBe(180);
      const before=gold(s),offered={...s.journey!.offers[0]},owned=s.player.upgrades[offered.id]??0;
      expect(forge(s,0)).toBe(true);
      expect(gold(s)).toBe(before-fees[rank]);
      expect(s.player.upgrades[offered.id]).toBe(owned+offered.layers);
      expect(s.journey!.rolls).toBe(1);
      const saved=nextChapterSlot(slot,slot.revision,{kind:"save",run:s},lane), resumed=checked(saved.current!);
      expect(gold(resumed)).toBe(before-fees[rank]);
      expect(price(resumed)).toBe(Math.ceil(83*(100-3*rank)/100));
    }
    const low=checked(start(rank5).current!);
    low.journey!.gold=59;
    const before=clone(low);
    expect(forge(low,0)).toBe(false);expect(low).toEqual(before);
    console.info("FOREST_LEFT_FORGE_FEES",JSON.stringify(fees));
  });

  it("changes neither choices nor RNG when a group already qualifies; guarantees two layers after a purchase or sole-layer reroll",()=>{
    let promoted:unknown, unchanged:unknown, afterReroll:unknown;
    for(let seed=1;seed<=95&&(!promoted||!unchanged||!afterReroll);seed++){
      const control=start({...rank5,...right},seed).current!;
      const active=start({...fortune,...right},seed).current!;
      const a=control.journey!,b=active.journey!;
      expect(b.offers.map(x=>x.id)).toEqual(a.offers.map(x=>x.id));
      expect(active.rng).toBe(control.rng);
      const layered=a.offers.map((x,i)=>x.layers>1?i:-1).filter(i=>i!==-1);
      if(!layered.length){
        expect(b.offers).toEqual(a.offers.map((x,i)=>i===0?{...x,layers:2}:x));
        promoted??={seed,plain:a.offers,ranked:b.offers};
      }else{
        expect(b.offers).toEqual(a.offers);
        unchanged??={seed,offers:b.offers};
      }
      if(layered.length===1){
        const i=layered[0], left=checked(control),rightRun=checked(active);
        expect(rerollChapterOption(left,chapterRerollQuotes(left,"forge")[i].quote)).toBe(true);
        expect(rerollChapterOption(rightRun,chapterRerollQuotes(rightRun,"forge")[i].quote)).toBe(true);
        expect(rightRun.rng).toBe(left.rng);expect(gold(rightRun)).toBe(gold(active));
        const x=left.journey!,y=rightRun.journey!;
        expect(y.offers.filter((_,idx)=>idx!==i)).toEqual(b.offers.filter((_,idx)=>idx!==i));
        expect(y.changed).toEqual([i]);
        const restored=checked(rightRun);
        expect(rerollChapterOption(restored,chapterRerollQuotes(restored,"forge")[i].quote)).toBe(false);
        if(x.offers.every(o=>o.layers===1)){
          expect(y.offers[i]).toEqual({...x.offers[i],layers:2});
          afterReroll??={seed,slot:i,offers:y.offers};
        }
      }
      const paid=checked(active);
      expect(forge(paid,0)).toBe(true);
      expect(paid.journey!.offers.some(o=>o.layers>=2)).toBe(true);
    }
    expect(promoted&&unchanged&&afterReroll).toBeTruthy();
    console.info("FOREST_LEFT_FORTUNE",JSON.stringify({promoted,unchanged,afterReroll}));
  });

  it("retains each already admitted Forest hero and uses the same left-branch snapshot in the other new chapters",()=>{
    for(const hero of ["ranger","warrior","forest-luna","forest-meilu","forest-feiye"]){
      const run=start(fortune,27,hero).current!, plain=start(rank5,27,hero).current!;
      expect(run.journey!.ranks).toEqual(fortune);expect(run.player).toEqual(plain.player);
      expect(run.deck).toEqual(plain.deck);
      expect(run.journey!.offers.some(x=>x.layers>=2)).toBe(true);
    }
    // Pure admission Probe only: test the existing chapter-start snapshot policy, not payment.
    const progress=freshChapterProgress();
    for(const [i,chapter] of ["forest","cavern","garden"].entries())
      progress.results.push({id:id(500+i),chapter:chapter as "forest"|"cavern"|"garden",hero:"ranger",
        mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796});
    for(const [i,chapter] of ["cavern","garden","castle"].entries()){
      const a=createChapterRun(progress,chapter,"ranger","standard",27,id(600+i),undefined,undefined,fortune);
      const b=createChapterRun(progress,chapter,"ranger","standard",27,id(600+i));
      expect(a.journey?.ranks).toEqual(fortune);expect(b.journey?.ranks).toEqual({});
      expect(a.journey!.offers.some(x=>x.layers>=2)).toBe(true);
    }
  });
});
