import { expect,test } from "vitest";
import {CASTLE_PILLARS} from "../src/data/castleMap";
import {buildMoonPlan,moonRingHits,sweepMoonRing,validateMoonRoute} from "../src/core/castleMoonRings";
test("real authored hall pillars preserve a reachable and deterministic opening through the entire shrink chain",()=>{
 const origin={x:1800,y:1800}, a={player:{x:2050,y:1940,r:16}, speed:205,solids:CASTLE_PILLARS,width:3600,height:3600};
 const plan=buildMoonPlan(origin,a,true,75)!;
 expect(plan.rings).toHaveLength(4);
 expect(new Set(plan.rings.map(x=>x.gap)).size).toBeGreaterThan(1);
 expect(validateMoonRoute(plan,a)).toBe(true);
 expect(plan).toEqual(buildMoonPlan(origin,a,true,75));
 const ring=plan.rings[0],t=(ring.start+ring.end)/2,d=(ring.from+ring.to)/2;
 expect(moonRingHits(ring,origin,{x:origin.x+Math.cos(ring.gap)*d,y:origin.y+Math.sin(ring.gap)*d,r:16},t)).toBe(false);
 expect(moonRingHits(ring,origin,{x:origin.x-Math.cos(ring.gap)*d,y:origin.y-Math.sin(ring.gap)*d,r:16},t)).toBe(true);
 expect(validateMoonRoute({...plan,route:[a.player,CASTLE_PILLARS[0]]},a)).toBe(false);
});
test("blocked/too slow requests emit no unsafe rings and high-speed sweeps hit",()=>{
 const c={x:1800,y:1800},p={x:2000,y:1800,r:16};
 expect(buildMoonPlan(c,{player:p,width:3600,height:3600,solids:[{...p,r:30}],speed:205},false,1)).toBeUndefined();
 expect(buildMoonPlan(c,{player:p,width:3600,height:3600,solids:[],speed:0},false,1)).toBeUndefined();
 const r={id:2,start:0,end:1,from:200,to:201,gap:Math.PI,halfGap:.35,band:7,hit:false};
 expect(sweepMoonRing(r,c,{x:1900,y:1800,r:16},{x:2100,y:1800,r:16},.2,.3)).toBe(true);
 expect(sweepMoonRing(r,c,{x:1700,y:1800,r:16},{x:1500,y:1800,r:16},.2,.3)).toBe(false);
});
