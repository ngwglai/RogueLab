import type { Vec } from "./types";
import type {GardenActor,GardenArena} from "./gardenEncounters";
export type BoxKind="red"|"blue"|"yellow"|"black";
export type Box={id:number;kind:BoxKind;p:Vec;vx:number;vy:number;fuse:number;chain:number;hp:number;armed:boolean;kickUntil:number};
export interface Nicole extends Vec {id:number;hp:number;maxHp:number;power:number;age:number;mode:"hunt"|"telltale"|"wind";clock:number;turn:number;next:number;dashLeft:number;aim:Vec;boxes:Box[];}
export type ClockEvent={type:"blast";id:number;shape:BoxKind;at:Vec;range:number;targets:number[]}|{type:"jump";to:Vec}|{type:"key-open"}|{type:"rewind"}|{type:"spawn";id:number};
const dist=(p:Vec,q:Vec)=>Math.hypot(p.x-q.x,p.y-q.y);
const colors=["red","blue","yellow","black"] as const;
export const newNicole=(id:number,p:Vec,maxHp:number):Nicole=>({
 x:p.x,y:p.y,id,hp:maxHp,maxHp,power:100,age:0,mode:"hunt",clock:1,turn:0,next:1,dashLeft:0,aim:{x:p.x,y:p.y},boxes:[],
});
function box(n:Nicole,p:Vec,kind:BoxKind,fuse:number,chain=0,a?:GardenArena):Box|undefined{
 if(a?.hosted&&(Math.min(p.x,p.y,a.size-p.x,a.size-p.y)<15||a.rocks.some(r=>dist(r,p)<r.r+15)))return;
 if(n.boxes.length>=12)return;
 const b={id:n.next++,kind,p:{...p},vx:0,vy:0,fuse,chain,hp:34,armed:true,kickUntil:0};
 n.boxes.push(b);return b;
}
export function damageBox(n:Nicole,id:number,raw:number){
 const b=n.boxes.find(x=>x.id===id);
 if(!b||raw<=0||!Number.isFinite(raw))return false;
 b.hp-=raw;
 if(b.hp<=0)n.boxes=n.boxes.filter(x=>x!==b);
 return true;
}
function hit(p:Vec,v:GardenActor,kind:BoxKind,r:number){
 const x=v.x-p.x,y=v.y-p.y;
 if(kind==="blue")return (Math.abs(x)<r+v.r&&Math.abs(y)<18+v.r)||(Math.abs(y)<r+v.r&&Math.abs(x)<18+v.r);
 if(kind==="yellow"){
  const d=Math.hypot(x,y);if(d>r+v.r)return false;
  const a=Math.atan2(y,x),nearest=Math.round(a/(Math.PI/4))*Math.PI/4;
  return d*Math.abs(Math.sin(a-nearest))<13+v.r;
 }
 return dist(p,v)<r+v.r;
}
export type GardenTravel={from:Vec;to:Vec;velocity:Vec};
function sweptDistance(p:Vec,m:GardenTravel){
 const dx=m.to.x-m.from.x,dy=m.to.y-m.from.y;
 const u=Math.min(1,Math.max(0,((p.x-m.from.x)*dx+(p.y-m.from.y)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(p.x-m.from.x-u*dx,p.y-m.from.y-u*dy);
}
export function stepNicole(n:Nicole,a:GardenArena,dt:number,travel?:GardenTravel):ClockEvent[]{
 const out:ClockEvent[]=[];
 if(n.hp<=0){n.boxes=[];return out;}
 const t=Math.min(.10,Math.max(0,dt));if(!Number.isFinite(t)||!t)return out;
 n.age+=t;
 const p=a.player,after=n.hp<n.maxHp*.35,velocity=travel?Math.hypot(travel.velocity.x,travel.velocity.y):0;
 n.boxes=n.boxes.filter(b=>b.hp>0);
 for(const b of [...n.boxes]){
  if(travel&&velocity>18&&sweptDistance(b.p,travel)<p.r+16&&b.kickUntil<=n.age){
   b.vx=travel.velocity.x*1.8;b.vy=travel.velocity.y*1.8;b.kickUntil=n.age+.28;
  }
  const x=b.p.x+b.vx*t,y=b.p.y+b.vy*t;
  if(Math.min(x,y,a.size-x,a.size-y)<13||a.rocks.some(r=>dist(r,{x,y})<r.r+13)){b.vx*=-.25;b.vy*=-.25;}
  else b.p={x,y};
  b.vx*=Math.max(0,1-2.5*t);b.vy*=Math.max(0,1-2.5*t);
  b.fuse-=t;
  if(b.fuse>0)continue;
  n.boxes=n.boxes.filter(x=>x!==b);
  const range=b.kind==="blue"?116:b.kind==="yellow"?134:b.kind==="black"?72:94;
  const targets=[p,...a.normal,{...n,r:36}].filter(v=>v.hp>0&&hit(b.p,v,b.kind,range)).map(x=>x.id);
  out.push({type:"blast",id:b.id,shape:b.kind,at:b.p,range,targets});
  if(b.kind==="black")for(let i=0;i<3;i++){
   const angle=i*2.1, point={x:Math.max(18,Math.min(a.size-18,b.p.x+Math.cos(angle)*50)),y:Math.max(18,Math.min(a.size-18,b.p.y+Math.sin(angle)*50))};
   const x=box(n,point,"red",.82+i*.12,0,a);if(x)out.push({type:"spawn",id:x.id});
  }
  const near=n.boxes.filter(x=>x.chain>0&&x.chain===b.chain&&dist(x.p,b.p)<88).sort((a,b)=>a.fuse-b.fuse)[0];
  if(near)near.fuse=Math.min(near.fuse,.62);
 }
 if(n.mode!=="wind"&&n.power<=0){n.mode="wind";n.clock=after?2.35:1.7;out.push({type:"key-open"});}
 n.clock-=t;
 if(n.mode==="wind"){
  if(n.clock<=0){n.power=100;n.mode="hunt";n.clock=.48;out.push({type:"rewind"});}
  return out;
 }
 if(n.mode==="hunt"){
  const v=dist(n,p),target=after?134:111;
  const slow=n.power<24?.57:1;
  if(v>98){
   const travel=target*t*slow*(a.walkRatio??1),x=n.x+(p.x-n.x)/v*travel,y=n.y+(p.y-n.y)/v*travel;
   if(!a.rocks.some(r=>dist(r,{x,y})<r.r+36)){n.x=x;n.y=y;n.power=Math.max(0,n.power-t*(after?6:4));}
  }
  if(n.clock<=0){n.mode="telltale";n.clock=after?.54:.72;n.aim={
   x:Math.max(36,Math.min(a.size-36,p.x+(p.vx??0)*.29)),y:Math.max(36,Math.min(a.size-36,p.y+(p.vy??0)*.29))};}
  return out;
 }
 if(n.clock>0)return out;
 const pattern=n.turn%4;
 if(pattern===0){
  const x=box(n,n.aim,colors[n.turn%4],1.65,0,a);if(x)out.push({type:"spawn",id:x.id});
 }else if(pattern===1){
  if(n.dashLeft===0)n.dashLeft=3;
  if(!a.rocks.some(r=>dist(r,n.aim)<r.r+36)){n.x=n.aim.x;n.y=n.aim.y;out.push({type:"jump",to:{...n.aim}});}
  const x=box(n,{x:n.x,y:n.y},"yellow",1.4,0,a);if(x)out.push({type:"spawn",id:x.id});
  if(--n.dashLeft>0){n.aim={x:Math.max(36,Math.min(a.size-36,p.x+(p.vx??0)*.27)),y:Math.max(36,Math.min(a.size-36,p.y+(p.vy??0)*.27))};n.clock=.64;return out;}
 }else if(pattern===2){
  for(const b of n.boxes)b.fuse=b.fuse<=.62?b.fuse:Math.max(.62,b.fuse*.55);
 }else {
  const d=dist(n,p)||1, signed={x:(p.y-n.y)/d,y:-(p.x-n.x)/d};
  for(let i=0;i<4;i++){
   const pos={x:Math.max(16,Math.min(a.size-16,n.aim.x+signed.x*(i-1.5)*59)),y:Math.max(16,Math.min(a.size-16,n.aim.y+signed.y*(i-1.5)*59))};
   const x=box(n,pos,colors[i],1.39+i*.45,n.turn+1,a);if(x)out.push({type:"spawn",id:x.id});
  }
 }
 n.power=Math.max(0,n.power-(after?23:17));n.turn++;n.mode="hunt";n.clock=after?1.1:1.68;return out;
}
