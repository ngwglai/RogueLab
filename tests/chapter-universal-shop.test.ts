import {expect,it,vi} from "vitest";
import {chapterWeaponClickGuard,chapterWeaponQuotes,buyChapterWeapon} from "../src/core/chapterUniversalShop";
import {PRIVATE_CHAPTERS,PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {readChapterProgress} from "../src/core/chapterProgress";
import {activeUniversalWeapons,forestGrowth} from "../src/core/forestGrowthState";
import {grantForestCard,setUniversalActive} from "../src/core/forestRewards";
import {DEFAULT_PROFILE} from "../src/services/storage";
import {begin,price,equippedWeaponRank} from "../src/core/market";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {
  CHAPTER_V2_DATABASE,decodeChapterRun,emptyChapterSlot,nextChapterSlot,
  readChapterForestPair,updateChapterForestPair,
} from "../src/services/expeditionStorage";
import {FOREST_WEAPONS,universalIds} from "../src/data/cards/starlight";

const lane="chapters-v2" as const;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const archive=()=>({...emptyChapterSlot(),progress:readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((chapter,i)=>(
 {id:id(1000+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797}
))})});
const create=(chapter:typeof PRIVATE_CHAPTERS[number]="forest",hero:typeof PRIVATE_CHAPTER_HEROES[number]="ranger",n=27)=>
 nextChapterSlot(archive(),0,{kind:"start",chapter,hero,mode:"standard",seed:n,id:id(n)},lane);
const hydrate=(s:unknown)=>new World(decodeChapterRun(structuredClone(s),lane));
const paid=(w:World,weapon:"orbitalSatellite"|"smite")=>{
 expect(grantForestCard(w.s,FOREST_WEAPONS[weapon].card,"positive")).toBe(true);
 return chapterWeaponQuotes(w.s).find(q=>q.id===weapon)!;
};

for(const chapter of PRIVATE_CHAPTERS)it(chapter+" real Chapter World quotes only legitimate universals for each of its five heroes",()=>{
 for(const hero of PRIVATE_CHAPTER_HEROES){
  const slot=create(chapter,hero),w=hydrate(slot.current),s=w.s;
  const oldForge=structuredClone(s.journey!.offers),oldProfession=structuredClone(s.player.weapons);
  expect(chapterWeaponQuotes(s)).toEqual([]);
  const q=paid(w,"orbitalSatellite");
  expect(q).toMatchObject({runId:s.recordId,id:"orbitalSatellite",name:"星轨卫星",tier:1,cost:180,affordable:false});
  expect(activeUniversalWeapons(s)).toEqual([{id:"orbitalSatellite",tier:1,enabled:true}]);
  const before=s.journey!.gold;
  expect(buyChapterWeapon(s,q)).toBe(false);
  expect(s.journey!.gold).toBe(before);
  // Focus fixture, not a natural gold run: add real ordinary kills to earn just the purchase difference.
  for(let j=0;s.journey!.gold<180&&j<12;j++){
   const p=s.player,e=spawn(w,"crawler",{x:p.x+50,y:p.y+40});
   expect(e).toBeDefined();
   w.damage(e!,1e6,"fixture-ordinary-hit",false,p,{kind:"hit",damageType:"attack"});
   w.step(1/60,{x:0,y:0});
   if(s.phase==="upgrade")expect(w.choose(s.choices[0])).toBe(true);
  }
  expect(s.journey!.gold).toBeGreaterThanOrEqual(180);
  const start=s.journey!.gold;
  expect(buyChapterWeapon(s,q)).toBe(true);expect(buyChapterWeapon(s,q)).toBe(false);
  expect(equippedWeaponRank(s,q.id)).toBe(2);expect(s.journey!.gold).toBe(start-180);
  expect(s.journey!.rolls).toBe(0);
  expect(s.journey!.offers).toEqual(oldForge);
  expect(s.player.weapons).toEqual(oldProfession);
  const saved=nextChapterSlot(slot,slot.revision,{kind:"save",run:s},lane);
  expect(chapterWeaponQuotes(hydrate(saved.current).s)[0]).toMatchObject({tier:2,cost:280});
 }
});

