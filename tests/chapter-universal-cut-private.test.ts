import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {forestGrowth,activeUniversalWeapons,universalCapacity} from "../src/core/forestGrowthState";
import {eligibleForest} from "../src/core/forestCards";
import {grantForestCard,setUniversalActive} from "../src/core/forestRewards";
import {buy,price} from "../src/core/market";
import {chapterWeaponQuotes} from "../src/core/chapterUniversalShop";
import {quotePrivateUniversalCut,stagePrivateUniversalCut} from "../src/core/forestUniversalCut";
import {FOREST_WEAPONS,universalIds,type UniversalWeaponId} from "../src/data/cards/starlight";
import {decodeChapterRun,nextChapterSlot,emptyChapterSlot} from "../src/services/expeditionStorage";
import type {Run} from "../src/core/types";

const lane="chapters-v2" as const;
const clone=structuredClone;
const start=(seed=27)=>nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed,id:"b".repeat(32)},lane);
const restore=(s:Run)=>new World(decodeChapterRun(clone(s),lane));
function wFixture(seed=27){
 const w=restore(start(seed).current!);const s=w.s;
 s.rocks=[];s.player.weaponTimers.bow=600;s.player.invincible=0;
 const enemy=spawn(w,"crawler",{x:s.player.x+102,y:s.player.y})!;
 enemy.hp=enemy.maxHp=5000;enemy.freeze=9;
 return w;
}
const idle=(w:World,n=1)=>{for(let i=0;i<n;i++)w.step(1/60,{x:0,y:0,aim:{x:w.s.player.x+500,y:w.s.player.y}});};
const grant=(s:Run,id:UniversalWeaponId)=>expect(grantForestCard(s,FOREST_WEAPONS[id].card,"positive")).toBe(true);
const save=(s:Run)=>nextChapterSlot(start(s.seed),1,{kind:"save",run:s},lane).current!;

for(const id of universalIds)it("cancels actual pending "+id+" without unpaying resolved effects",()=>{
 const w=wFixture(),s=w.s,card=FOREST_WEAPONS[id].card;
 grant(s,id);s.journey!.gold=600;
 expect(buy(s,id)).toBe(true);expect(buy(s,id)).toBe(true);
 idle(w,id==="orbGuard"?14:1);
 const runtime=forestGrowth(s)!.universalRuntime!;
 expect(runtime.clocks[id]).toBeDefined();
 if(id!=="orbGuard")expect(runtime.effects.filter(e=>e.weapon===id).length).toBeGreaterThan(0);
 const initial=clone(s),quoted=quotePrivateUniversalCut(s,card)!;
 expect(quoted).toMatchObject({kind:"weapon",tier:3,layers:1});
 const removed=stagePrivateUniversalCut(s,quoted)!;
 expect(s).toEqual(initial);
 expect(removed.journey!.gold).toBe(s.journey!.gold);
 expect(removed.journey!.rolls).toBe(s.journey!.rolls);
 expect(removed.nextId).toBe(s.nextId);expect(removed.rng).toBe(s.rng);
 expect(removed.stats).toEqual(s.stats);expect(removed.enemies).toEqual(s.enemies);
 expect(removed.deck!.revision).toBe(s.deck!.revision+1);
 expect(forestGrowth(removed)!.universalRuntime!.clocks[id]).toBeUndefined();
 expect(forestGrowth(removed)!.universalRuntime!.effects.some(x=>x.weapon===id)).toBe(false);
 expect(chapterWeaponQuotes(removed).some(x=>x.id===id)).toBe(false);
 expect(buy(removed,id)).toBe(false);expect(price(removed,id)).toBe(Infinity);
 expect(eligibleForest(removed,"positive").some(x=>x.id===card)).toBe(true);
 const loaded=restore(save(removed));idle(loaded,140);
 expect(loaded.s.stats.bySource[card]).toBe(s.stats.bySource[card]);
 const control=restore(s);idle(control,140);
 expect(control.s.stats.bySource[card]).toBeGreaterThan(s.stats.bySource[card]??0);
});

