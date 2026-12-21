import {it,expect} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {forestGrowth} from "../src/core/forestGrowthState";
import {placeDrop} from "../src/core/drops";
import {addExperienceGem} from "../src/core/gems";
import {DEFAULT_PROFILE,validateRun} from "../src/services/storage";
const make=(seed=881)=>new World(begin(createRun("standard","ranger",seed,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
const aim={x:2250,y:1800};
const idle={x:0,y:0,aim};
const start={...idle,dash:true,dashAim:{x:1,y:0}};
const dist=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
it("long dash adds 25% real path without changing dash duration, time protection or cooldown",()=>{
 const normal=make(), more=make();
 expect(grantForestCard(more.s,"long_dash","positive")).toBe(true);
 const base=normal.s.player.x;
 normal.step(1/60,start);more.step(1/60,start);
 expect(normal.s.player.invincible).toBe(more.s.player.invincible);expect(more.s.player.dash).toBe(.18);
 for(let n=0;n<14;n++){
  normal.step(1/60,idle);more.step(1/60,idle);
  expect(normal.s.player.dash).toBe(more.s.player.dash);
  expect(normal.s.player.dashCd).toBe(more.s.player.dashCd);
 }
 const a=normal.s.player.x-base,b=more.s.player.x-base;
 expect(a).toBeGreaterThan(110);
 expect(b/a).toBeCloseTo(1.25,10);
 expect(validateRun(more.s).player.upgrades.long_dash).toBe(1);
});
it("active dash attracts both real kinds within 4× radius, keeps out-of-range items stable and validates save",()=>{
 const ordinary=make(888), equipped=make(888);
 expect(grantForestCard(equipped.s,"distant_pickup","positive")).toBe(true);
 for(const w of [ordinary,equipped]){
  addExperienceGem(w.s,{x:1970,y:1900},5);addExperienceGem(w.s,{x:2280,y:1900},5);
  placeDrop(w.s,{x:1970,y:1900},"positive",1);placeDrop(w.s,{x:2280,y:1900},"negative",1);
 }
 const near={x:1970,y:1900},far={x:2280,y:1900};
 ordinary.step(1/60,start);equipped.step(1/60,start);
 expect(dist(ordinary.s.gems[0],near)).toBe(0);
 expect(dist(ordinary.s.rewardDrops![0],near)).toBe(0);
 expect(dist(equipped.s.gems[0],near)).toBeCloseTo(460/60,6);
 expect(dist(equipped.s.rewardDrops![0],near)).toBeCloseTo(460/60,6);
 expect(dist(equipped.s.gems[1],far)).toBe(0);
 expect(dist(equipped.s.rewardDrops![1],far)).toBe(0);
 const resumed=new World(validateRun(equipped.s));expect(resumed.s.player.dash).toBe(equipped.s.player.dash);
 expect(resumed.s.player.upgrades.distant_pickup).toBe(1);
 // Status and true p.dash survive, so the current tiny attraction proceeds without a second acquisition.
 const prior={...resumed.s.gems[0]};
 resumed.step(1/60,idle);
 expect(dist(resumed.s.gems[0],prior)).toBeCloseTo(460/60,6);
 for(let i=0;i<18&&resumed.s.player.dash>0;i++)resumed.step(1/60,idle);
 expect(resumed.s.player.dash).toBe(0);
 // Translation during active dash legitimately brought the initially far drop into the wider circle.
 // Once the dash ends, its newly reached location freezes outside the normal magnet.
 const retained={...resumed.s.rewardDrops!.find(d=>d.kind==="negative")!};
 expect(dist(retained,resumed.s.player)).toBeGreaterThan(100);
 expect(dist(retained,resumed.s.player)).toBeLessThan(400);
 for(let i=0;i<5;i++)resumed.step(1/60,idle);
 expect(dist(resumed.s.rewardDrops!.find(d=>d.kind==="negative")!,retained)).toBe(0);
});
it("both cards are natural candidates, a legal weighted pick persists and no longer appears when owned",()=>{
 const wanted=["long_dash","distant_pickup"];
 for(const cid of wanted){
  let success=false;
  for(let seed=1;seed<=180;seed++){
   const w=make(seed);
   placeDrop(w.s,w.s.player,"positive",1);w.step(1/60,idle);
   if(!w.s.choices.includes(cid)) continue;
   expect(w.choose(cid)).toBe(true);
   expect(w.s.player.upgrades[cid]).toBe(1);
   const stored=validateRun(w.s);
   expect(stored.player.upgrades[cid]).toBe(1);
   expect(eligibleForest(stored,"positive").some(c=>c.id===cid)).toBe(false);
   success=true;break;
  }
  expect(success).toBe(true);
 }
 const old=new World(begin(createRun("standard","ranger",182),DEFAULT_PROFILE));
 expect(grantForestCard(old.s,"long_dash","positive")).toBe(false);
 expect(grantForestCard(old.s,"distant_pickup","positive")).toBe(false);
 expect(forestGrowth(validateRun(old.s))).toBeUndefined();
});
