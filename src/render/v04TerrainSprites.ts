import {completeChapterEdition} from "../core/chapterEdition";
import {CHAPTER_PERIMETER_04,CHAPTER_TERRAIN_04} from "../data/chapterTerrain04";
import type {Run,Vec} from "../core/types";

const visuals = {
 "map.v04.prop.garden.wall-run":"v04-terrain/features/garden.wall-run.webp",
 "map.v04.prop.cavern.wall-run":"v04-terrain/features/cavern.wall-run.webp",
 "map.v04.prop.castle.wall-run":"v04-terrain/features/castle.wall-run.webp",
 "map.v04.prop.castle.stained-window":"v04-terrain/features/castle.stained-window.webp",
 "map.v04.prop.forest.bridge":"v04-terrain/features/forest.bridge.webp",
 "map.v04.prop.garden.tea":"v04-terrain/features/garden.tea.webp",
 "map.v04.prop.garden.hedge":"v04-terrain/features/garden.hedge.webp",
 "map.v04.prop.cavern.pool":"v04-terrain/features/cavern.pool.webp",
 "map.v04.prop.cavern.ridge":"v04-terrain/features/cavern.ridge.webp",
 "map.v04.prop.forest.water":"v04-terrain/features/forest.water.webp",
 "map.v04.prop.forest.grove":"v04-terrain/features/forest.grove.webp",
 "map.v04.floor.forest":"v04-terrain/floors/forest.webp",
 "map.v04.floor.cavern":"v04-terrain/floors/cavern.webp",
 "map.v04.floor.castle":"v04-terrain/floors/castle.webp",
 "map.v04.floor.garden":"v04-terrain/floors/garden.webp",
 "map.v04.prop.garden.fountain":"v04-terrain/features/garden.fountain.webp",
 "map.v04.prop.castle.pillar":"v04-terrain/features/castle.pillar.webp",
 "map.v04.prop.castle.wall-pier":"v04-terrain/features/castle.wall-pier.webp",
} as const;
export const V04_TERRAIN_VISUALS:Readonly<Record<string,string>>=visuals;
export const v04TerrainArtEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_TERRAIN_ART==="1";

const authoredAnchors={
 "garden.tea":{x:255.108,y:289.392,d:470.206},
 "garden.hedge":{x:254.518,y:283.916,d:473.884},
 "cavern.pool":{x:255.596,y:264.272,d:473.983},
 "cavern.ridge":{x:258.492,y:259.627,d:493.663},
 "forest.water":{x:254.549,y:258.194,d:480.557},
 "forest.grove":{x:255.207,y:269.35,d:471.248},
 "garden.fountain":{x:255.31,y:256,d:475.238},
 "castle.pillar":{x:256.207,y:359.733,d:430.805},
 "castle.wall-pier":{x:255.032,y:310.073,d:585.054},
} as const;
const deco_forest={x:255.364,y:256.0,d:476.0};
const deco_castle={x:255.23,y:481.915,d:476.0,jambX:143};
type AuthoredKey=keyof typeof authoredAnchors;
type LandmarkLike={id:string;center:Vec;radius:number;art:string;solid:boolean};
type View=Pick<Run,"chapterTerrain04"|"environment">;

export function appendV04TerrainKeys(target:Set<string>,run:View,enable=v04TerrainArtEnabled()){
 if(!enable||!run.chapterTerrain04||!run.environment)return;
 const map=run.environment.mapId, floor="map.v04.floor."+map;
 if(Object.hasOwn(visuals,floor))target.add(floor);
 const prefix="map.v04.prop."+map+".";
 for(const id of Object.keys(visuals))if(id.startsWith(prefix))target.add(id);
}
export function v04TerrainFloor(run:View,textureAvailable:(key:string)=>boolean,enable=v04TerrainArtEnabled()){
 if(!enable||!run.chapterTerrain04||!run.environment)return undefined;
 const key="map.v04.floor."+run.environment.mapId;
 return Object.hasOwn(visuals,key)&&textureAvailable(key)?{key,tileWorldSize:completeChapterEdition()?1024:512}:undefined;
}
/** Data only: keeps authored center unchanged, no new world geometry. Missing art means the caller's exact old fallback. */
export function v04TerrainProp(run:View,feature:LandmarkLike,
 textureAvailable:(key:string)=>boolean,enable=v04TerrainArtEnabled()){
 if(!enable||!run.chapterTerrain04||!run.environment||!feature.solid||
    !Number.isFinite(feature.radius)||feature.radius<=0||!Object.hasOwn(authoredAnchors,feature.art)||
    !feature.art.startsWith(run.environment.mapId+"."))return undefined;
 const key="map.v04.prop."+feature.art;
 if(!textureAvailable(key))return undefined;
 const at=completeChapterEdition()?(
   feature.art==="castle.pillar"?{x:256,y:385,d:302}:
   feature.art==="castle.wall-pier"?{x:256,y:349,d:380}:
   feature.art==="cavern.ridge"?{x:256,y:302,d:435}:
   {x:256,y:260,d:466}):authoredAnchors[feature.art as AuthoredKey];
 const displaySize=feature.radius*2*512/at.d;
 return {key,center:feature.center,originX:at.x/512,originY:at.y/512,displaySize,footprintDiameter:feature.radius*2,layer:"grounded-photo"} as const;
}

