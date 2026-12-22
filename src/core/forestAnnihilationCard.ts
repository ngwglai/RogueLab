import { ENEMIES, LIMITS } from "../data/content";
import { segmentCircleTime } from "./attackGeometry";
import { supportsForestAnnihilation } from "./rulesets";
import { FOREST_FEIYE_ID } from "../data/characters";
import type { Bullet, Enemy, EnemyId, Run, Vec } from "./types";
import type { ForestProjectile } from "./forestCombatState";
import type { WeaponClock, WeaponEffect } from "./forestUniversalState";

export const FOREST_ANNIHILATION_POINTS=2;
export const FOREST_ANNIHILATION_BOW_SPEED=660;
export const FOREST_FIREBALL_SPEED=640;
export const hasForestAnnihilation=(s:Run)=>supportsForestAnnihilation(s)&&!!s.journey?.growth&&s.player.upgrades.annihilation===1;

const EPS=1e-6;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const keys=(x:unknown,expected:readonly string[])=>obj(x)&&Object.keys(x).length===expected.length&&expected.every(k=>Object.hasOwn(x,k));
const number=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v:unknown,min:number,max:number):v is number=>number(v,min,max)&&Number.isSafeInteger(v);
const eq=(a:number,b:number,eps=EPS)=>Math.abs(a-b)<=eps;
const norm=(p:Vec)=>Math.hypot(p.x,p.y);
const dist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(v:Vec)=>keys(v,["x","y"])&&number(v.x,0,LIMITS.world)&&number(v.y,0,LIMITS.world);
const heading=(v:Vec)=>keys(v,["x","y"])&&number(v.x,-1,1)&&number(v.y,-1,1)&&eq(norm(v),1);
const end=(o:Vec,d:Vec,range:number)=>({x:o.x+d.x*range,y:o.y+d.y*range});
const clampWorld=({x,y}:Vec)=>({x:Math.max(0,Math.min(LIMITS.world,x)),y:Math.max(0,Math.min(LIMITS.world,y))});
const clone=(p:Vec):Vec=>({x:p.x,y:p.y});
const pv=(a:Vec,b:Vec)=>eq(a.x,b.x)&&eq(a.y,b.y);

export function uniqueForestBattleTarget(s:Run,scope:Iterable<Enemy>,reachable:(e:Enemy)=>boolean=()=>true){
  if(!hasForestAnnihilation(s))return;
  let only:Enemy|undefined;
  for(const e of scope){
    // Summoned combatants count. Destructible mechanic objects don't get a bonus.
    if(e.hp<=0||e.forestTarget||e.id===only?.id||!reachable(e))continue;
    if(only)return;
    only=e;
  }
  return only;
}

/** Runtime damage never accepts a raw target ID as authority. Only an actual
 * attack shape can mint this one-use capability, which is not serialized. */
declare const soloBrand:unique symbol;
export type ForestSoloApproval={readonly [soloBrand]:true};
const approvals=new WeakMap<object,{run:Run;action:number;target:number}>();
export function confirmForestSoloHit(s:Run,action:number,target:number|undefined){
  if(target===undefined||!hasForestAnnihilation(s))return;
  const key=Object.freeze({}) as ForestSoloApproval;
  approvals.set(key,{run:s,action,target});return key;
}
export function useForestSoloHit(s:Run,action:number|undefined,body:Enemy,approval:ForestSoloApproval|undefined){
  if(!approval)return;
  const k=approvals.get(approval);
  if(!k||k.run!==s||k.action!==action||k.target!==body.id)return;
  approvals.delete(approval);return k.target;
}

type Body=Vec&{id:number;kind:EnemyId;r:number};
const body=(e:Enemy):Body=>({...clone(e),id:e.id,kind:e.kind,r:e.r});
type Claim={record:string;action:number;at:number;body:Body};
type Ray={claim:Claim;origin:Vec;direction:Vec;range:number;clearThrough:number};
export type ForestSoloArrow=Ray&{bullet:number;launchPierce:number;launchHoming:boolean;launchSplit:boolean;paid?:true};
export type ForestSoloSword=Ray&{blade:number};
export type ForestSoloOrbit={state:"waiting"|"denied";record:string;cycle:number;born:number}|
  {state:"claimed";record:string;cycle:number;born:number;claim:Claim;
   origin:Vec;angle:number;range:number;firstOrb:number};

