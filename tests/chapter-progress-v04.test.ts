import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {chapterAvailable,createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {chapterDatabaseName,changeChapterForestGrowth,decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {applyChapterShopQuote,chapterForgeSingleQuote,chapterWeaponUpgradeQuote} from "../src/core/chapterShopActions";
import {emptyForestLedger,transitionForestWithCampaign} from "../src/services/chapterForestContinuation";
import {chapterTalentSpend,fullChapterRanks} from "../src/core/chapterForestTalents";
import {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {COMPLETE_CHAPTER_EDITION} from "../src/core/chapterEdition";
import {activeUniversalWeapons,forestGrowth,universalCapacity} from "../src/core/forestGrowthState";
import {chooseForest} from "../src/core/forestProgression";
import {grantForestCard} from "../src/core/forestRewards";
import {growthStats} from "../src/core/forestGrowth";
import {chapterResultDetails} from "../src/ui/chapterResultDetails";
import {chapterForgeProjection,chapterSkillProjection,chapterWeaponProjection} from "../src/ui/chapterProgressNumbers";

const id=(n:number)=>n.toString(16).padStart(32,"0");
const lane="chapters-v2" as const;
beforeEach(()=>{
  vi.stubEnv("MODE","chapter-complete");
  vi.stubEnv("VITE_CHAPTER_EDITION",COMPLETE_CHAPTER_EDITION);
  vi.stubEnv("VITE_PROGRESS_MODE","preview");
});
afterEach(()=>vi.unstubAllEnvs());
const fresh=(n=99)=>createChapterRun(freshChapterProgress(),"forest","ranger","standard",4027,id(n),undefined,undefined,undefined,true);
const playing=()=>{
  const r=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:4027,id:id(99)},lane).current!;
  expect(r.phase).toBe("upgrade");
  expect(chooseForest(r,r.choices.find(c=>c!=="star_cut")!)).toBe(true);
  expect(r.phase).toBe("playing");return r;
};
describe("complete build preview and real market quotes",()=>{
  it("starts each of the 5×4×2 combinations with actual max-rank effects, not fake progress",()=>{
    const ranks=fullChapterRanks(), progress=freshChapterProgress();
    expect(Object.keys(ranks)).toHaveLength(27);
    expect(Object.values(ranks).reduce((sum,rank)=>sum+rank!,0)).toBe(79);
    expect(chapterTalentSpend(ranks)).toBe(6210);
    let index=0;
    for(const chapter of PRIVATE_CHAPTERS)for(const hero of PRIVATE_CHAPTER_HEROES)for(const mode of ["standard","endless"] as const){
      const start={kind:"start",chapter,hero,mode,seed:4027,id:id(++index)} as const;
      const r=nextChapterSlot(emptyChapterSlot(),0,start,lane).current!;
      expect(r.chapterEdition).toBe(COMPLETE_CHAPTER_EDITION);
      expect(r.environment?.mapId).toBe(chapter);
      expect(r.character).toBe(hero);
      expect(r.mode).toBe(mode);
      expect(r.journey?.ranks).toEqual(ranks);
      expect(r.journey?.gold).toBe(325);
      expect(r.player.shield).toBe(24);
      expect(Object.values(r.player.weapons)).toEqual([2]);
      expect(forestGrowth(r)?.offers?.source).toBe("talent");
      expect(universalCapacity(r)).toBe(4);
      expect(r.revival?.remaining).toBe(1);
      expect(growthStats(r)?.experienceMultiplier).toBeCloseTo(1.20);
      expect(decodeChapterRun(JSON.parse(JSON.stringify(r)),lane)).toEqual(r);
    }
    expect(index).toBe(40);
    expect(progress.results).toEqual([]);
  });
  it("does not leak preview-only admission or effective talent ranks into release",()=>{
    expect(chapterDatabaseName(lane)).toBe("roguelab-four-chapters-complete-v1-preview");
    vi.stubEnv("VITE_PROGRESS_MODE","release");
    expect(chapterDatabaseName(lane)).toBe("roguelab-four-chapters-complete-v1");
    expect(chapterAvailable(freshChapterProgress(),"forest","standard")).toBe(true);
    expect(chapterAvailable(freshChapterProgress(),"forest","endless")).toBe(false);
    expect(chapterAvailable(freshChapterProgress(),"cavern","standard")).toBe(false);
    expect(chapterAvailable(freshChapterProgress(),"castle","endless")).toBe(false);
    const r=fresh();
    expect(r.journey?.gold).toBe(150);expect(r.journey?.ranks).toEqual({});
    expect(r.player.shield).toBe(0);
    expect(r.choices).toHaveLength(0);
    expect(universalCapacity(r)).toBe(3);
  });
  it("debits only real quoted forge once, refuses stale or tampered row, and previews without mutation",()=>{
    const r=playing(),q=chapterForgeSingleQuote(r,0)!;
    const before=structuredClone(r);
    const plan=chapterForgeProjection(r,0,q.quote.cost)!;
    expect(plan.current).toContain("当前");
    expect(plan.next).toMatch(/保底|至少/);
    expect(r).toEqual(before);
    for(const bad of [{...q.quote,gold:q.quote.gold+2},{...q.quote,index:99},{...q.quote,layers:2+q.quote.layers},
      {...q.quote,runId:id(100)},{...q.quote,serial:4},{...q.quote,rng:q.quote.rng^1}]){
      expect(applyChapterShopQuote(r,bad)).toBe(false);
      expect(r).toEqual(before);
    }
    expect(q.quote.cost).toBe(60);
    expect(applyChapterShopQuote(r,q.quote)).toBe(true);
    expect(r.journey!.rolls).toBe(before.journey!.rolls+1);
    expect(r.player.upgrades[q.quote.id]).toBeGreaterThanOrEqual(q.quote.layers);
    expect(r.journey!.gold).toBe(before.journey!.gold-q.quote.cost);
    const paid=structuredClone(r);
    expect(applyChapterShopQuote(r,q.quote)).toBe(false);
    expect(r).toEqual(paid);
    expect(decodeChapterRun(JSON.parse(JSON.stringify(r)),lane)).toEqual(r);
  });
  it("uses the real weapon tiers, refund and stable weapon identity",()=>{
    const r=playing(),quote=chapterWeaponUpgradeQuote(r,"bow")!,before=r.journey!.gold;
    expect(quote.quote.tier).toBe(2);expect(quote.quote.cost).toBe(238);
    expect(chapterWeaponProjection("bow",2)).toEqual({current:"当前 2 阶 · 普攻武器倍率（强化前的武器部分） 110%",next:"升至 3 阶 · 普攻武器倍率（强化前的武器部分） 120%"});
    expect(chapterWeaponUpgradeQuote(r,"ember")).toBeUndefined();
    expect(chapterWeaponUpgradeQuote(r,"smite")).toBeUndefined();
    expect(applyChapterShopQuote(r,quote.quote)).toBe(true);
    expect(r.player.weapons.bow).toBe(3);
    expect(r.journey!.gold).toBe(before-quote.quote.cost+45);
    expect(applyChapterShopQuote(r,quote.quote)).toBe(false);
    expect(grantForestCard(r,"universal_smite","positive")).toBe(true);
    const w=chapterWeaponUpgradeQuote(r,"smite")!;
    expect(w.quote.tier).toBe(1);expect(w.quote.cost).toBe(153);
    expect(w.ready).toBe(false);
    expect(applyChapterShopQuote(r,w.quote)).toBe(false);
    expect(activeUniversalWeapons(r)).toEqual([{id:"smite",tier:1,enabled:true}]);
    const skill=chapterSkillProjection(r,0)!;
    expect(skill.current).toMatch(/基础值 20/);expect(skill.next).toMatch(/基础值 40/);
  });
  it("renders real receipt and final construct without a second payout, while old history retains explicit gaps",()=>{
    const slot=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:4027,id:id(6)},lane);
    const recorded=transitionForestWithCampaign(emptyChapterSlot(),slot,emptyForestLedger(),"start");
    const run=structuredClone(slot.current!);
    expect(chooseForest(run,run.choices.find(x=>x!=="star_cut")!)).toBe(true);
    run.phase="dead";run.player.hp=0;run.revival!.deaths=1;run.time=30;run.stats.kills=73;run.stats.damage=2180;
    const after=nextChapterSlot(slot,slot.revision,{kind:"settle",run},lane);
    const ledger=transitionForestWithCampaign(slot,after,recorded,"settle");
    const direct=chapterResultDetails(after,ledger,run);
    expect(direct).toMatchObject({outcome:"defeat",seconds:30,totals:{kills:73,damage:2180,dust:4,bosses:0,deaths:1},finalBuild:{weapons:[{label:"追星弓",tier:2,active:true}]}});
    expect(chapterResultDetails(after,ledger)).toEqual(direct);
    const history=chapterResultDetails({...after,current:undefined},ledger);
    expect(history?.totals.kills).toBe(73);
    expect(history?.totals.damage).toBeUndefined();
    expect(history?.finalBuild).toBeUndefined();
    expect(transitionForestWithCampaign(after,after,ledger,"settle")).toBe(ledger);
  });
  it("retains release cost, prerequisites and free reset on verified earned dust",()=>{
    vi.stubEnv("VITE_PROGRESS_MODE","release");
    const c=emptyChapterSlot(),start=nextChapterSlot(c,0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:4027,id:id(7)},lane);
    const active=transitionForestWithCampaign(c,start,emptyForestLedger(),"start");
    const run=structuredClone(start.current!);
    run.phase="dead";run.player.hp=0;run.revival!.deaths=1;run.time=30;run.stats.kills=600;
    const result=nextChapterSlot(start,start.revision,{kind:"settle",run},lane);
    const ledger=transitionForestWithCampaign(start,result,active,"settle");
    const s={campaign:result,continuation:ledger};
    expect(ledger.standard[0].dust).toBe(37);
    expect(()=>changeChapterForestGrowth(s,{kind:"train-forest-talent",talent:"bounty"})).toThrow();
    const one=changeChapterForestGrowth(s,{kind:"train-forest-talent",talent:"capital"});
    expect(chapterTalentSpend(one.continuation.talents??{})).toBe(30);
    expect(one.campaign.current?.journey?.ranks).toEqual({});
    expect(changeChapterForestGrowth(one,{kind:"reset-forest-talents"}).continuation.talents).toEqual({});
  });
});
