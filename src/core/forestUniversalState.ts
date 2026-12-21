import { hasForestDuet } from "./forestAttackCards";
import { exact, validForestDuetReceipt, type ForestDuetReceipt } from "./forestDuetProof";
import { forestSwordBase, validForestSoloOrbit, validForestSoloSword, type ForestSoloOrbit, type ForestSoloSword } from "./forestAnnihilationCard";
import type { Run,Vec } from "./types";
import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";

export type WeaponEffectTag="orb"|"satellite"|"sword"|"meteor"|"smite"|"curtain"|"hammer"|"wind";
export type Strike={raw:number;id:number;kind:"attack"|"skill"|"card";soloTarget?:number};
type DuetWeapon=ForestDuetReceipt&{slot:number;origin:Vec;raw:number;aimed?:true};
export type WeaponEffect={weapon:UniversalWeaponId;tag:WeaponEffectTag; origin:Vec;point:Vec;direction:Vec;radius:number;wait:number;life:number;length:number;traveled:number;attack:Strike; target?:number;hits:number[];resolved:boolean;soloSword?:ForestSoloSword;duet?:DuetWeapon;duetSourceSlot?:number;};
export type WeaponClock={left:number;angle:number;cycle:number;cycleAction?:{id:number;factor:1|2;duet?:ForestDuetReceipt};soloOrbit?:ForestSoloOrbit;contacts:{target:number;orb:number;left:number}[]};
export type UniversalRuntime={schema:1;clocks:Partial<Record<UniversalWeaponId,WeaponClock>>;effects:WeaponEffect[]};
const honest=(v:unknown,m=1e12)=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=m;
const integer=(v:unknown,m=1e12)=>honest(v,m)&&Number.isSafeInteger(v)&&Number(v)>0;
const point=(p:Vec)=>!!p&&honest(p.x,1e6)&&honest(p.y,1e6);
const same=(a:Vec,b:Vec)=>a.x===b.x&&a.y===b.y;
const gap=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const weaponEchoKeys=["slot","origin","raw"] as const;
function validWeaponEcho(s:Run,e:WeaponEffect){
  const q=e.duet;
  if(e.attack.kind!=="card")return q===undefined&&e.attack.kind===FOREST_WEAPONS[e.weapon].damageType;
  if(!q||!validForestDuetReceipt(s,q,e.attack.id,q.aimed===true?[...weaponEchoKeys,"aimed"]:weaponEchoKeys)||
    e.duetSourceSlot!==undefined||e.attack.soloTarget!==undefined||e.soloSword!==undefined||
    !exact(q.origin,["x","y"])||!same(q.origin,e.origin)||q.raw!==e.attack.raw||
    Math.abs(Math.hypot(e.direction.x,e.direction.y)-1)>1e-6||e.hits.length>1||s.time-q.at>4.01)return false;
  if(e.tag==="satellite")return q.slot===0&&q.aimed===undefined&&e.radius===13&&e.wait===0&&
    e.life<=.19+1e-8&&e.resolved&&e.traveled===0&&!e.hits.length;
  if(e.tag!=="sword"||!Number.isSafeInteger(q.slot)||q.slot<0||q.slot>=12||e.radius!==10||
    e.traveled>e.length+1e-6||e.wait>0&&q.aimed===true)return false;
  const blade=forestSwordBase(e.origin,q.slot);
  return e.wait<=blade.delay+1e-8&&(e.resolved||gap(blade.base,e.point)<=e.traveled+1e-6)&&
    (q.aimed===true||(e.traveled===0&&!e.resolved&&same(e.point,blade.base)&&same(e.direction,blade.direction)));
}
export function validUniversalRuntime(s:Run,r:UniversalRuntime){
  const g=s.journey?.growth, tags:Record<UniversalWeaponId,WeaponEffectTag>={orbGuard:"orb",orbitalSatellite:"satellite",swordArray:"sword",meteorRain:"meteor",smite:"smite",skyCurtain:"curtain",ironHammer:"hammer",windTome:"wind"};
  let bySwordAction:Map<number,{origin:Vec;target:number;blades:Set<number>}>|undefined;
  let echoGroups:Map<number,{proof:DuetWeapon;weapon:UniversalWeaponId;slots:Set<number>}>|undefined;
  let sourceSlots:Map<string,WeaponEffect>|undefined;
  let awaiting:WeaponEffect[]|undefined;
  return !!g&&!!r&&r.schema===1&&!!r.clocks&&typeof r.clocks==="object"&&!Array.isArray(r.clocks)
    &&Object.entries(r.clocks).every(([key,c])=>{
      const id=key as UniversalWeaponId;
      return Object.hasOwn(FOREST_WEAPONS,id)&&g.universals[id]?.enabled===true&&!!c&&honest(c.left,30)&&c.left>=0&&honest(c.angle,7)&&(c.cycle===0||integer(c.cycle,s.nextId-1))
        &&(c.cycleAction===undefined||id==="orbGuard"&&c.cycle>0&&!!g.attackCards&&!!c.cycleAction&&
          exact(c.cycleAction,c.cycleAction.duet===undefined?["id","factor"]:["id","factor","duet"])&&
          (c.cycleAction.duet===undefined||validForestDuetReceipt(s,c.cycleAction.duet,c.cycleAction.id)&&c.cycleAction.duet.at+15>=s.time)&&
          (c.cycleAction.id===0&&c.cycleAction.factor===1||
            integer(c.cycleAction.id,g.attackCards.lastAction)&&c.cycleAction.id>c.cycle&&
            (c.cycleAction.factor===1||c.cycleAction.factor===2&&s.player.upgrades.triple_beat===1)))
        &&(id==="orbGuard"?validForestSoloOrbit(s,c):c.soloOrbit===undefined)
        &&Array.isArray(c.contacts)&&c.contacts.length<=240&&c.contacts.every(t=>!!t&&integer(t.target,s.nextId-1)&&[0,1,2].includes(t.orb)&&honest(t.left,1)&&t.left>=0);
    })
    &&Array.isArray(r.effects)&&r.effects.length<=100&&r.effects.every(e=>{
      if(!(
      !!e&&Object.hasOwn(FOREST_WEAPONS,e.weapon)&&g.universals[e.weapon]?.enabled===true&&tags[e.weapon]===e.tag
      &&point(e.origin)&&point(e.point)&&point(e.direction)&&[e.radius,e.wait,e.life,e.length,e.traveled].every(n=>honest(n,10_000)&&n>=0)
      &&!!e.attack&&honest(e.attack.raw)&&e.attack.raw>0&&integer(e.attack.id,s.nextId-1)
      &&(e.tag==="smite"?integer(e.target,s.nextId-1):e.target===undefined)&&typeof e.resolved==="boolean"
      &&Array.isArray(e.hits)&&e.hits.length<=1200&&new Set(e.hits).size===e.hits.length&&e.hits.every(i=>integer(i,s.nextId-1))
      &&validForestSoloSword(s,e)&&validWeaponEcho(s,e)))return false;
      if(e.duet){
        echoGroups??=new Map();
        const q=e.duet,first=echoGroups.get(e.attack.id);
        if(first){
          if(first.weapon!==e.weapon||first.proof.ordinal!==q.ordinal||first.proof.at!==q.at||
            !same(first.proof.origin,q.origin)||first.proof.raw!==q.raw||first.slots.has(q.slot))return false;
          first.slots.add(q.slot);
        }else echoGroups.set(e.attack.id,{proof:q,weapon:e.weapon,slots:new Set([q.slot])});
        if(e.tag==="sword"&&!q.aimed)(awaiting??=[]).push(e);
      }
      if(e.duetSourceSlot!==undefined){
        const slot=e.duetSourceSlot,key=e.attack.id+":"+slot;
        if(!hasForestDuet(s)||e.tag!=="sword"||e.attack.kind!=="attack"||!Number.isSafeInteger(slot)||slot<0||slot>=12||
          e.resolved||e.traveled!==0||(e.soloSword&&e.soloSword.blade!==slot))return false;
        sourceSlots??=new Map();if(sourceSlots.has(key))return false;sourceSlots.set(key,e);
      }
      const proof=e.soloSword;
      if(!proof)return true;
      bySwordAction??=new Map();
      let group=bySwordAction.get(e.attack.id);
      if(!group)bySwordAction.set(e.attack.id,group={origin:e.origin,target:proof.claim.body.id,blades:new Set()});
      if(group.origin.x!==e.origin.x||group.origin.y!==e.origin.y||group.target!==proof.claim.body.id||group.blades.has(proof.blade))return false;
      group.blades.add(proof.blade);return true;
    })&&(!awaiting||awaiting.every(e=>{
      const primary=sourceSlots?.get(e.attack.id+":"+e.duet!.slot);
      return !!primary&&same(primary.origin,e.origin)&&same(primary.point,e.point)&&
        same(primary.direction,e.direction)&&primary.length===e.length&&primary.wait===e.wait;
    }))&&(!sourceSlots||sourceSlots.size===awaiting?.length);
}