function snapshot(s:Run,action:number,target:Enemy):Claim{
  return {record:s.recordId!,action,at:s.time,body:body(target)};
}
function validBody(s:Run,b:Body){
  if(!keys(b,["id","kind","x","y","r"])||!integer(b.id,1,s.nextId-1)||typeof b.kind!=="string"||
    !Object.hasOwn(ENEMIES,b.kind)||!number(b.r,1,512)||!point(clone(b)))return false;
  // A target can move or die while the attack is in flight. Never replace its
  // archived position with its current one or select a coincident body.
  const live=s.enemies.find(e=>e.id===b.id);
  return !live||!live.forestTarget&&live.kind===b.kind&&eq(live.r,b.r);
}
function validClaim(s:Run,c:Claim,action:number){
  return hasForestAnnihilation(s)&&!!c&&keys(c,["record","action","at","body"])&&
    c.record===s.recordId&&c.action===action&&integer(c.action,1,s.nextId-1)&&number(c.at,0,s.time+EPS)&&validBody(s,c.body);
}
function rayGeometry(ray:Ray,radius:number,clamped:boolean){
  const tip=end(ray.origin,ray.direction,ray.range);
  const hit=segmentCircleTime(ray.origin,clamped?clampWorld(tip):tip,ray.claim.body,ray.claim.body.r+radius);
  return hit!==undefined&&hit<ray.clearThrough&&number(ray.clearThrough,0,1+EPS);
}
function validRay(s:Run,r:Ray,action:number,pad:number,clamped=false){
  return validClaim(s,r.claim,action)&&r.claim.body.id<action&&point(r.origin)&&heading(r.direction)&&
    number(r.range,1,6500)&&rayGeometry(r,pad,clamped);
}
function makeRay(s:Run,action:number,target:Enemy|undefined,origin:Vec,direction:Vec,range:number,clearThrough:number){
  if(!target||!hasForestAnnihilation(s)||target.id>=action)return;
  return {claim:snapshot(s,action,target),origin:clone(origin),direction:clone(direction),range,clearThrough};
}

/** The same wall/prop priority as the straight ordinary arrow. No damage or retargeting here. */
export function forestSoloArrowReach(s:Run,origin:Vec,direction:Vec,range:number,target:Enemy,props:readonly Enemy[],pierce:number,pad=5){
  const tip=end(origin,direction,range),hit=segmentCircleTime(origin,tip,target,target.r+pad);
  if(hit===undefined)return;
  let clearThrough=1+EPS;
  for(const r of s.rocks){
    const t=segmentCircleTime(origin,tip,r,r.r+pad);
    if(t!==undefined)clearThrough=Math.min(clearThrough,t);
  }
  if(hit>=clearThrough)return;
  for(const prop of props){
    const t=segmentCircleTime(origin,tip,prop,prop.r+pad);
    if(t!==undefined&&(t<hit||(t===hit&&prop.id<target.id))&&--pierce<0)return;
  }
  return clearThrough;
}
export function attachForestSoloArrow(s:Run,b:Bullet,m:ForestProjectile,target:Enemy,
    direction:Vec,props:readonly Enemy[],pierce:number){
  const cap=forestSoloArrowReach(s,b,direction,m.left,target,props,pierce,b.r);
  if(cap===undefined)return;
  const r=makeRay(s,m.attackId,target,b,direction,m.left,cap);
  if(!r)return;
  m.soloTarget=r.claim.body.id;
  m.solo={...r,bullet:b.id,launchPierce:pierce,launchHoming:b.homing,launchSplit:b.split};
}
export function validForestSoloArrow(s:Run,b:Bullet,m:ForestProjectile|undefined){
  if(m?.solo===undefined&&m?.soloTarget===undefined)return true;
  const q=m?.solo;
  const fire=s.character===FOREST_FEIYE_ID;
  if(!m||!q||!keys(q,["claim","origin","direction","range","clearThrough","bullet","launchPierce","launchHoming","launchSplit",...(q.paid===true?["paid"]:[])])||
    !validRay(s,q,m.attackId,fire?7:5)||m.kind!=="attack"||m.group!==undefined||
    m.mirror!==undefined||m.duet!==undefined||m.duetFireball!==undefined||b.reflected!==undefined||b.enemy||
    (fire
      ? m.credit!=="feiye:auto"||b.kind!=="ember"||b.source!=="ember"||b.r!==7||
        b.id!==m.attackId+1||q.launchPierce!==0||q.launchHoming||q.launchSplit||b.hits.length!==0
      : m.credit!=="lief:auto"||b.kind!=="bow"||b.source!=="bow"||s.character!=="ranger"||b.r!==5)||
    q.bullet!==b.id||!integer(q.bullet,m.attackId+1,s.nextId-1)||m.soloTarget!==q.claim.body.id||
    (q.paid===true)!==b.hits.includes(q.claim.body.id)||
    !integer(q.launchPierce,0,LIMITS.enemies)||q.launchPierce-b.hits.length!==b.pierce||
    typeof q.launchHoming!=="boolean"||q.launchHoming!==b.homing||typeof q.launchSplit!=="boolean"||
    b.split!==(q.launchSplit&&!b.hits.length))return false;
  const speed=Math.hypot(b.vx,b.vy),travel=q.range-m.left,age=s.time-q.claim.at;
  const expectedSpeed=fire?FOREST_FIREBALL_SPEED:FOREST_ANNIHILATION_BOW_SPEED;
  const initialLife=fire?q.range/expectedSpeed+.04:Math.min(9.5,q.range/expectedSpeed+.04);
  if(!eq(speed,expectedSpeed)||!number(travel,0,q.range)||dist(q.origin,b)>travel+EPS||
    !eq(b.life,initialLife-travel/speed,5*EPS)||travel/speed>age+.251||age>initialLife+.251)return false;
  return b.homing||(pv(end(q.origin,q.direction,travel),b)&&eq(b.vx,q.direction.x*speed)&&eq(b.vy,q.direction.y*speed));
}