/** Non-solid authored landscape only. Decorative extent never implies passability. */
export function v04TerrainDecoration(run:View,feature:LandmarkLike,
 textureAvailable:(key:string)=>boolean,enable=v04TerrainArtEnabled()){
 if(!enable||!run.chapterTerrain04||feature.solid||!Number.isFinite(feature.radius)||feature.radius<=0)return;
 const bridge=run.environment?.mapId==="forest"&&feature.id==="west-bridge"&&feature.art==="forest.bridge";
 const window=run.environment?.mapId==="castle"&&feature.id==="east-window"&&feature.art==="castle.stained-window";
 if(!bridge&&!window)return;
 const key="map.v04.prop."+feature.art;
 if(!textureAvailable(key))return;
 const at=bridge?deco_forest:deco_castle;
 const displaySize=feature.radius*2*512/at.d;
 let center=feature.center;
 if(window){
  // The jamb (not the transparent tile edge) meets the existing painted wall.
  // Keep the original landmark and all collision data unchanged.
  const ring=CHAPTER_PERIMETER_04.castle,scale=displaySize/512;
  const top=center.y-deco_castle.y*scale,bottom=top+displaySize;
  let wallX=-Infinity;
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length];
   if(a.x===b.x&&a.y<b.y&&a.x<=center.x&&a.y<=top&&b.y>=bottom)wallX=Math.max(wallX,a.x);
  }
  if(!Number.isFinite(wallX))return;
  center={x:wallX+(deco_castle.x-deco_castle.jambX)*scale-2,y:center.y};
 }
 return {key,center,originX:at.x/512,originY:at.y/512,
  displaySize,layer:bridge?"under-actors":"exterior-wall",
  solid:false} as const;
}

type WallView=View&Pick<Run,"rocks"|"layout06">;
export type TerrainWallLink04={key:string;center:Vec;start:Vec;end:Vec;length:number;height:number;angle:number};
type Runs={links:TerrainWallLink04[];covered:ReadonlySet<string>};
const wallGeometry=new WeakMap<WallView["rocks"],Runs>();
const noLinks:Runs={links:[],covered:new Set()};
export const terrainWallAnchorKey04=(p:Vec)=>p.x+":"+p.y;
export function v04TerrainWallRuns(s:WallView,textureAvailable:(k:string)=>boolean,enable=v04TerrainArtEnabled()):Runs{
 const map=s.environment?.mapId;
 if(s.layout06||!enable||!s.chapterTerrain04||(map!=="cavern"&&map!=="castle"&&map!=="garden"))return noLinks;
 const key="map.v04.prop."+map+".wall-run";
 if(!textureAvailable(key))return noLinks;
 const cached=wallGeometry.get(s.rocks);if(cached)return cached;
 const actual=new Set(s.rocks.filter(r=>r.terrainStructure04===true).map(terrainWallAnchorKey04));
 const links:TerrainWallLink04[]=[],covered=new Set<string>();
 const features=CHAPTER_TERRAIN_04[map].structureOrder;
 for(let i=1;i<features.length;i++){
  const a=features[i-1],b=features[i],family=(id:string)=>id.replace(/-\d+$/,"");
  if(!a.structural||!b.structural||a.radius!==b.radius||family(a.id)!==family(b.id)||
     !actual.has(terrainWallAnchorKey04(a.center))||!actual.has(terrainWallAnchorKey04(b.center)))continue;
  const dx=b.center.x-a.center.x,dy=b.center.y-a.center.y,length=Math.hypot(dx,dy);
  if(length<=0||length>=2*a.radius)continue;
  // Furthest side of the texture lies inside the narrowest true union along this link.
  const height=2*Math.sqrt(a.radius*a.radius-length*length/4)*.98;
  if(i>=2&&family(features[i-2].id)===family(a.id)&&actual.has(terrainWallAnchorKey04(features[i-2].center)))
   covered.add(terrainWallAnchorKey04(a.center));
  links.push({key,start:a.center,end:b.center,center:{x:(a.center.x+b.center.x)/2,y:(a.center.y+b.center.y)/2},
   length,height,angle:Math.atan2(dy,dx)});
 }
 const value={links,covered};wallGeometry.set(s.rocks,value);return value;
}
