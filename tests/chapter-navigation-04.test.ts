import {it,expect} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {ai,spawn} from "../src/core/director";
import {terrainBoundaryPath04,terrainRunFits04,initializeTerrain04} from "../src/core/chapterTerrain04";
import {distance} from "../src/core/math";

it("ordinary pursuit routes around an authored Garden fountain",()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,"garden");
 initializeTerrain04(s,"garden");const w=new World(s);
 Object.assign(s.player,{x:1800,y:900,invincible:100});
 const e=spawn(w,"crawler",{x:1800,y:1460})!;
 let deviation=0;
 for(let i=0;i<800;i++){
  ai(w,1/60);deviation=Math.max(deviation,Math.abs(e.x-1800));
  expect(terrainRunFits04(s,e,e.r)).toBe(true);
 }
 expect(deviation).toBeGreaterThan(100);
 expect(distance(e,s.player)).toBeLessThan(85);
});

it("rejects a projectile across a concave cut even with two legal endpoints",()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,"garden");
 initializeTerrain04(s,"garden");const w=new World(s);
 // East terrace is wider than the neighboring north garden. Across its concave shoulder:
 const p={x:3385,y:1145},q={x:3190,y:1050};
 expect(terrainRunFits04(s,p,4)).toBe(true);
 expect(terrainRunFits04(s,q,4)).toBe(true);
 expect(terrainBoundaryPath04(s,p,q,4)).toBe(false);
 const before=s.player.hp;Object.assign(s.player,q);
 w.shoot(p,{x:-1,y:-.487},30,"enemy","archer",true,{r:4,life:3});
 const b=s.bullets[0];b.vx=(q.x-p.x)*60;b.vy=(q.y-p.y)*60;
 w.projectiles(1/60);
 expect(s.player.hp).toBe(before);expect(b.life).toBe(0);
});

import {CASTLE_RULESET} from "../src/data/castleMap";
import {CHAPTER_TERRAIN_04} from "../src/data/chapterTerrain04";
import {encounterPool} from "../src/data/endlessEncounterRoster";
import {terrainSegmentClear04} from "../src/core/chapterTerrain04";
for(const map of ["forest","cavern","garden","castle"] as const)
 it("checks the full cumulative boss roster plus summons at authored "+map+" gates and blocked anchors",()=>{
 const seen=new Set();
 for(const encounter of encounterPool(map))for(const kind of encounter.members){
  const s=createRun("endless","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
  initializeTerrain04(s,map);const w=new World(s);
  const anchors=[...CHAPTER_TERRAIN_04[map].mouths,s.rocks[0]];
  for(const p of anchors){
   const e=spawn(w,kind,p);
   expect(e,kind).toBeDefined();
   expect(terrainRunFits04(s,e!,e!.r)).toBe(true);
   expect(terrainSegmentClear04(e!,e!,e!.r,s.rocks)).toBe(true);
   const child=spawn(w,"crawler",p);
   expect(child).toBeDefined();
   expect(terrainRunFits04(s,child!,child!.r)).toBe(true);
  }
  seen.add(encounter.id);
 }
 expect(seen.size).toBe(({forest:4,cavern:8,garden:12,castle:16})[map]);
});

for(const map of ["forest","cavern","garden","castle"] as const)
 it("holds a real dodge against the authored boundary in "+map,()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
 initializeTerrain04(s,map);const w=new World(s);
 let start:{x:number;y:number}|undefined;
 for(let y=650;y<3000&&!start;y+=100)for(let x=100;x<750;x+=12){
  const p={x,y}, outside={x:x-55,y};
  if(terrainRunFits04(s,p,16)&&!terrainRunFits04(s,outside,16)&&terrainSegmentClear04(p,p,25,s.rocks)){start=p;break;}
 }
 expect(start).toBeDefined();
 Object.assign(s.player,{...start,dx:-1,dy:0});
 w.step(1/60,{x:-1,y:0,dash:true,aim:{x:0,y:s.player.y}});
 expect(s.player.dashCd).toBeGreaterThan(0);
 for(let i=0;i<30;i++){
  w.step(1/60,{x:-1,y:0,aim:{x:0,y:s.player.y}});
  expect(terrainRunFits04(s,s.player,16)).toBe(true);
 }
});
