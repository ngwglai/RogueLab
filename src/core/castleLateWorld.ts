import {attack06} from "./balance06";
import {noteBossMotion04} from "./chapterBossMotion04";
import type { Combat } from "./combat";
import type { Bullet, Enemy, EnemyId, Run, Vec } from "./types";
import { LIMITS } from "../data/content";
import { behavior } from "./enemyBehavior";
import { addBuff } from "./environment";
import { distance,move,unit } from "./math";
import { captureMia,crossingMiaMirror,damageMiaProp,newMia,stepMia,type MiaAttack } from "./castleMia";
import { newSelena,selenaClock,selenaLinks,stepSelena } from "./castleSelena";
import { validMia,validSelena } from "./castleLateSave";
import type { Notice } from "./castleBosses";

type Spawn=(c:Combat,id:EnemyId,p:Vec)=>Enemy|undefined;
const point=(p:Vec):Vec=>({x:p.x,y:p.y});
const heading=(p:Vec,q:Vec)=>unit(q.x-p.x,q.y-p.y);
const add=(p:Vec,v:Vec,r:number)=>({x:p.x+v.x*r,y:p.y+v.y*r});
const axis=(a:number)=>({x:Math.cos(a),y:Math.sin(a)});
export function admitLateCastleBoss(s:Run,e:Enemy){
 if(e.kind==="mia")e.castleLate=newMia(e.id,captureMia(s));
 else if(e.kind==="selena")e.castleLate=newSelena(e.id);
}
function projectile(c:Combat,e:Enemy,p:Vec,d:Vec,damage:number,kind:string,speed:number,r:number,life:number,splitAt?:number){
 c.shoot(point(p),d,damage,kind,e.kind,true,{vx:d.x*speed,vy:d.y*speed,r,life,
  motion:{owner:e.id,wait:0,turn:0,track:0,bounces:0,...(splitAt===undefined?{}:{bounceIn:splitAt})}});
}
function field(c:Combat,e:Enemy,p:Vec,dir:Vec,damage:number,shape:"fan"|"bar",extent:number,r:number,halfAngle:number,kind:string){
 const z=c.zone(point(p),r,damage,kind,true,0,.07,e.kind);
 if(z)z.shape={kind:shape,angle:Math.atan2(dir.y,dir.x),length:extent,halfAngle,owner:e.id,omega:0,vx:0,vy:0};
}
function miaAttack(c:Combat,e:Enemy,x:MiaAttack){
 const k=x.echo?"mia-echo":"mia-shot", d=x.dir,p=x.p, f=x.factor*attack06(c.s),a=Math.atan2(d.y,d.x);
 if(x.form==="arc")field(c,e,p,d,26*f,"fan",151,151,.71,"mia-arc");
 else if(x.form==="frost"||x.form==="lightning")field(c,e,x.form==="frost"?p:add(p,d,188),d,21*f,"fan",x.form==="frost"?125:49,x.form==="frost"?125:49,Math.PI,"mia-"+x.form);
 else if(x.form==="beam")field(c,e,add(p,d,250),d,32*f,"bar",500,18,.1,"mia-laser");
 else if(x.form==="arrow"){
  for(const i of [-1,0,1])projectile(c,e,p,axis(a+i*.145),15*f,k,335,7,2.1);
 }else if(x.form==="orbit"){
  for(let i=0;i<3;i++){
   const n=axis(a+i*2*Math.PI/3),v=axis(a+i*2*Math.PI/3+Math.PI/2);
   c.shoot(add(p,n,94),v,12*f,k,e.kind,true,{vx:v.x*150,vy:v.y*150,r:11,life:1.8,
    motion:{owner:e.id,wait:0,turn:150/94,track:0,bounces:0}});
  }
 }else if(x.form==="summon"){
  for(const i of [-1,1])projectile(c,e,add(p,axis(a+Math.PI/2),i*27),d,13*f,k,204,10,1.85);
 }else if(x.form==="ember")projectile(c,e,p,d,24*f,k,247,15,2.4);
}
export function lateCastleProjectile(c:Combat,b:Bullet,from:Vec,dt:number){
 const s=c.s;
 if(!b.motion||b.life<=0||!(b.kind.startsWith("mia-")||b.kind.startsWith("selena-")))return;
 const e=s.enemies.find(x=>x.id===b.motion!.owner&&x.hp>0);
 if(!e?.castleLate)return;
 if(b.kind!=="mia-beam"&&s.rocks.some(o=>{
  const dx=b.x-from.x,dy=b.y-from.y,u=Math.min(1,Math.max(0,((o.x-from.x)*dx+(o.y-from.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(from.x+u*dx-o.x,from.y+u*dy-o.y)<o.r+b.r;
 })){b.life=0;return;}
 if(b.kind==="mia-shot"&&e.castleLate.kind==="mia"){
  const mirror=crossingMiaMirror(e.castleLate,from,b,false);
  if(mirror){
   const d=heading(mirror.p,s.player);
   projectile(c,e,add(mirror.p,d,22),d,b.damage*.52,"mia-echo",Math.hypot(b.vx,b.vy),b.r,Math.min(1.3,b.life));
   b.kind="mia-passed"; // Original continues, but neither original nor echo may replicate again.
  }
 }
 if(b.kind==="selena-crescent"&&b.motion.bounceIn!==undefined&&(b.motion.bounceIn-=dt)<=0){
  const a=Math.atan2(b.vy,b.vx);
  for(const i of [-2,-1,0,1,2])projectile(c,e,b,axis(a+i*.22),b.damage*.69,"selena-fragment",245,8,1.55);
  b.life=0;
 }
}
export function tickLateCastle(c:Combat,e:Enemy,dt:number,spawn:Spawn,walkRatio=1){
 const s=c.s,z=e.castleLate; if(!z)return;
 const p=s.player;
 const a={player:{x:p.x,y:p.y,r:16},speed:p.speed,width:LIMITS.world,height:LIMITS.world,solids:s.rocks};
 if(z.kind==="mia"){
  const props=s.enemies.filter(x=>x.castleProp?.owner===e.id);
  for(const x of stepMia(z,e.hp,e.maxHp,e,a,dt)){
   if(x.type==="attack"){
    const bullets=s.bullets.length,zones=s.zones.length;miaAttack(c,e,x.a);
    if(s.chapterTerrain04&&!x.a.echo&&x.a.source===0&&(s.bullets.length>bullets||s.zones.length>zones))noteBossMotion04(s,e,"release",x.a.dir.x);
   }
   else if(x.type==="heal")e.hp=Math.min(e.maxHp,e.hp+x.value);
   else if(x.type==="swap"){e.x=x.p.x;e.y=x.p.y;}
   else{
    const d=heading(e,x.p);move(e,d.x*x.speed*dt*walkRatio,d.y*x.speed*dt*walkRatio,e.r,s.rocks);
   }
  }
  for(const obj of props)if(!z.props.some(x=>x.id===obj.castleProp!.local))obj.hp=0;
  for(const item of [...z.props]){
   let obj=props.find(x=>x.castleProp!.local===item.id&&x.hp>0);
   if(!obj){obj=spawn(c,"crawler",point(item.p));
    if(!obj){damageMiaProp(z,item.id,1e7);continue;}
    obj.castleProp={owner:e.id,local:item.id};behavior(obj).rewardless=true;obj.maxHp=item.hp;
   }
   obj.x=item.p.x;obj.y=item.p.y;obj.r=17;obj.hp=item.hp;
  }
 }else{
  const previous=z.previous??p;
  const velocity=dt>0?{x:(p.x-previous.x)/dt,y:(p.y-previous.y)/dt}:{x:0,y:0};
  for(const x of stepSelena(z,e.hp,e.maxHp,e,a,velocity,dt)){
   if(x.type==="damage")c.hurt(x.damage*attack06(c.s));
   else if(x.type==="blessing")addBuff(s,"speed",2);
   else if(x.type==="advance"){
    const n=heading(e,x.at);move(e,n.x*x.speed*dt*walkRatio,n.y*x.speed*dt*walkRatio,e.r,s.rocks);
   }else if(x.type==="pull"){
    const pull=(v:Vec,r:number)=>{
     const d=distance(v,x.at);if(d<1||d>x.r)return;
     const n=heading(v,x.at),dx=Math.min(d,x.strength*x.dt*(1-d/x.r));
     move(v,n.x*dx,n.y*dx,r,s.rocks);
    };
    pull(p,16);
    for(const target of s.enemies)if(target!==e&&target.hp>0&&!target.castleProp)pull(target,target.r);
    for(const b of s.bullets)if(b.life>0&&!b.forestFlight)pull(b,b.r);
   }else if(x.kind==="fall"||x.kind==="burst"){
    field(c,e,x.at,x.dir,(x.kind==="burst"?34:26)*attack06(c.s),"fan",x.kind==="burst"?76:48,x.kind==="burst"?76:48,Math.PI,"selena-"+x.kind);
   }else if(x.kind==="crescent")projectile(c,e,x.at,x.dir,33*attack06(c.s),"selena-crescent",236,23,2,.91);
   else{
    const n=z.phase===2?1+x.index%3:1,v=Math.atan2(x.dir.y,x.dir.x);
    for(let i=0;i<n;i++)projectile(c,e,x.at,axis(v+(i-(n-1)*.5)*.21),19*attack06(c.s),"selena-star",218+21*(x.index%3),8,2.45);
   }
  }
 }
}
export function defeatLateCastle(e:Enemy){
 const z=e.castleLate;if(!z)return;
 if(z.kind==="mia"){z.props=[];z.armed=[];delete z.switch;}
 else{delete z.wave;delete z.pending;z.dark=[];if(z.finale==="chant")z.finale="spent";}
}
export function lateCastleNotices(e:Enemy):Notice[]{
 const z=e.castleLate;if(!z)return [];
 if(z.kind==="mia"){
  const marks:Notice[]=z.props.map(x=>({kind:"frame",keys:"mia-"+x.role,p:x.p,r:22,
   eta:x.id===z.switch?.id?z.switch.due-z.t:0,index:x.id}));
  for(const x of z.armed){
   const length=x.form==="beam"?500:x.form==="arc"?151:210;
   if(x.form==="lightning"||x.form==="frost"||x.form==="ward"||x.form==="heal")marks.push({kind:"disc",keys:"mia-"+x.form,p:x.form==="lightning"?add(x.p,x.dir,188):x.p,r:x.form==="lightning"?49:125,eta:x.due-z.t});
   else marks.push({kind:"path",keys:"mia-"+x.form,p:x.p,end:add(x.p,x.dir,length),r:x.form==="beam"?18:8,eta:x.due-z.t});
  }
  return marks;
 }
 const marks:Notice[]=Array.from({length:12},(_,i)=>({kind:"glyph",keys:(z.dark[i]??0)>z.t?"selena-dim":"selena-clock",
  p:selenaClock(e,i,z.phase),r:10,eta:z.pending?.kind==="star"&&z.pending.index===i?z.pending.at-z.t:0,index:i+1}));
 const x=z.pending;
 if(x) {
  const eta=Math.max(0,x.at-z.t);
  if(x.kind==="links")for(const [p,end] of selenaLinks(x,Math.max(x.at,z.t)))marks.push({kind:"path",keys:"selena-links",p,end,r:5,eta});
  else if(x.kind==="mark")marks.push({kind:"path",keys:"selena-mark",p:add(x.p,{x:-x.dir.y,y:x.dir.x},-1400),end:add(x.p,{x:-x.dir.y,y:x.dir.x},1400),r:7,heading:x.dir,center:x.p,mark:x.mark??"sun",eta});
  else if(x.kind==="fall"||x.kind==="gravity")marks.push({kind:"disc",keys:"selena-"+x.kind,p:x.p,r:x.kind==="fall"?48:245,eta});
  else marks.push({kind:"path",keys:"selena-"+x.kind,p:x.p,end:add(x.p,x.dir,250),r:x.kind==="crescent"?23:8,eta});
 }
 return marks;
}
export function validateLateCastle(e:Enemy){
 return !e.castleLate||(e.kind===e.castleLate.kind&&!e.castleBoss&&
  (e.castleLate.kind==="mia"?validMia(e.castleLate,e.id,LIMITS.world):validSelena(e.castleLate,e.id,LIMITS.world)));
}
