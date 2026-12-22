import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {initializeTerrain04,terrainBoundaryFits04,terrainMove04} from "../src/core/chapterTerrain04";
import {v04TerrainDecoration} from "../src/render/v04TerrainSprites";
import {CASTLE_RULESET} from "../src/data/castleMap";
import {CHAPTER_PERIMETER_04} from "../src/data/chapterTerrain04";
import {paintTerrainBoundary04,terrainPresentation04,terrainProp04} from "../src/render/chapterTerrainPaint04";
for(const map of ["forest","cavern","garden","castle"] as const)
 it("renders only the exact authored collision outline and matching prop anchors for "+map,()=>{
  const s=createRun("standard","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
  expect(terrainPresentation04(s)).toBeUndefined();
  initializeTerrain04(s,map);
  const points:number[][]=[],fills:number[][]=[];
  const fake={fillStyle(){},fillCircle(x:number,y:number,r:number){fills.push([x,y,r]);},lineStyle(){},beginPath(){},closePath(){},strokePath(){},
   lineTo(x:number,y:number){points.push([x,y]);},moveTo(x:number,y:number){points.push([x,y]);}};
  paintTerrainBoundary04(fake as unknown as Parameters<typeof paintTerrainBoundary04>[0],s,x=>x-330,y=>y-120);
  const expected=CHAPTER_PERIMETER_04[map].map(p=>[p.x-330,p.y-120]);
  expect(points).toEqual([...expected,...expected]);
  const walls=s.rocks.filter(r=>r.terrainStructure04===true);
  expect(fills).toEqual(walls.map(r=>[r.x-330,r.y-120,r.r]));
  for(const f of terrainPresentation04(s)!.features){
   if(f.solid){
    expect(s.rocks.find(o=>o.x===f.center.x&&o.y===f.center.y)?.r).toBe(f.radius);
    expect(terrainProp04(s,f.center)?.id).toBe(f.id);
   }else expect(terrainProp04(s,f.center)).toBeUndefined();
  }
 });


for(const [map,id,layer] of [
 ["forest","west-bridge","under-actors"],
 ["castle","east-window","exterior-wall"],
] as const)it(`keeps ${id} a ready-only decorative image at its visual anchor`,()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
 initializeTerrain04(s,map);
 const view=terrainPresentation04(s)!;
 const feature=view.features.find(x=>x.id===id)!;
 const art=v04TerrainDecoration(s,feature,()=>true,true)!;
 expect(art).toMatchObject({key:"map.v04.prop."+feature.art,layer,solid:false});
 if(map==="forest")expect(art.center).toBe(feature.center);
 else{
  const wall=3100,scale=art.displaySize/512,left=art.center.x-art.originX*art.displaySize;
  expect(feature.center).toEqual({x:3300,y:1800});
  expect(art.center.y).toBe(feature.center.y);
  // The opaque majority of the straight jamb starts at x=137..143 in the authored tile.
  expect(left+143*scale).toBeCloseTo(wall-2);
  expect(left+137*scale).toBeGreaterThan(wall-8.5); // inside the existing 17-unit border
  expect(art.center.x).toBeGreaterThan(wall);
  const body={x:3040,y:1800};
  terrainMove04(s,body,300,0,14,s.rocks);
  expect(body.x).toBeGreaterThan(3040);
  expect(body.x).toBeLessThanOrEqual(wall-14);
 }
 expect(art.displaySize).toBeGreaterThan(0);
 expect(v04TerrainDecoration(s,feature,()=>false,true)).toBeUndefined();
 expect(v04TerrainDecoration(s,feature,()=>true,false)).toBeUndefined();
 expect(v04TerrainDecoration(s,{...feature,solid:true},()=>true,true)).toBeUndefined();
 expect(terrainProp04(s,feature.center)).toBeUndefined();
 expect(s.rocks.some(x=>x.x===feature.center.x&&x.y===feature.center.y)).toBe(false);
 if(map==="castle")expect(terrainBoundaryFits04(map,feature.center,0)).toBe(false);
});
