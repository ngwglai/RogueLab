import type Phaser from "phaser";
import type { Run, Vec } from "../core/types";
import { CHAPTER_TERRAIN_04 } from "../data/chapterTerrain04";
import { terrainBoundaryFits04 } from "../core/chapterTerrain04";
import { castleBellView } from "../core/castleBells";

type MapId=keyof typeof CHAPTER_TERRAIN_04;
type Kind="firefly"|"leaf"|"crystal"|"petal"|"bubble"|"lantern";
type Anchor=Readonly<Vec&{kind:Kind;seed:number;radius:number}>;
type Mote=Vec&{kind:Kind;angle:number;size:number;alpha:number};
type View={x:number;y:number;w:number;h:number};
const cache=new WeakMap<Run,{map:MapId;seed:number;points:readonly Anchor[]}>();
export const AMBIENT_LIMIT_04={high:24,low:12} as const;
export const AMBIENT_DEPTH_04=-.48;
const TAU=Math.PI*2;
const mix=(n:number)=>{n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return (n^(n>>>16))>>>0;};
const unit=(n:number)=>mix(n)/4294967296;
function plan(s:Run,map:MapId){
 const old=cache.get(s);if(old?.map===map&&old.seed===s.seed)return old.points;
 const terrain=CHAPTER_TERRAIN_04[map],points:Anchor[]=[];
 const schedule=(p:Vec,extent:number,kind:Kind,count:number)=>{
  for(let j=0;j<count;j++){
   const id=mix(s.seed^Math.imul(points.length+1+j,7919)^(p.x*13+p.y*17));
   const a=unit(id)*TAU,d=extent*(.55+.27*unit(id+43));
   const x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d;
   if(!terrainBoundaryFits04(map,{x,y},25))continue;
   points.push({x,y,kind,seed:id,radius:kind==="lantern"?35:12});
  }
 };
 for(const f of terrain.features){
  if(map==="forest"&&f.art==="forest.grove"){
   schedule(f.center,f.radius+48,"firefly",3);schedule(f.center,f.radius+65,"leaf",2);
  }else if(map==="cavern"&&f.art==="cavern.ridge")schedule(f.center,f.radius+35,"crystal",4);
  else if(map==="garden"){
   if(f.id==="fountain")schedule(f.center,f.radius+25,"bubble",7);
   if(f.art==="garden.hedge"||f.art==="garden.tea")schedule(f.center,f.radius+58,"petal",3);
  }else if(map==="castle"&&f.art==="castle.pillar")schedule(f.center,f.radius+18,"lantern",1);
 }
 // A few secondary edge motifs in the central approach; no relocating them with the camera.
 const approach={x:terrain.spawn.x-133,y:terrain.spawn.y-120};
 if(map==="forest"){schedule(approach,190,"firefly",4);schedule(approach,215,"leaf",3);}
 else if(map==="cavern")schedule(approach,185,"crystal",6);
 else if(map==="garden")schedule(approach,200,"petal",6);
 const result={map,seed:s.seed,points};cache.set(s,result);return result.points;
}

