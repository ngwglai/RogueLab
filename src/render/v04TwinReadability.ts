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
 const {from,to,radius,stage,age}=trace;
 const points=capsuleOutline04(from,to,radius).map(project);
 const rem=stage==="warning"?1:1-age/.15;
 const path=()=>{
  g.beginPath();
  for(let i=0;i<points.length;i++){
   const p=points[i]; if(i===0)g.moveTo(p.x,p.y);else g.lineTo(p.x,p.y);
  }
  g.closePath();
 };
 g.lineStyle(4,0x321b38,.95*rem);path();g.strokePath();
 g.lineStyle(2,stage==="warning"?0xffa4b1:0xffdde3,.94*rem);path();g.strokePath();
 if(stage==="impact"){
  // Swept release streak along the measured segment ONLY. Outer capsule line
  // teaches danger geometry; this thinner solid slash is decorative.
  const a=project(from),b=project(to);
  g.lineStyle(12,0xca598d,rem*.68);g.lineBetween(a.x,a.y,b.x,b.y);
  g.lineStyle(5,0xffdbc4,rem*.98);g.lineBetween(a.x,a.y,b.x,b.y);
 }
}
