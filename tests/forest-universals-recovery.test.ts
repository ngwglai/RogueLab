import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {begin,buy} from "../src/core/market";
import {grantForestCard,setUniversalActive} from "../src/core/forestRewards";
import {forestGrowth,FOREST_RULESET,validGrowthState} from "../src/core/forestGrowthState";
import {stepForestUniversalWeapons,type ForestUniversalPort} from "../src/core/forestUniversalWeapons";
import {FOREST_WEAPONS,universalIds,type UniversalWeaponId} from "../src/data/cards/starlight";
import type {Enemy,Profile,Vec} from "../src/core/types";
const init=()=>begin(Object.assign(createRun("standard","ranger",31),{ruleset:FOREST_RULESET}),{version:1,records:[],unlocks:[],best:0} as Profile);
function practice(id:UniversalWeaponId,blocked=false){
  const s=init(),g=forestGrowth(s)!,w=FOREST_WEAPONS[id],d=id==="orbGuard"?97:180;
  const e={x:1800+d,y:1800,id:s.nextId++,hp:1e5,maxHp:1e5,r:20,kind:"crawler"} as Enemy;
  s.enemies=[e];expect(grantForestCard(s,w.card,"positive")).toBe(true);
  const calls:{raw:number;kind:string;credit:string;id:number;at:number}[]=[];
  const port:ForestUniversalPort={
    nearby:(o,r)=>s.enemies.filter(e=>Math.hypot(o.x-e.x,o.y-e.y)<=r),
    damage:(e,a,credit)=>{e.hp-=a.raw;calls.push({raw:a.raw,kind:a.kind,credit,id:a.id,at:s.time});},
    obstacles:()=>blocked?[{x:1890,y:1786,r:58}]:[],tempo:1,
  };
  const run=(n:number)=>{for(let i=0;i<n;i++){s.time+=1/60;stepForestUniversalWeapons(s,1/60,port);}};
  return {s,g,w,e,calls,port,run};
}
for(const id of universalIds)it(id+" creates real typed hits on live local targets and reloads a valid state",()=>{
 const arm=practice(id);
 arm.run(155);
 expect(arm.calls.length).toBeGreaterThan(0);
 for(const c of arm.calls){expect(c.raw).toBeCloseTo(58*arm.w.coefficient);expect(c.kind).toBe(arm.w.damageType);expect(c.credit).toBe(arm.w.card);expect(c.id).toBeLessThan(arm.s.nextId);}
 expect(validGrowthState(structuredClone(arm.s))).toBe(true);
});
it("laser, hammer and wind are physically blocked by a real solid and do not generate a false hit",()=>{
 for(const id of ["orbitalSatellite","ironHammer","windTome"] as const){const a=practice(id,true);a.run(150);expect(a.calls).toEqual([]);}
});
it("one armed attack record per autonomous action and no continuation after forced disable",()=>{
 const a=practice("swordArray");
 a.run(13);expect(a.calls).toHaveLength(0);
 expect(a.g.universalRuntime?.effects).toHaveLength(12);
 expect(new Set(a.g.universalRuntime?.effects.map(e=>e.attack.id)).size).toBe(1);
 expect(setUniversalActive(a.s,"swordArray",false)).toBe(true);
 a.run(160);expect(a.calls).toHaveLength(0);
 expect(a.g.universalRuntime?.effects).toEqual([]);expect(validGrowthState(a.s)).toBe(true);
});
it("smite chooses actual highest HP, never retargets during telegraph, and can only upgrade already-earned weapon",()=>{
 const a=practice("smite");
 const weak={...a.e,id:a.s.nextId++,hp:1,x:1790,y:1800};
 a.s.enemies.push(weak);
 const j=a.s.journey!;j.gold=500;
 expect(buy(a.s,"orbGuard")).toBe(false);
 expect(buy(a.s,"smite")).toBe(true);expect(j.gold).toBe(320);
 a.run(1);expect(a.g.universalRuntime?.effects[0].target).toBe(a.e.id);
 a.e.hp=0;a.run(35);expect(a.calls).toHaveLength(0);
});
it("a mature target may be hit at its own boundary, but never skips an intervening unrelated blocker",()=>{
 const ids=["orbitalSatellite","ironHammer","windTome"] as const;
 for(const id of ids){
   const a=practice(id);
   a.port.obstacles=()=>[a.e];
   a.run(150);expect(a.calls.length).toBeGreaterThan(0);
   const b=practice(id);
   b.port.obstacles=()=>[{x:1888,y:1791,r:41},b.e];
   b.run(150);expect(b.calls).toEqual([]);
   const c=practice(id);
   c.port.obstacles=()=>[{x:c.e.x-35,y:c.e.y,r:35}];
   c.run(150);expect(c.calls).toEqual([]);
 }
});
it("restoring an effect with an unrelated weapon shape or phantom strike grouping fails",()=>{
 const a=practice("smite");a.run(1);
 expect(validGrowthState(a.s)).toBe(true);
 const bad=structuredClone(a.s);bad.journey!.growth!.universalRuntime!.effects[0].tag="curtain";
 expect(validGrowthState(bad)).toBe(false);
 const broken=structuredClone(a.s);broken.journey!.growth!.universalRuntime!.clocks.smite!.cycle=a.s.nextId+3;
 expect(validGrowthState(broken)).toBe(false);
});
