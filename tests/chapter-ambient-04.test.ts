import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {initializeTerrain04} from "../src/core/chapterTerrain04";
import {AMBIENT_DEPTH_04,AMBIENT_LIMIT_04,paintChapterAmbient04,sampleChapterAmbient04} from "../src/render/chapterAmbient04";
import {castleTollByOrdinal,castleBellView} from "../src/core/castleBells";
import {CASTLE_RULESET} from "../src/data/castleMap";

const full={x:0,y:0,w:3600,h:3600};
it.each([["forest",["firefly","leaf"]],["cavern",["crystal"]],["garden",["bubble","petal"]],["castle",["lantern"]]] as const)
("keeps %s world-anchored, bounded and deterministic under draw, pause, and seed", (map,wanted)=>{
 const s=createRun("standard","ranger",221,undefined,"ward",map,map==="castle"?CASTLE_RULESET:undefined);
 expect(sampleChapterAmbient04(s,full)).toEqual([]);
 initializeTerrain04(s,map);
 s.time=16.28;
 const view=map==="garden"?{x:680,y:650,w:2000,h:850}:full;
 const before=JSON.stringify(s);
 const high=sampleChapterAmbient04(s,view),low=sampleChapterAmbient04(s,view,true);
 expect(new Set(high.map(x=>x.kind))).toEqual(new Set(wanted));
 expect(high.length).toBeLessThanOrEqual(AMBIENT_LIMIT_04.high);
 expect(low).toEqual(high.slice(0,AMBIENT_LIMIT_04.low));
 const scaled=sampleChapterAmbient04(s,{x:10000,y:10000,w:800,h:480});
 expect(scaled).toEqual([]);
 expect(sampleChapterAmbient04(s,view)).toEqual(high);
 expect(sampleChapterAmbient04(structuredClone(s),view)).toEqual(high);
 const other=createRun("standard","ranger",222,undefined,"ward",map,map==="castle"?CASTLE_RULESET:undefined);
 initializeTerrain04(other,map);other.time=s.time;expect(sampleChapterAmbient04(other,view)).not.toEqual(high);
 expect(high.every(m=>m.alpha<.27&&m.size<=29)).toBe(true);
 let calls=0,g:unknown;
 g=new Proxy({}, {get(){return ()=>{calls++;return g;};}});
 expect(paintChapterAmbient04(g as never,s,view)).toBe(high.length);
 expect(calls).toBeLessThanOrEqual(high.length*10);
 expect(JSON.stringify(s)).toBe(before);
 s.time+=3;
 expect(sampleChapterAmbient04(s,view)).not.toEqual(high);
});
it("reacts locally to the real castle bell, with warning weaker than active and full pause no energy pulse",()=>{
 const s=createRun("standard","ranger",109,undefined,"ward","castle",CASTLE_RULESET);
 initializeTerrain04(s,"castle");
 const toll=castleTollByOrdinal(s.seed,1)!;
 s.time=toll.at+1;
 const a=(n:number)=>{
  s.environment!.castleBell!.elapsed=n;
  const lamps=sampleChapterAmbient04(s,full);
  expect(lamps.length).toBeGreaterThan(0);
  return lamps[0].alpha;
 };
 const idle=a(0);
 const warn=a(toll.at-.5);expect(castleBellView(s)?.stage).toBe("warning");
 const active=a(toll.at+.1);expect(castleBellView(s)?.stage).toBe("active");
 expect(warn).toBeGreaterThan(idle);expect(active).toBeGreaterThan(warn);expect(active).toBeLessThan(.27);
 s.phase="upgrade";
 expect(a(toll.at+.1)).toBe(idle);
 expect(AMBIENT_DEPTH_04).toBeLessThan(0);
});

import {createChapterAmbientLayer04} from "../src/render/chapterAmbient04";
it("one below-actor layer is reused, cleared on viewport/return, and does not own the mask",()=>{
 let created=0,destroyed=0,maskA=0,maskB=0,cleared=0,shown=false,layer:unknown;
 const mask={};
 layer=new Proxy({mask:null}, {get(t,k){
  if(k==="mask")return t.mask;
  return (a:unknown)=>{
   if(k==="setMask"){maskA++;Object.assign(t,{mask:a});}
   if(k==="clearMask"){maskB++;t.mask=null;}
   if(k==="clear")cleared++;
   if(k==="setVisible")shown=!!a;
   if(k==="destroy")destroyed++;
   return layer;
  };
 }});
 const m=createChapterAmbientLayer04({add:{graphics:()=>{created++;return layer;}}} as never);
 const s=createRun("standard","ranger",72,undefined,"ward","forest");
 expect(m.refresh(s,full,undefined)).toBe(0);expect(created).toBe(0);
 initializeTerrain04(s,"forest");
 expect(m.refresh(s,full,mask as never)).toBeGreaterThan(0);
 expect(m.refresh(s,{x:11111,y:11111,w:600,h:400},mask as never)).toBe(0);
 expect([created,maskA,cleared,shown]).toEqual([1,1,2,true]);
 m.hide();expect(shown).toBe(false);expect(cleared).toBe(3);
 m.refresh(s,full,undefined);expect(maskB).toBe(1);
 m.destroy();expect(destroyed).toBe(1);
});
