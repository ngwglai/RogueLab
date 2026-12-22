import {ownedMastery} from "./forestMasteryPrivate";
import { hasForestBossContext } from "./cavern25Context";
import type { Run, Enemy, Vec } from "./types";
import { LIMITS } from "../data/content";
import {terrainMove04} from "./chapterTerrain04";

export function activeForestSolids(s:Run): Enemy[]{
  if(!hasForestBossContext(s))return [];
  const mature=s.enemies.filter(e=>e.hp>0&&e.forestTarget?.kind==="bramble"&&e.forestTarget.ready<=s.time&&s.time<e.forestTarget.expires);
  const owners=new Set(mature.length?s.enemies.filter(e=>e.hp>0&&e.kind==="warden"&&hasForestBossContext(s,e.id)).map(e=>e.id):[]);
  return mature.filter(e=>owners.has(e.forestTarget!.owner));
}
export function moveForestPlayer(s:Run,dx:number,dy:number,observeStep?:(x:number,y:number)=>void){
  const mature=activeForestSolids(s), solid=mature.length?[...s.rocks,...mature]:s.rocks;
  terrainMove04(s,s.player,dx,dy,16,ownedMastery(s)==="warrior"?[]:solid,observeStep);
  return solid;
}
export const FOREST_FLIGHT_LIMIT=96,FOREST_POINTS_LIMIT=384;
export interface ForestFlightState { points:Vec[]; brake?:number; rewind?:number; }
export const startForestRewind=(f:ForestFlightState)=>{
  if(f.points.length>1&&f.brake===undefined&&f.rewind===undefined)f.brake=.36;
};
export function recordForestPoint(f:ForestFlightState,p:Vec){
  const last=f.points.at(-1),previous=f.points.at(-2);
  if(last&&last.x===p.x&&last.y===p.y)return;
  if(last&&previous){
    const x=last.x-previous.x,y=last.y-previous.y,u=p.x-last.x,v=p.y-last.y;
    if(Math.abs(x*v-y*u)<1e-10&&x*u+y*v>0){last.x=p.x;last.y=p.y;return;}
  }
  if(f.points.length<FOREST_POINTS_LIMIT)f.points.push({x:p.x,y:p.y});
}
export function forestRewind(f:ForestFlightState,p:Vec&{vx?:number;vy?:number},dt:number,speed:number){
  if(f.brake!==undefined){
    const step=Math.min(f.brake,dt), next=f.brake-step;
    p.x+=(p.vx??0)*step*(next+f.brake)/.72;p.y+=(p.vy??0)*step*(next+f.brake)/.72;
    recordForestPoint(f,p);
    if(next<=1e-9){delete f.brake;f.rewind=.32;}else f.brake=next;
    return true;
  }
  if(f.rewind===undefined)return false;
  if(f.rewind>0){f.rewind=Math.max(0,f.rewind-dt);return true;}
  const q=f.points.at(-2);
  if(!q)return true;
  const d=Math.hypot(q.x-p.x,q.y-p.y),m=speed*dt;
  if(d<=m){p.x=q.x;p.y=q.y;f.points.pop();}
  else {p.x+=(q.x-p.x)*m/d;p.y+=(q.y-p.y)*m/d;}
  return true;
}
export function forestEnemyDamageFactor(s:Run,e:Enemy){
  if(!hasForestBossContext(s,e.id)||e.kind!=="warden"||!e.forestBoss)return 1;
  return e.forestBoss.rooted>0?.65:e.forestBoss.weak>0?1.25:1;
}
export function forestAbsorptionLinks(s:Run){
  if(!hasForestBossContext(s))return [];
  const owners=new Map(s.enemies.filter(e=>e.hp>0&&e.kind==="flora"&&hasForestBossContext(s,e.id)).map(e=>[e.id,e]));
  return s.enemies.flatMap(to=>{
    const t=to.forestTarget;
    if(!t||to.hp<=0||t.pulse>=0||-t.pulse<s.time)return [];
    const from=owners.get(t.owner);
    return from?[{from,to,remaining:-t.pulse-s.time,kind:t.kind}]:[];
  });
}
export function validateForestBossState(s:Run){
  const owners=new Map(s.enemies.map(e=>[e.id,e.kind])),counts=new Map<string,number>();
  if(owners.size!==s.enemies.length)return false;
  let flights=0;
  for(const e of s.enemies){
    if(e.forestBoss){
      const b=e.forestBoss;
      if(!hasForestBossContext(s,e.id)||!["warden","wolfKing","witch","flora"].includes(e.kind)||
        (b.dash!==undefined&&(!Number.isFinite(b.dash.length)||!Number.isFinite(b.dash.speed)||b.dash.speed<0||
          b.dash.length<0||b.dash.length>LIMITS.world||typeof b.dash.bite!=="boolean"))||
        (b.spikes!==undefined&&(!Number.isInteger(b.spikes.remaining)||b.spikes.remaining<1||b.spikes.remaining>4||
          !Number.isFinite(b.spikes.nextAt)))||
        [b.orbit,b.summon,b.haste].some(x=>x!==undefined&&!Number.isFinite(x))||
        typeof b.initialized!=="boolean"||![b.rooted,b.weak,b.roar,b.stage,b.pulse].every(Number.isFinite)||
        b.rooted<0||b.rooted>2.6||b.weak<0||b.weak>2.2||b.roar<0||b.roar>2.25||![0,1].includes(b.stage))return false;
    }
    const t=e.forestTarget;
    if(!t)continue;
    const expected=t.kind==="bramble"?"warden":t.kind==="moon"?"witch":["sun","thorn","bite","star"].includes(t.kind)?"flora":null;
    if(!hasForestBossContext(s,t.owner)||e.kind!=="crawler"||!Number.isSafeInteger(t.owner)||t.owner<=0||t.owner===e.id||
      !expected||(owners.has(t.owner)&&owners.get(t.owner)!==expected)||
      ![t.born,t.ready,t.expires,t.pulse].every(Number.isFinite)||t.ready<t.born||t.expires<t.ready||
      t.expires-t.born>40||(t.kind==="moon"&&!Number.isFinite(t.angle)))return false;
    const k=expected+":"+t.owner,n=(counts.get(k)??0)+1;counts.set(k,n);
    if(n>(expected==="warden"?24:expected==="witch"?6:12))return false;
  }
  for(const z of s.zones){
    if(z.kind!=="forestLoneRoar" && z.forestOwner===undefined)continue;
    if(!hasForestBossContext(s,z.forestOwner)||z.kind!=="forestLoneRoar"||z.source!=="wolfKing"||
      z.anchor!==undefined||z.shape!==undefined||!z.enemy||typeof z.forestOwner!=="number"||
      !Number.isSafeInteger(z.forestOwner)||z.forestOwner<1||z.forestOwner>=s.nextId||
      (owners.has(z.forestOwner)&&owners.get(z.forestOwner)!=="wolfKing"))return false;
  }
  for(const b of s.bullets){
    const f=b.forestFlight;if(!f)continue;
    if(!b.motion||!hasForestBossContext(s,b.motion.owner)||!b.enemy||b.source!=="witch"||
      !Number.isSafeInteger(b.motion.owner)||b.motion.owner<=0||
      (owners.has(b.motion.owner)&&owners.get(b.motion.owner)!=="witch")||
      ++flights>FOREST_FLIGHT_LIMIT||!Array.isArray(f.points)||!f.points.length||f.points.length>FOREST_POINTS_LIMIT||
      !f.points.every(p=>p!=null&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=LIMITS.world&&p.y<=LIMITS.world)||
      (f.brake!==undefined&&(!Number.isFinite(f.brake)||f.brake<0||f.brake>.36||f.rewind!==undefined))||
      (f.rewind!==undefined&&(!Number.isFinite(f.rewind)||f.rewind<0||f.rewind>.32)))return false;
  }
  return true;
}