it("all eight real catalogue weapons share the same equipped-only quote contract",()=>{
 for(const weapon of universalIds){
  const w=hydrate(create().current),s=w.s;
  s.journey!.gold=500;
  expect(grantForestCard(s,FOREST_WEAPONS[weapon].card,"positive")).toBe(true);
  const [row]=chapterWeaponQuotes(s);
  expect(row).toMatchObject({id:weapon,name:FOREST_WEAPONS[weapon].name,tier:1,cost:180,affordable:true});
  expect(buyChapterWeapon(s,row)).toBe(true);
  expect(chapterWeaponQuotes(hydrate(s).s)[0]).toMatchObject({id:weapon,tier:2,cost:280});
 }
});

it("rejects absent/disabled/max/foreign quotes and raw mismatches, preserving old pricing, refund, and accidental double-click protection",()=>{
 const w=hydrate(create().current),s=w.s,g=s.journey!;
 g.gold=1000;g.ranks.smith=1;g.ranks.salvage=1; // Explicit focused existing-rank unit case.
 const q=paid(w,"orbitalSatellite");
 expect(q.cost).toBe(175);
 const other=hydrate(create("forest","ranger",28).current);
 expect(buyChapterWeapon(other.s,q)).toBe(false);
 expect(setUniversalActive(s,q.id,false)).toBe(true);
 expect(chapterWeaponQuotes(s)).toEqual([]);
 expect(buyChapterWeapon(s,q)).toBe(false);
 expect(setUniversalActive(s,q.id,true)).toBe(true);
 expect(buyChapterWeapon(s,{...q,id:"smite"})).toBe(false);
 expect(buyChapterWeapon(s,{...q,cost:1})).toBe(false);
 const shuffled=hydrate(s);delete shuffled.s.player.upgrades.universal_orbital_satellite;
 expect(chapterWeaponQuotes(shuffled.s)).toEqual([]);
 expect(buyChapterWeapon(shuffled.s,q)).toBe(false);
 const ordinary=begin(createRun("standard","ranger",17),DEFAULT_PROFILE);
 expect(chapterWeaponQuotes(ordinary)).toEqual([]);
 expect(buyChapterWeapon(ordinary,q)).toBe(false);
 const press=chapterWeaponClickGuard();
 expect(press(s,q,100)).toBe(true);
 expect(press(s,q,101)).toBe(false);
 const second=chapterWeaponQuotes(s)[0];
 expect(second).toMatchObject({tier:2,cost:272});
 expect(press(s,second,239)).toBe(false);
 expect(g.gold).toBe(825);
 expect(press(s,second,521)).toBe(true);
 expect(g.gold).toBe(598); // 1000 -175 -272 +45 at tier 3, once.
 const top=chapterWeaponQuotes(s)[0];
 expect(top).toMatchObject({tier:3,cost:null,affordable:false});
 expect(press(s,top,1300)).toBe(false);
 expect(g.gold).toBe(598);expect(price(s,q.id)).toBe(Infinity);
});

function transactionalV2(){
 const disk=new Map<string,unknown>();let tail=Promise.resolve(),commits=0;
 vi.stubGlobal("indexedDB",{open(n:string,v:number){
  expect(n).toBe(CHAPTER_V2_DATABASE);expect(v).toBe(1);
  const req={result:{transaction(store:string,mode:string){
   expect(store).toBe("chapters");
   const prior=tail;let release=()=>{};tail=new Promise<void>(ok=>release=ok);
   let aborted=false;
   const reads:{key:string;result:unknown;onsuccess?:()=>void}[]=[], pending=new Map<string,unknown>();
   const tx={oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,
    abort(){aborted=true;},
    objectStore(name:string){
     expect(name).toBe("chapters");return {
      get(key:string){const request={key,result:undefined};reads.push(request);return request;},
      put(value:unknown,key:string){expect(mode).toBe("readwrite");pending.set(key,structuredClone(value));},
     };
    }};
   void prior.then(()=>{
    for(const read of reads){read.result=structuredClone(disk.get(read.key));read.onsuccess?.();}
    if(aborted)tx.onabort?.();else{
     if(pending.size){commits++;for(const [key,value] of pending)disk.set(key,value);}
     tx.oncomplete?.();
    }
    release();
   });return tx;
  }},onsuccess:undefined as (()=>void)|undefined};
  queueMicrotask(()=>req.onsuccess?.());return req;
 }});
 return {disk,commits:()=>commits};
}