it("requires an explicit active choice; keeps the chosen card and tier, other clocks and retail/order, and reactivates only with a free slot",()=>{
 const w=wFixture(26),s=w.s;
 expect(grantForestCard(s,"rack_expansion","positive")).toBe(true);
 for(const k of ["orbGuard","orbitalSatellite","swordArray","smite"] as const)grant(s,k);
 s.journey!.gold=450;expect(buy(s,"swordArray")).toBe(true);
 idle(w);
 const q=quotePrivateUniversalCut(s,"rack_expansion")!,before=clone(s);
 expect(q).toMatchObject({kind:"rack",before:4,after:3,choose:["orbGuard","orbitalSatellite","swordArray","smite"]});
 expect(stagePrivateUniversalCut(s,q)).toBeUndefined();
 expect(stagePrivateUniversalCut(s,q,"windTome")).toBeUndefined();expect(s).toEqual(before);
 const removed=stagePrivateUniversalCut(s,q,"swordArray")!;
 expect(universalCapacity(removed)).toBe(3);
 expect(activeUniversalWeapons(removed).map(x=>x.id)).toEqual(["orbGuard","orbitalSatellite","smite"]);
 expect(forestGrowth(removed)!.universals.swordArray).toEqual({enabled:false,tier:2});
 expect(removed.player.upgrades[FOREST_WEAPONS.swordArray.card]).toBe(1);
 expect(removed.journey!.gold).toBe(before.journey!.gold);
 expect(chapterWeaponQuotes(removed).map(x=>x.id)).toEqual(["orbGuard","orbitalSatellite","smite"]);
 expect(eligibleForest(removed,"positive").some(x=>x.universal)).toBe(false);
 const g=forestGrowth(removed)!,old=forestGrowth(before)!;
 expect(g.universalRuntime!.clocks.swordArray).toBeUndefined();
 expect(g.universalRuntime!.effects).toEqual(old.universalRuntime!.effects.filter(e=>e.weapon!=="swordArray"));
 expect(g.universalRuntime!.clocks.smite).toEqual(old.universalRuntime!.clocks.smite);
 const after=restore(save(removed));
 expect(setUniversalActive(after.s,"swordArray",true)).toBe(false);
 expect(setUniversalActive(after.s,"smite",false)).toBe(true);
 expect(eligibleForest(after.s,"positive").some(x=>x.id===FOREST_WEAPONS.swordArray.card)).toBe(false);
 expect(setUniversalActive(after.s,"swordArray",true)).toBe(true);
 expect(chapterWeaponQuotes(after.s).find(x=>x.id==="swordArray")!.tier).toBe(2);
 expect(chapterWeaponQuotes(after.s).find(x=>x.id==="swordArray")!.cost).toBe(280);
 expect(grantForestCard(after.s,"death_refusal","positive")).toBe(true);
 after.s.player.invincible=0;after.hurt(1e5);
 expect(after.s.phase).toBe("dying");expect(after.s.revival!.freeForDeath).toBe(1);
 for(let i=0;i<24;i++)after.advancePresentation(.25);
 expect(after.s.phase).toBe("playing");
 expect(forestGrowth(after.s)!.universals.smite?.enabled).toBe(false);
 expect(forestGrowth(after.s)!.universals.swordArray).toEqual({enabled:true,tier:2});
 expect(forestGrowth(restore(save(after.s)).s)!.universals.smite?.enabled).toBe(false);
});

it("rejects stale rank and release dispatch; cuts rack with no selection when occupancy already fits",()=>{
 const w=wFixture(),s=w.s;grant(s,"windTome");expect(grantForestCard(s,"rack_expansion","positive")).toBe(true);
 const q=quotePrivateUniversalCut(s,FOREST_WEAPONS.windTome.card)!;
 s.journey!.gold=500;expect(buy(s,"windTome")).toBe(true);
 expect(stagePrivateUniversalCut(s,q)).toBeUndefined();
 const r=quotePrivateUniversalCut(s,"rack_expansion")!;
 expect(stagePrivateUniversalCut(s,r,"windTome")).toBeUndefined();
 expect(stagePrivateUniversalCut(s,r)).toBeDefined();
 vi.stubEnv("MODE","production");vi.stubEnv("DEV",false);
 try{expect(quotePrivateUniversalCut(s,"rack_expansion")).toBeUndefined();}finally{vi.unstubAllEnvs();}
});

it("deletes a disabled owned card without accidentally enabling or stopping another weapon",()=>{
 const w=wFixture();const s=w.s;grant(s,"windTome");grant(s,"smite");
 s.journey!.gold=220;expect(buy(s,"windTome")).toBe(true);
 expect(setUniversalActive(s,"windTome",false)).toBe(true);idle(w);
 const card=FOREST_WEAPONS.windTome.card;
 const q=quotePrivateUniversalCut(s,card)!;
 expect(q).toMatchObject({kind:"weapon",enabled:false,tier:2});
 const next=stagePrivateUniversalCut(s,q)!;
 expect(next.player.upgrades[card]).toBeUndefined();
 expect(forestGrowth(next)!.universals.windTome).toBeUndefined();
 expect(forestGrowth(next)!.universalRuntime).toEqual(forestGrowth(s)!.universalRuntime);
 expect(setUniversalActive(next,"windTome",true)).toBe(false);
 expect(eligibleForest(next,"positive").some(c=>c.id===card)).toBe(true);
});
