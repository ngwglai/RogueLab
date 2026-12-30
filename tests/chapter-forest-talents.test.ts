import {describe,expect,it,vi} from "vitest";
import { chapterBest } from "../src/core/chapterProgress";
import { chapterRerollQuotes, chapterTalentPath, chapterTalentSpend, CHAPTER_REWRITE_COST,
  CHAPTER_TALENT_ROUTE, CHAPTER_EXPEDITION_TALENTS, CHAPTER_TALENT_MAX_SPEND, readChapterTalentRanks, rerollChapterOption, trainChapterTalent, type ChapterTalentRanks } from "../src/core/chapterForestTalents";
import * as pool from "../src/core/forestCards";
import { checkForestLevel, cancelForestNegative } from "../src/core/forestProgression";
import { ensureDeck } from "../src/core/deckState";
import { growthStats } from "../src/core/forestGrowth";
import { earn, forge } from "../src/core/market";
import { World } from "../src/core/world";
import { spawn } from "../src/core/director";
import { forestSkill } from "../src/data/forestSkills";
import { decodeChapterRun, decodeChapterSlot, emptyChapterSlot, nextChapterSlot, readChapterForestPair,
  updateChapterForestPair, changeChapterForestGrowth, CHAPTER_V2_DATABASE, type ChapterForestSnapshot } from "../src/services/expeditionStorage";
import { CHAPTER_FOREST_KEY, applyForestAction, decodeForestLedger, emptyForestLedger,
  forestDust, forestInProgress, forestTalentBalance, transitionForestWithCampaign } from "../src/services/chapterForestContinuation";
import type { Run } from "../src/core/types";