export function makeForestSoloSword(s:Run,action:number,target:Enemy|undefined,origin:Vec,direction:Vec,range:number,
    clearThrough:number,blade:number):ForestSoloSword|undefined{
  const ray=makeRay(s,action,target,origin,direction,range,clearThrough);
  return ray&&rayGeometry(ray,10,true)?{...ray,blade}:undefined;
}
export function forestSwordBase(origin:Vec,blade:number){
  const a=Math.PI*2*blade/12;
  const direction={x:Math.cos(a),y:Math.sin(a)};
  return {direction,base:clampWorld(end(origin,direction,58)),delay:.30+blade*.04};
}
export function validForestSoloSword(s:Run,e:WeaponEffect){
  if(e.soloSword===undefined&&e.attack.soloTarget===undefined)return true;
  const q=e.soloSword;
  if(!q||!keys(q,["claim","origin","direction","range","clearThrough","blade"])||
    e.weapon!=="swordArray"||e.tag!=="sword"||e.resolved||e.attack.kind!=="attack"||e.radius!==10||
    !validRay(s,q,e.attack.id,10,true)||q.claim.body.id!==e.attack.soloTarget||!integer(q.blade,0,11)||
    !eq(e.length,q.range)||e.hits.length)return false;
  const original=forestSwordBase(e.origin,q.blade);
  return pv(q.origin,original.base)&&e.wait<=original.delay+EPS&&
    s.time-q.claim.at<=4+EPS&&dist(q.origin,e.point)<=e.traveled+EPS&&
    (e.traveled!==0||pv(e.point,q.origin)&&pv(e.direction,original.direction));
}

export function bindForestOrbit(s:Run,c:WeaponClock){
  if(hasForestAnnihilation(s)&&c.cycle)c.soloOrbit={state:"waiting",record:s.recordId!,cycle:c.cycle,born:s.time};
}
export function claimForestOrbit(s:Run,c:WeaponClock,action:number,target:Enemy|undefined,range:number,orb:number,hit:Enemy){
  const q=c.soloOrbit;
  if(q?.state!=="waiting")return;
  const identity={record:q.record,cycle:q.cycle,born:q.born};
  c.soloOrbit=target?.id===hit.id?
    {...identity,state:"claimed",claim:snapshot(s,action,target),range,angle:c.angle,origin:clone(s.player),firstOrb:orb}:
    {...identity,state:"denied"};
}
export function validForestSoloOrbit(s:Run,c:WeaponClock){
  const q=c.soloOrbit;
  if(q===undefined)return true;
  if(!q||!hasForestAnnihilation(s)||q.record!==s.recordId||q.cycle!==c.cycle||!integer(q.cycle,1,s.nextId-1)||
    !number(q.born,0,s.time+EPS))return false;
  if(q.state==="waiting"||q.state==="denied")return keys(q,["state","record","cycle","born"]);
  if(q.state!=="claimed"||!keys(q,["state","record","cycle","born","claim","range","angle","origin","firstOrb"])||
    !validClaim(s,q.claim,c.cycleAction?.id||c.cycle)||q.claim.at<q.born||
    !number(q.range,0,LIMITS.world*2)||!number(q.angle,0,Math.PI*2)||!integer(q.firstOrb,0,2)||!point(q.origin))return false;
  const a=q.angle+q.firstOrb*Math.PI*2/3;
  return dist(end(q.origin,{x:Math.cos(a),y:Math.sin(a)},q.range),q.claim.body)<=18+q.claim.body.r+EPS;
}
