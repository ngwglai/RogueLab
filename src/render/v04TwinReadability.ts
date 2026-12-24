import type Phaser from "phaser";
import type {Enemy,Run,Vec} from "../core/types";
import {twinRelease04} from "../core/cavernTwins";

type CanvasProject=(p:Vec)=>Vec;
type Trace={from:Vec;to:Vec;radius:number;age:number;stage:"warning"|"impact"};
export function twinLanceTrace04(s:Run,e:Enemy):Trace|undefined{
 if(!s.chapterTerrain04||e.hp<=0||e.kind!=="noya"||!e.cavernTwin)return;
 const t=e.cavernTwin.tell;
 if(t?.kind==="lance"&&t.seconds>0)return {from:e,to:t.point,radius:e.r+16,age:0,stage:"warning"};
 const release=twinRelease04(s,e.id);
 const age=release?s.time-release.at:Infinity;
 if(release?.kind!=="lance"||age<0||age>=.15)return;
 return {from:release.origin,to:release.point,radius:e.r+16,age,stage:"impact"};
}
export function capsuleOutline04(from:Vec,to:Vec,r:number,n=14):Vec[]{
 const angle=Math.atan2(to.y-from.y,to.x-from.x);
 return [to,from].flatMap((at,end)=>Array.from({length:n+1},(_,i)=>{
  const a=angle-Math.PI/2+i*Math.PI/n+end*Math.PI;
  return {x:at.x+r*Math.cos(a),y:at.y+r*Math.sin(a)};
 }));
}
export function drawTwinLance04(g:Phaser.GameObjects.Graphics,trace:Trace,project:CanvasProject) {
 if(trace.stage!=="impact")return;
 const {from,to,age}=trace,rem=1-age/.15;
 const a=project(from),b=project(to),theta=Math.atan2(b.y-a.y,b.x-a.x);
 const x=a.x+(b.x-a.x)*.72,y=a.y+(b.y-a.y)*.72;
 for(const side of [-1,1]){
   const u=Math.sin(theta)*side,v=-Math.cos(theta)*side;
   g.fillStyle(0xca598d,rem*.78).fillTriangle(a.x,a.y,b.x,b.y,x+u*11,y+v*11);
   g.fillStyle(0xfff6d7,rem).fillTriangle(a.x,a.y,b.x,b.y,x+u*5,y+v*5);
 }
}
