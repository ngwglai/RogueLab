import {describe,it,expect,vi} from "vitest";
import {createRun} from "../src/core/create";
import {CHAPTER_TERRAIN_04,terrainRocks04} from "../src/data/chapterTerrain04";
import {initializeTerrain04,terrainSegmentClear04,terrainBoundaryFits04} from "../src/core/chapterTerrain04";
import {move} from "../src/core/math";
import {World} from "../src/core/world";
import {CASTLE_RULESET} from "../src/data/castleMap";

describe("04 terrain candidate",()=>{
 for(const map of ["forest","cavern","garden","castle"] as const)it(map+" connects every gate to the spawn and leaves its encounter floor accessible",()=>{
  const layout=CHAPTER_TERRAIN_04[map];
  const s=createRun("standard","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
  const rng=s.rng;
  initializeTerrain04(s,map);
  expect(s.rng).toBe(rng);
  expect(s.rocks.length).toBeGreaterThanOrEqual(terrainRocks04(map).length);
  const w=new World(s);
  expect(w.s.player).toMatchObject(layout.spawn);
  const pass=(a:{x:number;y:number},b:{x:number;y:number})=>terrainBoundaryFits04(map,b,38)&&terrainSegmentClear04(a,b,38,w.s.rocks);
  const pack=(x:number,y:number)=>y*60+x;
  const cell=(p:{x:number;y:number})=>[Math.round(p.x/60),Math.round(p.y/60)] as const;
  const xy=(x:number,y:number)=>({x:x*60,y:y*60});
  const [x,y]=cell(layout.spawn),q=[[x,y]],seen=new Set([pack(x,y)]);
  for(let i=0;i<q.length;i++){
   const [a,b]=q[i];
   for(const [u,v] of [[a+1,b],[a-1,b],[a,b+1],[a,b-1]]){
    if(!pass(xy(a,b),xy(u,v))||seen.has(pack(u,v)))continue;
    seen.add(pack(u,v));q.push([u,v]);
   }
  }
  for(const p of [...layout.mouths,layout.arena.center])expect(seen.has(pack(...cell(p)))).toBe(true);
  const solid=terrainRocks04(map)[0], probe={x:solid.x-solid.r-22,y:solid.y};
  move(probe,12,0,16,w.s.rocks);
  expect(probe.x).toBeLessThanOrEqual(solid.x-solid.r-16+1e-7);
  for(const c of w.s.environment!.crystals)expect(w.s.rocks.find(o=>o.crystalId===c.id)).toMatchObject({x:c.x,y:c.y});
 });
});

import {moveForestPlayer} from "../src/core/forestGeometry";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
it("claims only newly started authored runs and rejects a same-id stripped marker",()=>{
 vi.stubEnv("MODE","chapter-complete");
 vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 try{
  const start=(id:string)=>nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:183,id},"chapters-v2");
  const old=start("0".repeat(31)+"1");expect(old.current?.chapterTerrain04).toBeUndefined();
  vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");
  const slot=start("0".repeat(31)+"2");
  expect(slot.current?.chapterTerrain04).toBe("chapter-terrain-04-v1");
  expect(decodeChapterRun(JSON.parse(JSON.stringify(old.current)),"chapters-v2").chapterTerrain04).toBeUndefined();
  const s=decodeChapterRun(JSON.parse(JSON.stringify(slot.current)),"chapters-v2");
  moveForestPlayer(s,-1500,0);
  expect(terrainBoundaryFits04("forest",s.player,16)).toBe(true);
  expect(nextChapterSlot(slot,slot.revision,{kind:"save",run:s},"chapters-v2").current?.chapterTerrain04).toBe(s.chapterTerrain04);
  delete s.chapterTerrain04;
  expect(()=>nextChapterSlot(slot,slot.revision,{kind:"save",run:s},"chapters-v2")).toThrow();
 }finally{vi.unstubAllEnvs();}
});

import {MASTERY} from "../src/data/cards/starlight";
import {syncForestGrowth} from "../src/core/forestGrowth";
import {synthesizePrivateMastery} from "../src/core/forestMasteryRules";
it("keeps actual flight and blink inside the concave border, without turning flight into ground movement",()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");
 try{
  const slot=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:183,id:"b".repeat(32)},"chapters-v2");
  const mastery=(side:"warrior"|"mage")=>{
   const s=structuredClone(slot.current!);
   for(const id of MASTERY[side].parts)s.player.upgrades[id]=1;
   syncForestGrowth(s);
   return new World(synthesizePrivateMastery(s,side)!);
  };
  const a=mastery("warrior"),pole=terrainRocks04("forest")[0];
  Object.assign(a.s.player,{x:pole.x,y:pole.y});
  moveForestPlayer(a.s,pole.r+25,0);
  expect(a.s.player.x).toBeCloseTo(pole.x+pole.r+25);
  Object.assign(a.s.player,{x:420,y:1790});
  for(let i=0;i<80;i++)a.step(1/60,{x:-1,y:0,aim:{x:0,y:1790}});
  expect(terrainBoundaryFits04("forest",a.s.player,16)).toBe(true);
  expect(a.s.player.x).toBeLessThan(420);
  const b=mastery("mage");
  Object.assign(b.s.player,{x:350,y:1790,dx:-1,dy:0});
  expect(terrainBoundaryFits04("forest",b.s.player,16)).toBe(true);
  b.step(1/60,{x:0,y:0,dash:true,dashAim:{x:-1,y:0},aim:{x:0,y:1790}});
  expect(b.s.player.x).toBe(350);expect(b.s.player.dashCd).toBe(0);
  Object.assign(b.s.player,{x:1800,y:1800});
  b.step(1/60,{x:0,y:0,dash:true,dashAim:{x:1,y:0},aim:{x:1800,y:1790}});
  expect(b.s.player.x).toBeGreaterThan(1900);expect(b.s.player.dashCd).toBeGreaterThan(0);
 }finally{vi.unstubAllEnvs();}
});
