import {expect,it,vi} from "vitest";
import {appendV04TerrainKeys,v04TerrainFloor,v04TerrainProp} from "../src/render/v04TerrainSprites";
import {CHAPTER_TERRAIN_04} from "../src/data/chapterTerrain04";
import type {Run} from "../src/core/types";
function make(mapId:string){
 return {chapterTerrain04:"chapter-terrain-04-v1",environment:{mapId}} as Pick<Run,"chapterTerrain04"|"environment">;
}
it("keeps true authored physical center and footprint diameter; anchored image can be taller",()=>{
 for(const feature of CHAPTER_TERRAIN_04.castle.features.filter(x=>x.solid)){
  const s=make("castle"), shape=v04TerrainProp(s,feature,()=>true,true)!;
  expect(shape.center).toBe(feature.center);
  expect(shape.footprintDiameter).toBe(2*feature.radius);
  expect(shape.originX).toBeGreaterThan(.48);expect(shape.originX).toBeLessThan(.52);
  if(feature.art==="castle.pillar"){expect(shape.originY).toBeGreaterThan(.65);expect(shape.displaySize).toBeGreaterThan(shape.footprintDiameter);}
  else expect(shape.displaySize).toBeLessThan(shape.footprintDiameter);
  expect(v04TerrainProp(make("garden"),feature,()=>true,true)).toBeUndefined();
  expect(v04TerrainProp(s,feature,()=>false,true)).toBeUndefined();
 }
});
it("only the relevant preview map admits art tasks; all others stay with the caller's live fallback",async()=>{
 const garden=make("garden"), keys=new Set<string>();
 appendV04TerrainKeys(keys,garden,true);
 expect([...keys].sort()).toEqual(["map.v04.floor.garden","map.v04.prop.garden.fountain","map.v04.prop.garden.hedge","map.v04.prop.garden.tea","map.v04.prop.garden.wall-run"]);
 expect(v04TerrainFloor(garden,()=>true,true)).toEqual({key:"map.v04.floor.garden",tileWorldSize:512});
 for(const id of ["forest","cavern","castle"]){
  const run=make(id), floor="map.v04.floor."+id, own=new Set<string>();
  appendV04TerrainKeys(own,run,true);
  expect([...own].filter(x=>x.startsWith("map.v04.floor."))).toEqual([floor]);
  expect(v04TerrainFloor(run,k=>k===floor,true)).toEqual({key:floor,tileWorldSize:512});
  expect(v04TerrainFloor(run,()=>false,true)).toBeUndefined();
 }
 expect(v04TerrainFloor({...make("forest"),chapterTerrain04:undefined},()=>true,true)).toBeUndefined();
 expect(v04TerrainFloor(garden,()=>true,false)).toBeUndefined();
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_TERRAIN_ART","1");
 try{
  const {artTasks}=await import("../src/render/prepareArt");
  expect(artTasks({exists:()=>false} as never,false,false,false,keys).map(x=>x.name).sort()).toEqual([
   "v04-terrain/features/garden.fountain.webp","v04-terrain/features/garden.hedge.webp","v04-terrain/features/garden.tea.webp","v04-terrain/features/garden.wall-run.webp","v04-terrain/floors/garden.webp",
  ]);
 }finally{vi.unstubAllEnvs();}
});

import {v04TerrainWallRuns} from "../src/render/v04TerrainSprites";
import {terrainRocks04} from "../src/data/chapterTerrain04";
it("paints only continuous wall links fully supported by the actual structural collision union",()=>{
 for(const map of ["cavern","castle","garden"] as const){
  const rocks=terrainRocks04(map),s={...make(map),rocks};
  expect(v04TerrainWallRuns(s,()=>false,true).links).toHaveLength(0);
  expect(v04TerrainWallRuns({...s,rocks:rocks.filter(r=>!r.terrainStructure04)},()=>true,true).links).toHaveLength(0);
  const value=v04TerrainWallRuns(s,()=>true,true);
  expect(value.links.length).toBeGreaterThan(12);
  expect(value.covered.size).toBeGreaterThan(8);
  for(const row of value.links){
   const keys=rocks.filter(r=>r.terrainStructure04===true);
   for(const k of [0,.25,.5,.75,1])for(const side of [-1,1]){
    const x=row.start.x+(row.end.x-row.start.x)*k-Math.sin(row.angle)*row.height/2*side;
    const y=row.start.y+(row.end.y-row.start.y)*k+Math.cos(row.angle)*row.height/2*side;
    expect(keys.some(p=>Math.hypot(p.x-x,p.y-y)<=p.r)).toBe(true);
   }
  }
 }
});
