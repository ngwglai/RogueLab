import type {Enemy, Run} from "../core/types";
import {bossMotionFor04} from "../core/chapterBossMotion04";
import {visualEvents04} from "../core/chapterVisualEvents04";

const START_SECONDS=.30, EXIT_SECONDS=.60, MAX_POSES=48;
export interface DisplayedBossPose04 {
 id:string; size:number; flip?:boolean; frame?:number;
 foot:{aspect:number;originY:number;originX?:number}; yOffset:number;
}
type Snapshot=DisplayedBossPose04&{role:Enemy["kind"]};
const poses=new WeakMap<Run,Map<number,Snapshot>>();
/** Comes after a successfully drawn body. No preview, no renderable gameplay object. */
export function rememberBossPose04(s:Run,e:Enemy,pose:DisplayedBossPose04){
 if(s.chapterTerrain04!=="chapter-terrain-04-v1"||e.hp<=0||!pose.id||!Number.isFinite(e.id)||!Number.isFinite(pose.size)||pose.size<=0)return;
 const map=poses.get(s)??new Map<number,Snapshot>();
 if(!poses.has(s))poses.set(s,map);
 // Reinsert rightmost: oldest visible actor first, with deterministic bounded memory.
 map.delete(e.id);
 if(map.size>=MAX_POSES){const first=map.keys().next().value;if(first!==undefined)map.delete(first);}
 map.set(e.id,{...pose,foot:{...pose.foot},role:e.kind});
}
export function arrivalBodyProgress04(s:Run,e:Enemy):number{
 const cue=bossMotionFor04(s,e);
 if(cue?.stage!=="arrive"||cue.at===undefined)return 1;
 return Math.max(0,Math.min(1,(s.time-cue.at)/START_SECONDS));
}
/** True existing defeat receipt, independent of whether simulation time still advances. */
export function* retiredBossBodies04(s:Run){
 const map=poses.get(s);
 if(!map||s.chapterTerrain04!=="chapter-terrain-04-v1")return;
 for(const event of visualEvents04(s)){
  const age=event.duration-event.left;
  if(event.kind!=="defeat"||age<0||age>=EXIT_SECONDS)continue;
  const last=map.get(event.id);
  if(!last||last.role!==event.source||s.enemies.some(e=>e.id===event.id&&e.hp>0))continue;
  yield {owner:event.id,pose:last,p:{x:event.p.x,y:event.p.y+last.yOffset},
   alpha:.72*Math.pow(1-age/EXIT_SECONDS,1.35)};
 }
}
/** Bounded, per source-frame, for Canvas/WebGL parity; alpha remains byte-for-byte intact. */
export function washBossRgba04(pixels:Uint8ClampedArray){
 for(let i=0;i+3<pixels.length;i+=4){
  if(pixels[i+3]===0)continue;
  const luma=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722;
  for(let c=0;c<3;c++)pixels[i+c]=.19*pixels[i+c]+.81*luma;
 }
}

import type Phaser from "phaser";
const washed=new WeakMap<Phaser.Textures.TextureManager,Set<string>>();
/** Use the already loaded bitmap/cut frame, never fetch an asset or create a gameplay actor. */
export function washedBossPoseTexture04(textures:Phaser.Textures.TextureManager,pose:DisplayedBossPose04,doc:Document):string|undefined{
 const source="builtin:"+pose.id, key="boss-fade-04:"+pose.id+":"+(pose.frame??"base");
 const known=washed.get(textures)??new Set<string>();
 if(!washed.has(textures))washed.set(textures,known);
 if(textures.exists(key))return key;
 if(known.size>=48||!textures.exists(source))return;
 const f=textures.getFrame(source,pose.frame);
 if(!f||f.cutWidth<=0||f.cutHeight<=0||f.cutWidth*f.cutHeight>480_000)return;
 try{
  const c=doc.createElement("canvas");c.width=f.cutWidth;c.height=f.cutHeight;
  const g=c.getContext("2d");if(!g)return;
  const bitmap=f.source.image;if(ArrayBuffer.isView(bitmap))return;
  g.drawImage(bitmap,f.cutX,f.cutY,f.cutWidth,f.cutHeight,0,0,c.width,c.height);
  const data=g.getImageData(0,0,c.width,c.height);
  washBossRgba04(data.data);g.putImageData(data,0,0);
  if(!textures.addCanvas(key,c))return;
  known.add(key);return key;
 }catch{return;}
}