const lane="chapters-v2" as const, decode=(r:unknown)=>decodeChapterRun(r,lane);
const id=(n:number)=>n.toString(16).padStart(32,"0");
const start=(n:number,chapter="forest",hero="ranger")=>({kind:"start",id:id(n),chapter,hero,mode:"standard",seed:27} as const);
const ranks=CHAPTER_TALENT_ROUTE.reduce((p,key)=>trainChapterTalent(p,480,key),{} as ChapterTalentRanks);
const promoted=CHAPTER_TALENT_ROUTE.slice(0,4).reduce((p,key)=>trainChapterTalent(p,660,key),ranks);
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const quote=(s:Run,kind:"draw"|"forge",i=1)=>chapterRerollQuotes(s,kind)[i]!.quote;
const money=(s:Run)=>s.journey!.gold;
const draw=(s:Run,kind:"positive"|"negative")=>{
  ensureDeck(s).pending[kind]++;
  checkForestLevel(s);
  expect(s.phase).toBe("upgrade");
  expect(s.journey?.growth?.offers?.polarity).toBe(kind);
};
let sampled:ChapterForestSnapshot|undefined;
function controlledNativeWin() {
  if(sampled)return clone(sampled);
  // Test-only combat control; real spawns, clock, boss claims, awards and ledger. The deliverable
  // QA receipt separately plays via ordinary inputs with no forced kills or healing.
  let campaign=emptyChapterSlot(), continuation=emptyForestLedger();
  for(const n of [1,17]){
    const init=nextChapterSlot(campaign,campaign.revision,start(n),lane);
    continuation=transitionForestWithCampaign(campaign,init,continuation,"start");
    const world=new World(decode(init.current)), s=world.s;
    for(let i=0; i<50000&&s.phase!=="victory"; i++){
      while(s.phase==="upgrade")expect(world.choose(s.choices[0])).toBe(true);
      for(const e of s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget)
        world.damage(e,1e9,"talent-test",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
      if(i%30===0)world.heal(s.player.maxHp);
      world.step(1/60,{x:0,y:0});
    }
    expect(s.phase).toBe("victory");expect(s.stats.bosses).toBe(4);
    campaign=nextChapterSlot(init,init.revision,{kind:"settle",run:s},lane);
    continuation=decodeForestLedger(campaign,transitionForestWithCampaign(init,campaign,continuation,"settle"),decode);
    if(forestDust(continuation)>=480)break;
  }
  sampled={campaign,continuation};
  return clone(sampled);
}
function armed(n:number, talents=ranks){
  const campaign=nextChapterSlot(emptyChapterSlot(),0,start(n),lane,talents);
  return {campaign,continuation:{...emptyForestLedger(),eligible:campaign.current!.recordId}};
}
describe("four-chapter Forest constellation",()=>{
  it("uses the ten-node Expedition branch, unchanged six-node Rewrite route, and exact allowed fee steps",()=>{
    expect(CHAPTER_REWRITE_COST).toBe(480);
    expect(chapterTalentPath({},480).map(x=>[x.key,x.fee,x.state])).toEqual([
      ["capital",30,"ready"],["bounty",30,"locked"],
      ["interest",180,"locked"],["trophy",180,"locked"],["discount",30,"locked"],["fortune",180,"locked"],
      ["study",30,"locked"],["draw",30,"locked"],["magnet",180,"locked"],["rewrite",180,"locked"]]);
    expect(()=>trainChapterTalent({},999,"rewrite")).toThrow();
    expect(()=>trainChapterTalent({},29,"capital")).toThrow();
    expect(trainChapterTalent({capital:1},75,"capital")).toEqual({capital:2});
    expect(()=>trainChapterTalent({capital:1},74,"capital")).toThrow();
    expect(()=>trainChapterTalent({capital:5},9999,"capital")).toThrow();
    expect(()=>readChapterTalentRanks({capital:6})).toThrow();
    expect(()=>readChapterTalentRanks({capital:1,bounty:1,study:2,draw:4})).toThrow();
    expect(()=>readChapterTalentRanks({capital:1,bounty:1,study:1,draw:1,magnet:2})).toThrow();
    expect(()=>readChapterTalentRanks({capital:1,bounty:1,study:1,draw:1,magnet:1,rewrite:2})).toThrow();
    expect(()=>readChapterTalentRanks({capital:1,bounty:NaN})).toThrow();
    expect(()=>readChapterTalentRanks({capital:2,study:1})).toThrow();
    expect(()=>readChapterTalentRanks({capital:2,smith:1})).toThrow();
    const maximum={capital:5,bounty:5,interest:1,trophy:1,discount:5,fortune:1,study:5,draw:3,magnet:1,rewrite:1};
    const left=chapterTalentPath({capital:3,bounty:2,interest:1,trophy:1,discount:1},2235)
      .filter(r=>r.branch==="左支").map(r=>[r.key,r.previous,r.fee,r.state]);
    expect(left).toEqual([["interest","狩猎赏金",0,"learned"],["trophy","星银利息",0,"learned"],
      ["discount","悬赏",45,"ready"],["fortune","苦练",180,"ready"]]);
    for(const bad of [{capital:5,bounty:5,trophy:1},{capital:5,bounty:1,interest:2},
      {capital:1,bounty:1,interest:1,trophy:1,discount:6},{capital:1,bounty:1,interest:1,trophy:1,fortune:1}])
      expect(()=>readChapterTalentRanks(bad)).toThrow();
    let paid:ChapterTalentRanks={};
    const prices=new Map<string,number[]>();
    for(const key of CHAPTER_EXPEDITION_TALENTS){
      const fees=[];
      for(let i=0;i<maximum[key];i++){
        fees.push(chapterTalentPath(paid,2235).find(x=>x.key===key)!.fee);
        paid=trainChapterTalent(paid,2235,key);
      }
      prices.set(key,fees);
    }
    expect([...prices.values()]).toEqual([[30,45,60,75,90],[30,45,60,75,90],[180],[180],[30,45,60,75,90],[180],[30,45,60,75,90],[30,45,60],[180],[180]]);
    expect(CHAPTER_TALENT_MAX_SPEND).toBe(2235);
    expect(chapterTalentSpend(paid)).toBe(2235);expect(paid).toEqual(maximum);
    expect(chapterTalentPath(paid,2235).every(x=>x.state==="learned"&&x.rank===x.max&&x.fee===0)).toBe(true);
    expect(()=>trainChapterTalent({},999,"body")).toThrow();
    expect(()=>trainChapterTalent({capital:1,study:1},999,"draw")).toThrow();
    expect(chapterTalentSpend(ranks)).toBe(480);
    expect(()=>decodeForestLedger(emptyChapterSlot(),{...emptyForestLedger(),talents:ranks},decode)).toThrow(/超过/);
  });

  it("snapshots six effective rules in new Forest runs only; no hot promotion, same-run rewrite, or rank injection abroad",()=>{
    const profile=controlledNativeWin();
    const lock=profile.campaign.current!;
    let state=profile;
    expect(forestDust(state.continuation)).toBeGreaterThanOrEqual(480);
    for(const talent of CHAPTER_TALENT_ROUTE)state=changeChapterForestGrowth(state,{kind:"train-forest-talent",talent});
    expect(state.campaign.current).toEqual(lock);
    expect(state.campaign.backup).toEqual(profile.campaign.backup);
    expect(state.campaign.progress).toEqual(profile.campaign.progress);
    expect(forestTalentBalance(state.continuation)).toBe(forestDust(profile.continuation)-480);
    const continued=applyForestAction(state.campaign,state.continuation,{kind:"continue-forest"},decode);
    expect(continued.current?.journey?.ranks).toEqual({});
    expect(forestInProgress(continued)).toBe(true);
    const washed=changeChapterForestGrowth({...state,continuation:continued},{kind:"reset-forest-talents"});
    expect(washed.continuation.talents).toEqual({});
    expect(washed.continuation.current).toEqual(continued.current);
    expect(washed.campaign.current).toEqual(lock);
    expect(forestTalentBalance(washed.continuation)).toBe(forestDust(profile.continuation));
    for(const hero of ["ranger","warrior","forest-luna","forest-meilu","forest-feiye"]){
      const cur=nextChapterSlot(state.campaign,state.campaign.revision,start(2,"forest",hero),lane,state.continuation.talents);
      const s=decode(cur.current), base=nextChapterSlot(state.campaign,state.campaign.revision,start(2,"forest",hero),lane).current!;
      expect(s.journey!.ranks).toEqual(ranks);expect(money(s)).toBe(185);expect(money(base)).toBe(150);
      expect(growthStats(s)?.pickupRadius).toBe((growthStats(base)?.pickupRadius??0)+60);
      expect(growthStats(s)?.skillMultiplier).toBeCloseTo(1.05);expect(growthStats(s)?.experienceMultiplier).toBeCloseTo(1.04);
      for(let i=0;i<7;i++)earn(s,false,true);
      expect(money(s)).toBe(301); // seven ordinary elite incomes at 16 + 4%, including carried fraction.
      const bad=clone(cur.current!);bad.journey!.ranks={};
      expect(()=>nextChapterSlot(cur,cur.revision,{kind:"save",run:bad},lane)).toThrow();
    }
    const cavern=nextChapterSlot(state.campaign,state.campaign.revision,start(3,"cavern"),lane,state.continuation.talents);
    expect(chapterBest(cavern.progress,"forest")).toBe(3);
    expect(cavern.current?.journey?.ranks).toEqual(ranks);
    expect(chapterRerollQuotes(cavern.current!,"forge")).toHaveLength(3);
  });

  it.each(["positive","negative"] as const)("replaces just one %s slot, protects its same-run fallback, and remembers both usages through decode",kind=>{
    const old=armed(30,promoted), world=new World(decode(old.campaign.current)), s=world.s;
    draw(s,kind);const initial=clone(s.choices), originalRng=s.rng;
    const firstSaved=nextChapterSlot(old.campaign,1,{kind:"save",run:s},lane);
    const sameRunBackup=nextChapterSlot(firstSaved,2,{kind:"save",run:s},lane);
    const q=quote(s,"draw");
    const first=changeChapterForestGrowth({...old,campaign:sameRunBackup},{kind:"reroll-forest",quote:q,run:s,carrying:false});
    const x=decodeChapterSlot(clone(first.campaign),lane);
    const r=x.current!;
    expect(r.choices[0]).toBe(initial[0]);expect(r.choices[2]).toBe(initial[2]);
    expect(initial).not.toContain(r.choices[1]);
    expect(r.journey!.rerolled).toEqual([1]);expect(r.rng).not.toBe(originalRng);
    expect(s.choices).toEqual(initial); // transaction did not mutate the live proposal.
    expect(money(r)).toBe(money(s));expect(x.backup).toEqual(r);
    expect(nextChapterSlot(x,x.revision,{kind:"restore-backup"},lane).current?.journey?.rerolled).toEqual([1]);
    expect(()=>changeChapterForestGrowth(first,{kind:"reroll-forest",quote:q,run:s,carrying:false})).toThrow();
    expect(rerollChapterOption(r,quote(r,"draw"))).toBe(false);
    const second=changeChapterForestGrowth(first,{kind:"reroll-forest",quote:quote(r,"draw",0),run:r,carrying:false});
    expect(decode(second.campaign.current).journey?.rerolled).toEqual([1,0]);
    expect(second.campaign.current?.choices[1]).toBe(r.choices[1]);
    expect(second.campaign.current?.choices[2]).toBe(r.choices[2]);
    expect(second.campaign.current?.time).toBe(s.time);
    const after=new World(decode(second.campaign.current));
    expect(after.choose(after.s.choices[1])).toBe(true);
    expect(after.s.journey!.rerolled).toEqual([]);
  });

  it("leaves a limited pool and an unfunded optional cancellation unchanged, and keeps forge re-roll free",()=>{
    const old=armed(31,promoted), s=decode(old.campaign.current);
    draw(s,"negative");
    const original=clone(s);
    s.player.upgrades.fate_exchange=1; // the actual cancel card needs 180 Gold.
    s.journey!.gold=1;
    expect(cancelForestNegative(s)).toBe(false);
    expect(money(s)).toBe(1);expect(s.choices).toEqual(original.choices);
    const q=quote(s,"draw"), normal=pool.eligibleForest;
    const gate=vi.spyOn(pool,"eligibleForest").mockImplementation((r,p,exclude)=>normal(r,p,exclude).filter(x=>s.choices.includes(x.id)));
    try{
      expect(chapterRerollQuotes(s,"draw").every(x=>!x.available)).toBe(true);
      expect(rerollChapterOption(s,q)).toBe(false);
      expect(s.rng).toBe(original.rng);expect(s.journey!.rerolled).toEqual([]);
    }finally{gate.mockRestore();}
    const f=decode(old.campaign.current),before=clone(f.journey!.offers),gold=money(f);
    const forged=changeChapterForestGrowth(old,{kind:"reroll-forest",run:f,quote:quote(f,"forge"),carrying:false});
    const ready=decode(forged.campaign.current);
    expect(ready.journey!.changed).toEqual([1]);expect(money(ready)).toBe(gold);
    expect(ready.journey!.offers[0]).toEqual(before[0]);expect(ready.journey!.offers[2]).toEqual(before[2]);
    expect(before.map(x=>x.id)).not.toContain(ready.journey!.offers[1].id);
    expect(rerollChapterOption(ready,quote(ready,"forge"))).toBe(false);
    expect(()=>nextChapterSlot(forged.campaign,forged.campaign.revision,{kind:"save",run:f},lane)).toThrow();
    expect(forge(ready,0)).toBe(true);expect(ready.journey!.changed).toEqual([]);
  });

  it("higher ranks flow into actual gold, experience, gem pull and native Q while leaving ordinary attacks and skill rank intact",()=>{
    const plain=nextChapterSlot(emptyChapterSlot(),0,start(55),lane).current!;
    const ranked=armed(55,promoted).campaign.current!;
    expect(ranked.journey!.gold).toBe(220);
    expect(forestSkill(ranked,0)?.level).toBe(forestSkill(plain,0)?.level);
    const combat=(s:Run)=>{
      const w=new World(decode(s)),p=w.s.player;w.s.rocks=[];p.weaponTimers.bow=300;
      const guard=spawn(w,"guard",{x:p.x+94,y:p.y})!;
      const before=guard.hp;w.grid.rebuild(w.s.enemies);
      expect(w.cast(0,{x:p.x+464,y:p.y})).toBe(true);
      for(let j=0;j<23&&!w.s.stats.bySource["lief:q"];j++)w.step(1/60,{x:0,y:0});
      const hit=w.s.stats.bySource["lief:q"];
      expect(hit).toBeGreaterThan(0);expect(before-guard.hp).toBeCloseTo(hit,8);
      return hit;
    };
    const oldQ=combat(plain),newQ=combat(ranked);
    expect(newQ/oldQ).toBeCloseTo(1.10,8);
    const loot=(s:Run)=>{
      const w=new World(decode(s)),p=w.s.player,r=w.s; r.rocks=[];p.weaponTimers.bow=300;
      // Native death/grant and collection. A second crystal is just an isolated magnet range control.
      const small=spawn(w,"crawler",{x:p.x+8,y:p.y})!, far=p.x+130;
      const gold=r.journey!.gold;
      w.grid.rebuild(r.enemies);
      w.damage(small,1e6,"chapter-talent-native-kill",false,p,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
      r.gems.push({x:far,y:p.y,value:1});w.step(1/60,{x:0,y:0});
      const left=r.gems.find(g=>g.value===1)!;
      expect(r.stats.kills).toBe(1);
      return {gold:r.journey!.gold-gold,remainder:r.journey!.remainder,xp:p.xp,pull:far-left.x};
    };
    const ordinary=(s:Run)=>{
      const w=new World(decode(s)), p=w.s.player, e=spawn(w,"guard",{x:p.x+94,y:p.y})!, hp=e.hp;
      w.damage(e,33,"chapter-talent-ordinary",false,p,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
      return hp-e.hp;
    };
    expect(ordinary(ranked)).toBeCloseTo(ordinary(plain),8);
    const x=loot(plain),y=loot(ranked);
    expect([x.gold,y.gold,x.remainder,y.remainder]).toEqual([4,4,0,.32]);
    expect(y.xp/x.xp).toBeCloseTo(1.08,8);
    expect(x.pull).toBe(0);expect(y.pull).toBeCloseTo(460/60,8);
    console.info("FOREST_TALENT_EFFECTS",JSON.stringify({oldQ,newQ,ordinaryAndXp:[x,y],oldGold:plain.journey!.gold,newGold:ranked.journey!.gold}));
  });

  it("serializes real service writes across two connections and leaves both rows unchanged after abort",async()=>{
    const source=controlledNativeWin(), keys=new Map<string,unknown>([["campaign",source.campaign],[CHAPTER_FOREST_KEY,source.continuation]]);
    let pending=Promise.resolve(),fail=false;const names:string[]=[];
    vi.stubGlobal("indexedDB",{open(name:string){
      names.push(name);
      const req={result:{transaction(_name:string,mode:string){
        const calls:(()=>void)[]=[], writes=new Map<string,unknown>();let aborted=false;
        const tx={oncomplete:undefined as undefined|(()=>void),onabort:undefined as undefined|(()=>void),abort(){aborted=true;},
          objectStore(){return {get(key:string){
            const r={result:undefined as unknown,onsuccess:undefined as undefined|(()=>void)};
            calls.push(()=>{r.result=structuredClone(keys.get(key));r.onsuccess?.();});return r;
          },put(v:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,structuredClone(v));}};}};
        pending=pending.then(()=>{for(const run of calls)run();if(aborted||fail)tx.onabort?.();
          else{for(const [k,v] of writes)keys.set(k,v);tx.oncomplete?.();}});
        return tx;
      }},onsuccess:undefined as undefined|(()=>void)};
      queueMicrotask(()=>req.onsuccess?.());return req;
    }});
    try{
      const base=await readChapterForestPair();
      await expect(updateChapterForestPair(base.campaign.revision,{kind:"train-forest-talent",talent:"rewrite"})).rejects.toThrow();
      expect(await readChapterForestPair()).toEqual(base);
      const train={kind:"train-forest-talent",talent:"capital"} as const;
      fail=true;await expect(updateChapterForestPair(base.campaign.revision,train)).rejects.toThrow();fail=false;
      expect(await readChapterForestPair()).toEqual(base);
      const buys=await Promise.allSettled([updateChapterForestPair(base.campaign.revision,train),updateChapterForestPair(base.campaign.revision,train)]);
      expect(buys.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
      let state=await readChapterForestPair();
      expect(forestTalentBalance(state.continuation)).toBe(forestDust(base.continuation)-30);
      for(const talent of CHAPTER_TALENT_ROUTE.slice(1))state=await updateChapterForestPair(state.campaign.revision,{kind:"train-forest-talent",talent});
      state=await updateChapterForestPair(state.campaign.revision,start(88));
      const s=state.campaign.current!,cmd={kind:"reroll-forest",run:s,quote:quote(s,"forge"),carrying:false} as const;
      const attempts=await Promise.allSettled([updateChapterForestPair(state.campaign.revision,cmd),updateChapterForestPair(state.campaign.revision,cmd)]);
      expect(attempts.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
      const actual=await readChapterForestPair();
      expect(actual.campaign.current?.journey?.changed).toEqual([1]);
      expect(actual.campaign.current?.journey?.gold).toBe(185);
      expect(actual.campaign.backup?.recordId).toBe(source.campaign.current!.recordId);
      expect(actual.continuation.talents).toEqual(ranks);
      expect(forestTalentBalance(actual.continuation)).toBe(forestDust(base.continuation)-480);
      await expect(updateChapterForestPair(actual.campaign.revision,cmd)).rejects.toThrow();
      expect(names).toEqual([CHAPTER_V2_DATABASE]);
    }finally{vi.unstubAllGlobals();}
  });
});
