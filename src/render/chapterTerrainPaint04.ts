import type Phaser from "phaser";
import type {Run,Vec} from "../core/types";
import {features06,CHAPTER_PERIMETER_04,CHAPTER_TERRAIN_04} from "../data/chapterTerrain04";

const palette={forest:[0x253938,0x91bd80],cavern:[0x25203e,0xab8deb],garden:[0x53364d,0xf3c09a],castle:[0x302738,0xbe929a]} as const;
const structureColors:Partial<Record<keyof typeof palette,number>>={
 cavern:0x343f58,garden:0x485039,castle:0x404756,
};
const fallback:Readonly<Record<string,string>>={
 "forest.grove":"map.tree","forest.water":"map.cavern.lake","forest.bridge":"map.obelisk",
 "cavern.ridge":"map.cavern.ore","cavern.pool":"map.cavern.lake","garden.hedge":"map.garden.tree",
 "garden.tea":"map.garden.tea","garden.fountain":"map.garden.tea",
};
export function terrainPresentation04(s:Run){
 const map=s.environment?.mapId;
 if(!s.chapterTerrain04||!map||map==="eclipse")return;
 return {map,perimeter:CHAPTER_PERIMETER_04[map],features:s.layout06?features06(map,s.seed):CHAPTER_TERRAIN_04[map].features};
}
export function paintTerrainBoundary04(g:Phaser.GameObjects.Graphics,s:Run,sx:(x:number)=>number,sy:(y:number)=>number){
 const a=terrainPresentation04(s);if(!a)return;
 for(const [i,color] of palette[a.map].entries()){
  g.lineStyle(i?3:17,color,i?.91:.87);
  g.beginPath();
  for(const [n,p] of a.perimeter.entries())if(!n)g.moveTo(sx(p.x),sy(p.y));else g.lineTo(sx(p.x),sy(p.y));
  g.closePath();g.strokePath();
 }
 // Paint true occupied geometry under the existing grounded artwork. Backing discs match
 // Rock radius and hide gaps left by alpha in plant/rock art without painting across doors.
 const wall=s.rocks.filter(x=>x.terrainStructure04===true);
 const surface=structureColors[a.map];
 if(s.layout06||!surface||wall.length===0)return;
 // One opaque color, no per-cap inset/stroke: overlaps visually merge into the actual union.
 g.fillStyle(surface,1);
 for(const r of wall)g.fillCircle(sx(r.x),sy(r.y),r.r);
}
export function terrainProp04(s:Run,p:Vec){
 return terrainPresentation04(s)?.features.find(f=>f.center.x===p.x&&f.center.y===p.y&&f.solid);
}
export const terrainPropTexture04=(art:string)=>fallback[art];
