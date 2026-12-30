import {describe,expect,it,vi} from "vitest";
import {MASTERY} from "../src/data/cards/starlight";
import {World} from "../src/core/world";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {syncForestGrowth,growthStats} from "../src/core/forestGrowth";
import {synthesizePrivateMastery,removePrivateMastery} from "../src/core/forestMasteryRules";
import {eligibleForest} from "../src/core/forestCards";
import {spawn} from "../src/core/director";
import type {Run} from "../src/core/types";

const lane="chapters-v2" as const;
const aim={x:3000,y:1800};
const frame={x:1,y:0,aim};
function base(){
 const initial=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:4027,id:"f".repeat(32)},lane);
 const s=new World(structuredClone(initial.current!)).s;
 s.rocks=[];s.player.x=1800;s.player.y=1800;s.player.invincible=0;
 return s;
}
function components(s:Run,side:"warrior"|"mage"){
 // Deliberate isolated ownership fixture: these cards must not be in today's public pool.
 for(const key of MASTERY[side].parts)s.player.upgrades[key]=1;
 syncForestGrowth(s);
 return s;
}
function find(s:Run,side:"warrior"|"mage"){return synthesizePrivateMastery(components(s,side),side)!;}
function restored(s:Run){
 return new World(decodeChapterRun(structuredClone(s),lane));
}
describe("private mastery runtime, closed public pool",()=>{
 it("requires five distinct same-series components and atomically replaces them once",()=>{
   const s=components(base(),"warrior"),u=s.player.upgrades,m=MASTERY.warrior;
   u[m.parts[0]]=2; expect(synthesizePrivateMastery(s,"warrior")).toBeUndefined();
   delete u[m.parts[0]]; expect(synthesizePrivateMastery(s,"warrior")).toBeUndefined();
   u[m.parts[0]]=1;u[MASTERY.mage.parts[3]]=1;
   expect(synthesizePrivateMastery(s,"warrior")).toBeUndefined();
   components(s,"mage"); expect(synthesizePrivateMastery(s,"warrior")).toBeUndefined();
   expect(synthesizePrivateMastery(s,"mage")).toBeUndefined();
   for(const id of MASTERY.mage.parts)delete u[id];
   syncForestGrowth(s);
   const b=growthStats(s)!, n=find(s,"warrior"),a=growthStats(n)!;
   expect(a.power).toBeGreaterThan(b.power);
   expect(a.weaponFrequency).toBeGreaterThan(b.weaponFrequency);
   expect(a.speed).toBeGreaterThan(b.speed);
   expect(a.attackRange).toBeGreaterThan(b.attackRange);
   expect(a.cooldownMultiplier).toBeLessThan(b.cooldownMultiplier);
   expect(n.player.upgrades[m.result]).toBe(1);expect(m.parts.every(x=>!Object.hasOwn(n.player.upgrades,x))).toBe(true);
   expect(m.parts.every(x=>u[x]===1)).toBe(true);
   expect(n.journey!.gold).toBe(s.journey!.gold);expect(n.rng).toBe(s.rng);
   expect(restored(n).s.player.upgrades[m.result]).toBe(1);
   expect(synthesizePrivateMastery(n,"warrior")).toBeUndefined();
   expect(eligibleForest(s,"positive").some(x=>x.id.startsWith("mastery_"))).toBe(false);
   const forged=structuredClone(n);forged.player.upgrades[MASTERY.mage.result]=1;
   expect(()=>decodeChapterRun(forged,lane)).toThrow();
   vi.stubEnv("DEV",false);
   try {expect(()=>decodeChapterRun(n,lane)).toThrow();} finally {vi.unstubAllEnvs();}
 });
 it("flies through ground obstruction while contact damage remains; removal lands or refuses atomically",()=>{
   const s=find(base(),"warrior");
   s.rocks.push({x:1850,y:1800,r:30});
   const plain=restored(base());plain.s.rocks=structuredClone(s.rocks);
   const w=restored(s);
   for(let i=0;i<24;i++){plain.step(1/60,frame);w.step(1/60,frame);}
   expect(plain.s.player.x).toBeLessThan(1834);expect(w.s.player.x).toBeGreaterThan(1900);
   const c=spawn(w,"crawler",{x:w.s.player.x+3,y:w.s.player.y})!;
   const hp=w.s.player.hp;w.step(1/60,{x:0,y:0,aim});
   expect(w.s.player.hp).toBeLessThan(hp);
   expect(Math.hypot(c.x-w.s.player.x,c.y-w.s.player.y)).toBeLessThan(c.r+16);
   w.s.player.x=1850;w.s.player.y=1800;
   const grounded=removePrivateMastery(w.s)!;
   expect(Math.hypot(grounded.player.x-1850,grounded.player.y-1800)).toBeGreaterThan(46);
   expect(grounded.player.upgrades[MASTERY.warrior.result]).toBeUndefined();
   expect(MASTERY.warrior.parts.every(id=>grounded.player.upgrades[id]===undefined)).toBe(true);
   expect(restored(grounded).s.player.x).toBe(grounded.player.x);
   // A deliberately obstructed geometry negative, not a claim about authored map reachability.
   w.s.rocks=[{x:1850,y:1800,r:300}];const before=structuredClone(w.s);
   expect(removePrivateMastery(w.s)).toBeUndefined();expect(w.s).toEqual(before);
 });
 it("checks blink feet and real recharge, then keeps debt through removal and native readback",()=>{
   const s=find(base(),"mage"),w=restored(s),p=w.s.player;
   const x=p.x;
   w.step(1/60,{...frame,dash:true});
   expect(p.x-x).toBeGreaterThan(s.player.speed*.18*4);expect(p.dash).toBe(0);
   expect(p.invincible).toBeCloseTo(.3,8);expect(p.dashCd).toBeCloseTo(2.7,8);
   const hp=p.hp;w.hurt(20);expect(p.hp).toBe(hp);
   const landed=p.x;w.step(1/60,{x:0,y:0,aim,dash:true});expect(p.x).toBe(landed);
   const ground=restored(removePrivateMastery(w.s)!);expect(ground.s.player.dashCd).toBe(p.dashCd);
   ground.step(1/60,{x:0,y:0,aim,dash:true});expect(ground.s.player.dash).toBe(0);
   for(let i=0;i<161;i++)ground.step(1/60,{x:0,y:0,aim});
   ground.step(1/60,{...frame,dash:true});expect(ground.s.player.dash).toBeGreaterThan(0);
   const blocked=restored(s);blocked.s.rocks=[{x:landed,y:p.y,r:35}];
   blocked.step(1/60,{x:0,y:0,aim,dash:true});
   expect(blocked.s.player.x).toBe(x);expect(blocked.s.player.dashCd).toBe(0);expect(blocked.s.player.invincible).toBe(0);
 });
});
