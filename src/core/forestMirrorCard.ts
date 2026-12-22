import { LIMITS } from "../data/content";
import { segmentCircleTime } from "./attackGeometry";
import type { ForestBullet,ForestProjectile } from "./forestCombatState";
import type { ForestGrowthState } from "./forestGrowthState";
import { FOREST_SAMPLE_RULESET, supportsForestCardInRun } from "./rulesets";
import type { Bullet,Run,Vec } from "./types";

export const FOREST_MIRROR_RULES=Object.freeze({chance:.25,multiplier:3,rangeCap:6500,friendlyKind:"fragment"});
const owner=(s:Run)=>s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const held=(s:Run)=>!!owner(s)&&supportsForestCardInRun(s,"reflection")&&s.player.upgrades.reflection===1;
export function initializeMirrorCard(s:Run,id:string){
  if(id==="reflection"&&held(s))owner(s)!.mirrorContacts??=0;
}
/** Separate deterministic game random stream; loading neither rerolls a collision nor resamples the wave. */
export function forestMirrorRoll(seed:number,ordinal:number){
  let x=(seed^Math.imul(ordinal|0,0x9e3779b9)^
    Math.imul(Math.floor(ordinal/0x100000000),0x27d4eb2f)^0x29e49c63)>>>0;
  x=Math.imul(x^(x>>>16),0x85ebca6b)>>>0;
  x=Math.imul(x^(x>>>13),0xc2b2ae35)>>>0;
  return ((x^(x>>>16))>>>0)/0x100000000<FOREST_MIRROR_RULES.chance;
}
const scale=(damage:number)=>Math.min(LIMITS.number,damage*FOREST_MIRROR_RULES.multiplier);

/** Replace this exact colliding hostile body in place; preserve its radius/life and reverse its real movement.
 * The old hostile owner, status and behavior must not survive into the player's typed card projectile.
 */
export function tryForestReflect(s:Run,b:Bullet,before:Vec,dt:number){
  const g=owner(s),p=s.player;
  if(!held(s)||!g||g.mirrorContacts===undefined||g.mirrorContacts>=LIMITS.number||
    !b.enemy||b.reflected||b.source==="reflection"||s.phase!=="playing"||p.hp<=0||p.invincible>0||!Number.isFinite(b.damage)||b.damage<=0||
    b.life<=0||dt<=0||!Number.isSafeInteger(b.id)||b.id<=0||b.id>=s.nextId)return false;
  const dx=b.x-before.x,dy=b.y-before.y,speed=Math.hypot(dx,dy)/dt;
  if(!Number.isFinite(speed)||speed<=1e-6)return false;
  const t=segmentCircleTime(before,b,p,b.r+16);
  if(t===undefined)return false;
  const ordinal=++g.mirrorContacts;
  if(!forestMirrorRoll(s.seed,ordinal))return false;
  const originalDamage=b.damage;
  Object.assign(b,{
    x:before.x+dx*t,y:before.y+dy*t,vx:-dx/dt,vy:-dy/dt,damage:scale(originalDamage),
    enemy:false,reflected:true,kind:FOREST_MIRROR_RULES.friendlyKind,source:"reflection",
    homing:false,split:false,hits:[],pierce:0,
  });
  delete b.status;
  delete b.motion;
  delete b.forestTimeOwner;
  delete b.forestFlight;
  (b as ForestBullet).forestProjectile={
    kind:"card",left:Math.min(FOREST_MIRROR_RULES.rangeCap,speed*b.life),attackId:b.id,credit:"reflection",
    mirror:{ordinal,originalDamage},
  };
  return true;
}
export function validForestMirrorCard(s:Run,g:ForestGrowthState){
  const n=g.mirrorContacts;
  return held(s)?typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=LIMITS.number:n===undefined;
}
export function validMirrorProjectile(s:Run,b:Bullet,f?:ForestProjectile){
  if(f?.credit!=="reflection")return f?.mirror===undefined&&b.source!=="reflection";
  const m=f.mirror,n=owner(s)?.mirrorContacts??0,speed=Math.hypot(b.vx,b.vy);
  return held(s)&&!!m&&typeof m==="object"&&!Array.isArray(m)&&Object.keys(m).length===2&&
    Number.isSafeInteger(m.ordinal)&&m.ordinal>0&&m.ordinal<=n&&forestMirrorRoll(s.seed,m.ordinal)&&
    Number.isFinite(m.originalDamage)&&m.originalDamage>0&&b.damage===scale(m.originalDamage)&&
    f.kind==="card"&&f.attackId===b.id&&f.group===undefined&&b.source==="reflection"&&
    b.kind===FOREST_MIRROR_RULES.friendlyKind&&!b.enemy&&b.reflected===true&&!b.homing&&!b.split&&
    b.motion===undefined&&b.forestFlight===undefined&&b.status===undefined&&b.pierce===0&&
    Array.isArray(b.hits)&&b.hits.length===0&&Number.isFinite(speed)&&speed>0&&f.left<=speed*b.life+1e-7;
}