it("one persisted tier-two debit wins against a competing same-revision tab; both actual v2 keys and backup survive re-open",async()=>{
 const model=transactionalV2();
 try{
  const started=await updateChapterForestPair(0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:27,id:id(27)});
  const w=hydrate(started.campaign.current);w.s.journey!.gold=500;
  paid(w,"smite");
  const owned=await updateChapterForestPair(started.campaign.revision,{kind:"save",run:w.s});
  const a=hydrate(owned.campaign.current),b=hydrate(owned.campaign.current),first=chapterWeaponQuotes(a.s)[0],second=chapterWeaponQuotes(b.s)[0];
  expect(buyChapterWeapon(a.s,first)).toBe(true);expect(buyChapterWeapon(b.s,second)).toBe(true);
  const results=await Promise.allSettled([
    updateChapterForestPair(owned.campaign.revision,{kind:"save",run:a.s}),
    updateChapterForestPair(owned.campaign.revision,{kind:"save",run:b.s}),
  ]);
  expect(results.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const restored=await readChapterForestPair();
  expect([...model.disk.keys()].sort()).toEqual(["campaign","forest-continuation-v1"]);
  expect(model.commits()).toBe(3);
  expect(restored.campaign.revision).toBe(3);
  expect(restored.continuation).toEqual(owned.continuation);
  expect(restored.campaign.current?.journey?.gold).toBe(320);
  expect(chapterWeaponQuotes(hydrate(restored.campaign.current).s)[0]).toMatchObject({id:"smite",tier:2});
  expect(forestGrowth(restored.campaign.backup!)?.universals.smite?.tier).toBe(1);
 }finally{vi.unstubAllGlobals();}
});

it("gear toggle frees only its real slot and stops damage; restoring keeps its existing tier",async()=>{
  const {applyChapterShopQuote,chapterWeaponToggles}=await import("../src/core/chapterShopActions");
  let w=hydrate(create().current),s=w.s;
  s.rocks=[];
  s.journey!.gold=1000;
  const quote=paid(w,"smite");
  expect(buyChapterWeapon(s,quote)).toBe(true);
  for(const id of ["orbitalSatellite","meteorRain"] as const)
    expect(grantForestCard(s,FOREST_WEAPONS[id].card,"positive")).toBe(true);
  const toggle=()=>chapterWeaponToggles(s).find(x=>x.quote.id==="smite")!;
  expect(applyChapterShopQuote(s,toggle().quote)).toBe(true);
  expect(forestGrowth(s)!.universals.smite).toEqual({tier:2,enabled:false});
  expect(grantForestCard(s,FOREST_WEAPONS.ironHammer.card,"positive")).toBe(true);
  expect(toggle().ready).toBe(false);
  const before=structuredClone(s);
  expect(applyChapterShopQuote(s,toggle().quote)).toBe(false);
  expect(s).toEqual(before);
  w=hydrate(s);s=w.s;
  const damage=()=>s.stats.bySource[FOREST_WEAPONS.smite.card]??0;
  const e=spawn(w,"crawler",{x:s.player.x+80,y:s.player.y})!;
  Object.assign(e,{hp:100000,maxHp:100000,speed:0});
  for(let i=0;i<32;i++)w.step(1/60,{x:0,y:0});
  expect(damage()).toBe(0);
  expect(applyChapterShopQuote(s,chapterWeaponToggles(s).find(x=>x.quote.id==="ironHammer")!.quote)).toBe(true);
  expect(applyChapterShopQuote(s,toggle().quote)).toBe(true);
  for(let i=0;i<32;i++)w.step(1/60,{x:0,y:0});
  expect(damage()).toBeGreaterThan(0);
  expect(forestGrowth(s)!.universals.smite).toEqual({tier:2,enabled:true});
});