export function sampleChapterAmbient04(s:Run,v:View,low=false):Mote[]{
 const map=s.environment?.mapId;
 if(s.chapterTerrain04!=="chapter-terrain-04-v1"||!map||map==="eclipse"||v.w<=0||v.h<=0||
    ![v.x,v.y,v.w,v.h,s.time].every(Number.isFinite))return [];
 const out:Mote[]=[],time=s.time,limit=low?AMBIENT_LIMIT_04.low:AMBIENT_LIMIT_04.high;
 const bell=map==="castle"?castleBellView(s):undefined;
 const energy=bell?.stage==="active"?.095:bell?.stage==="warning"?.037:0;
 for(const row of plan(s,map)){
  // Conservative skip before oscillation. Movement is smooth around the map and doesn't consume gameplay RNG.
  if(row.x<v.x-82||row.x>v.x+v.w+82||row.y<v.y-82||row.y>v.y+v.h+82)continue;
  const phase=unit(row.seed+97)*TAU,tempo=.38+unit(row.seed+71)*.53;
  const a=time*tempo+phase,spin=a*.46;
  const lift=row.kind==="bubble"?Math.sin(a)*18:Math.sin(a*.81)*8;
  const drift=row.kind==="leaf"||row.kind==="petal"?19:row.kind==="lantern"?0:8;
  const x=row.x+Math.cos(a)*drift,y=row.y+(row.kind==="lantern"?0:lift);
  if(x+row.radius<v.x||x-row.radius>v.x+v.w||y+row.radius<v.y||y-row.radius>v.y+v.h)continue;
  const shimmer=(Math.sin(a)+1)/2;
  const alpha=row.kind==="lantern"?.12+shimmer*.045+energy:.10+shimmer*.16;
  out.push({x:x-v.x,y:y-v.y,kind:row.kind,angle:spin,alpha,size:row.kind==="lantern"?29:2.6+unit(row.seed+12)*4});
  if(out.length>=limit)break;
 }
 return out;
}
type G=Phaser.GameObjects.Graphics;
export function paintChapterAmbient04(g:G,s:Run,v:View,low=false){
 const motes=sampleChapterAmbient04(s,v,low);
 for(const m of motes){
  const {x,y,size:r,alpha:a}=m;
  if(m.kind==="lantern"){
   // Warm pools on the ground only; no exposure swing, no solid projectile at their center.
   g.fillStyle(0xe6ba79,a*.31).fillEllipse(x,y,r*2.4,r*.82);
   g.fillStyle(0xffd795,a*.46).fillEllipse(x,y,r*1.35,r*.56);
   g.lineStyle(1,0xffca87,a*.75).lineBetween(x-r*.55,y+1,x+r*.55,y+1);
   continue;
  }
  if(m.kind==="bubble"){
   // An interrupted reflection arc, not a bright circular bullet silhouette.
   g.lineStyle(.8,0xc3ddd8,a*.84).beginPath().arc(x,y,r+.7,-2.8,-.58,false).strokePath();
   g.lineStyle(.6,0x91bfc4,a*.55).beginPath().arc(x,y,r,.12,.81,false).strokePath();
   continue;
  }
  if(m.kind==="firefly"||m.kind==="crystal"){
   const blue=m.kind==="crystal";
   g.lineStyle(blue?1.1:.8,blue?0x90b8cd:0xc3d193,a)
     .lineBetween(x-r,y+1,x+r*.25,y-1).lineBetween(x+r*.40,y-1,x+r*.73,y-2);
   if(blue)g.lineStyle(.6,0xa4c8d9,a*.64).lineBetween(x-1,y+r*.57,x+1,y-r*.68);
   continue;
  }
  const c=Math.cos(m.angle),d=Math.sin(m.angle),petal=m.kind==="petal";
  const bend=petal?.52:.29;
  g.fillStyle(petal?0xb89bc4:0xa8b67a,a).beginPath().moveTo(x-r*c,y-r*d)
    .lineTo(x+d*r*bend,y-c*r*bend).lineTo(x+r*c,y+r*d)
    .lineTo(x-d*r*bend*.68,y+c*r*bend*.68).closePath().fillPath();
  g.lineStyle(.65,petal?0xc7aec9:0xbdc694,a*.62).lineBetween(x-r*.48*c,y-r*.48*d,x+r*.59*c,y+r*.59*d);
 }
 return motes.length;
}

/** Narrow Scene seam: owns one Graphics, never owns the supplied terrain mask or any simulation state. */
export function createChapterAmbientLayer04(scene:Phaser.Scene){
 let layer:G|undefined;
 return {
  refresh(s:Run,v:View,mask:Phaser.Display.Masks.GeometryMask|undefined,low=false){
   if(s.chapterTerrain04!=="chapter-terrain-04-v1"){
    layer?.clear().setVisible(false);return 0;
   }
   layer??=scene.add.graphics().setDepth(AMBIENT_DEPTH_04);
   if(mask&&layer.mask!==mask)layer.setMask(mask);
   else if(!mask&&layer.mask)layer.clearMask();
   layer.clear().setVisible(true);
   return paintChapterAmbient04(layer,s,v,low);
  },
  hide(){layer?.clear().setVisible(false);},
  destroy(){layer?.destroy();layer=undefined;},
 };
}
