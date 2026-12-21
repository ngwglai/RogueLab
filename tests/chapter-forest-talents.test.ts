import {describe,expect,it,vi} from "vitest";
import { chapterBest } from "../src/core/chapterProgress";
import { chapterRerollQuotes, chapterTalentPath, chapterTalentSpend, CHAPTER_REWRITE_COST,
  CHAPTER_TALENT_ROUTE, rerollChapterOption, trainChapterTalent, type ChapterTalentRanks } from "../src/core/chapterForestTalents";
import * as pool from "../src/core/forestCards";
import { checkForestLevel, cancelForestNegative } from "../src/core/forestProgression";
import { ensureDeck } from "../src/core/deckState";
import { growthStats } from "../src/core/forestGrowth";
import { earn, forge } from "../src/core/market";
import { World } from "../src/core/world";
import { decodeChapterRun, decodeChapterSlot, emptyChapterSlot, nextChapterSlot, readChapterForestPair,
  updateChapterForestPair, changeChapterForestGrowth, CHAPTER_V2_DATABASE, type ChapterForestSnapshot } from "../src/services/chapterQaStorage";
import { CHAPTER_FOREST_KEY, applyForestAction, decodeForestLedger, emptyForestLedger,
  forestDust, forestInProgress, forestTalentBalance, transitionForestWithCampaign } from "../src/services/chapterForestContinuation";
import type { Run } from "../src/core/types";

const lane="chapters-v2" as const, decode=(r:unknown)=>decodeChapterRun(r,lane);
const id=(n:number)=>n.toString(16).padStart(32,"0");
const start=(n:number,chapter="forest",hero="ranger")=>({kind:"start",id:id(n),chapter,hero,mode:"standard",seed:27} as const);
const ranks=CHAPTER_TALENT_ROUTE.reduce((p,key)=>trainChapterTalent(p,480,key),{} as ChapterTalentRanks);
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
function armed(n:number){
  const campaign=nextChapterSlot(emptyChapterSlot(),0,start(n),lane,ranks);
  return {campaign,continuation:{...emptyForestLedger(),eligible:campaign.current!.recordId}};
}
describe("four-chapter Forest constellation",()=>{
  it("uses the exact six-node prerequisite path and original fee, admits no unrelated or extra ranks",()=>{
    expect(CHAPTER_REWRITE_COST).toBe(480);
    expect(chapterTalentPath({},480).map(x=>[x.key,x.fee,x.state])).toEqual([
      ["capital",30,"ready"],["bounty",30,"locked"],["study",30,"locked"],["draw",30,"locked"],["magnet",180,"locked"],["rewrite",180,"locked"]]);
    expect(()=>trainChapterTalent({},999,"rewrite")).toThrow();
    expect(()=>trainChapterTalent({},29,"capital")).toThrow();
    expect(()=>trainChapterTalent({capital:1},999,"capital")).toThrow();
    expect(()=>trainChapterTalent({},999,"power")).toThrow();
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
    expect(cavern.current?.journey?.ranks).toEqual({});
    expect(chapterRerollQuotes(cavern.current!,"forge")).toEqual([]);
  });

  it.each(["positive","negative"] as const)("replaces just one %s slot, protects its same-run fallback, and remembers both usages through decode",kind=>{
    const old=armed(30), world=new World(decode(old.campaign.current)), s=world.s;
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
    const old=armed(31), s=decode(old.campaign.current);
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
