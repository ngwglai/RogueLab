import { FOREST_FEIYE_ID } from "../data/characters";
import { LIMITS } from "../data/content";
import { FOREST_ANNIHILATION_BOW_SPEED as BOW_SPEED, FOREST_FIREBALL_SPEED } from "./forestAnnihilationCard";
import { validForestDuetOrdinal } from "./forestAttackCards";
import type { ForestProjectile } from "./forestCombatState";
import type { Bullet, Run, Vec } from "./types";

export type ForestDuetReceipt={record:string;action:number;ordinal:number;at:number};
export type ForestDuetArrow=ForestDuetReceipt&{
  carrier:number;slot:number;count:number;available:number;origin:Vec;
  angle:number;range:number;raw:number;pierce:number;homing:boolean;
};
export type ForestDuetFireball=ForestDuetReceipt&{carrier:number;origin:Vec;angle:number;range:number;raw:number};
const EPS=1e-6;
const between=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v:unknown,min:number,max:number):v is number=>between(v,min,max)&&Number.isSafeInteger(v);
const same=(x:number,y:number,eps=EPS)=>Math.abs(x-y)<=eps;
export const exact=(x:unknown,names:readonly string[])=>!!x&&typeof x==="object"&&!Array.isArray(x)&&
  Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k));
const point=(p:Vec)=>exact(p,["x","y"])&&between(p.x,0,LIMITS.world)&&between(p.y,0,LIMITS.world);
const rx=["record","action","ordinal","at"] as const;
export const forestDuetAngle=(a:number,slot:number,count:number)=>a+(slot-(count-1)/2)*.09;
export const forestDuetReceipt=(s:Run,action:number,ordinal:number):ForestDuetReceipt=>
  ({record:s.recordId!,action,ordinal,at:s.time});
export function validForestDuetReceipt(s:Run,receipt:ForestDuetReceipt|undefined,action:number,fields:readonly string[]=[]){
  return !!receipt&&exact(receipt,[...rx,...fields])&&receipt.record===s.recordId&&receipt.action===action&&
    between(receipt.at,0,s.time+EPS)&&validForestDuetOrdinal(s,receipt.ordinal,action);
}
export function validForestDuetArrow(s:Run,b:Bullet,m:ForestProjectile|undefined){
  if(m?.duet===undefined)return m?.credit!=="duet"||!!m.duetFireball;
  const q=m.duet;
  if(!validForestDuetReceipt(s,q,m.attackId,[
    "carrier","slot","count","available","origin","angle","range","raw","pierce","homing",
  ])||m.credit!=="duet"||m.kind!=="card"||s.character!=="ranger"||b.enemy||
    b.kind!=="bow"||b.source!=="bow"||b.r!==5||b.split||b.reflected!==undefined||
    m.group!==undefined||m.solo!==undefined||m.soloTarget!==undefined||m.mirror!==undefined||
    q.carrier!==b.id||!integer(q.carrier,m.attackId+1,s.nextId-1)||
    !integer(q.count,1,11)||!integer(q.available,1,q.count)||!integer(q.slot,0,q.available-1)||
    !point(q.origin)||!between(q.angle,-Math.PI,Math.PI)||!between(q.range,1,6500)||
    !between(q.raw,0,LIMITS.number)||q.raw!==b.damage||!integer(q.pierce,0,LIMITS.enemies)||
    q.pierce-b.hits.length!==b.pierce||typeof q.homing!=="boolean"||q.homing!==b.homing)return false;
  const speed=Math.hypot(b.vx,b.vy),travel=q.range-m.left,age=s.time-q.at;
  const life=Math.min(9.5,q.range/BOW_SPEED+.04), angle=forestDuetAngle(q.angle,q.slot,q.count);
  if(!same(speed,BOW_SPEED)||!between(travel,0,q.range)||
    Math.hypot(q.origin.x-b.x,q.origin.y-b.y)>travel+EPS||!same(b.life,life-travel/speed,5*EPS)||
    travel/speed>age+.251||age>life+.251)return false;
  return b.homing||(same(b.vx,Math.cos(angle)*speed)&&same(b.vy,Math.sin(angle)*speed)&&
    same(b.x,q.origin.x+Math.cos(angle)*travel)&&same(b.y,q.origin.y+Math.sin(angle)*travel));
}
export function sameDuetArrowFormation(a:ForestDuetArrow,b:ForestDuetArrow){
  return a.carrier-a.slot===b.carrier-b.slot&&a.at===b.at&&a.ordinal===b.ordinal&&a.count===b.count&&a.available===b.available&&a.angle===b.angle&&
    a.origin.x===b.origin.x&&a.origin.y===b.origin.y&&a.raw===b.raw&&a.range===b.range&&a.pierce===b.pierce&&a.homing===b.homing;
}

/** Fireball is a single, straight, non-piercing attack, not a bow formation. */
export function validForestDuetFireball(s:Run,b:Bullet,m:ForestProjectile|undefined){
  const q=m?.duetFireball;
  if(!q)return true;
  if(!m||!validForestDuetReceipt(s,q,m.attackId,["carrier","origin","angle","range","raw"])||
    s.character!==FOREST_FEIYE_ID||m.kind!=="card"||m.credit!=="duet"||b.kind!=="ember"||
    b.source!=="ember"||b.enemy||b.r!==7||b.homing||b.split||b.pierce!==0||b.hits.length!==0||
    b.reflected!==undefined||m.duet!==undefined||m.solo!==undefined||m.soloTarget!==undefined||
    m.mirror!==undefined||m.group!==undefined||q.carrier!==b.id||q.carrier!==m.attackId+2||
    !point(q.origin)||!between(q.angle,-Math.PI,Math.PI)||!between(q.range,1,6500)||
    !between(q.raw,0,LIMITS.number)||b.damage!==q.raw)return false;
  const speed=FOREST_FIREBALL_SPEED,travel=q.range-m.left,age=s.time-q.at;
  const life=q.range/speed+.04, dx=Math.cos(q.angle),dy=Math.sin(q.angle);
  return between(travel,0,q.range)&&same(b.life,life-travel/speed,5*EPS)&&
    travel/speed<=age+.251&&age<=life+.251&&same(b.vx,speed*dx)&&same(b.vy,speed*dy)&&
    same(b.x,q.origin.x+dx*travel)&&same(b.y,q.origin.y+dy*travel);
}
