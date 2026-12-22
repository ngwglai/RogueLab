import { cavern25OwnsActiveActor, gardenBorrowedCavern } from "./cavern25Context";
import type { Combat } from "./combat";
import type { Enemy, Run, Vec } from "./types";
import { LIMITS } from "../data/content";
import { hitCrystals } from "./environment";
import { clamp, distance, move, segmentDistance, unit } from "./math";
import { cavernSweep } from "./cavernPhysics";
export interface QueenState {
  attack:"create"|"ray"|"chain"|"orbit"; cycle:number; wait:number; pulse:number;
  tell:number; active:number; phase:0|1; direction:Vec; origin:Vec;
  points:Vec[]; targets:number[]; pendingRed?:{id:number;fire:number}[];
}
type Lens={id:number;at:Vec;r:number;kind:"red"|"blue"|"gold"|"violet"|"white"|"rock"};
export function queenLenses(s:Run):Lens[]{
  return s.rocks.map((r,i):Lens=>{
    if(r.cavernObstacle?.kind==="violet"||r.cavernObstacle?.kind==="white")return {id:r.cavernObstacle.id,at:r,r:r.r,kind:r.cavernObstacle.kind};
    const original=s.environment?.crystals.find(x=>x.id===r.crystalId);
    return original ? {id:original.id,at:r,r:r.r,kind:original.type==="blast"?"red":original.type==="ice"?"blue":"gold"}:
      {id:-i-1,at:r,r:r.r,kind:"rock"};
  });
}
export interface PrismBeam{a:Vec;b:Vec;target?:Lens}
export function prismPath(s:Run, origin:Vec,direction:Vec, hops=2):PrismBeam[]{
  const lenses=queenLenses(s),paths:PrismBeam[]=[];
  const walk=(a:Vec,n:Vec,cost:number,seen:number[])=>{
    if(paths.length>=9)return;
    const b={x:a.x+n.x*640,y:a.y+n.y*640};
    const solid=lenses.filter(o=>!seen.includes(o.id));
    const hit=cavernSweep(a,b,0,solid.map(o=>({x:o.at.x,y:o.at.y,r:o.r,id:o.id,type:"rock"})))[0];
    const target=hit?solid.find(x=>x.id===hit.obstacle.id):undefined;
    const end=hit?{x:a.x+(b.x-a.x)*hit.t,y:a.y+(b.y-a.y)*hit.t}:b;
    paths.push({a,b:end,target});
    if(!target||cost<=0)return;
    if(target.kind==="violet"){
      for(const sign of [-1,1]){
        const angle=Math.atan2(n.y,n.x)+sign*.42;
        walk(end,{x:Math.cos(angle),y:Math.sin(angle)},cost-1,[...seen,target.id]);
      }
    }
    if(target.kind==="white")walk(end,unit(s.player.x-end.x,s.player.y-end.y),cost-1,[...seen,target.id]);
  };
  walk(origin,direction,hops,[]);return paths;
}
function put(c:Combat,e:Enemy,p:Vec,kind:"violet"|"white"){
  const s=c.s,r=23;
  if(s.rocks.filter(x=>x.cavernObstacle?.owner===e.id).length>=12)return;
  const at={x:clamp(p.x,35,LIMITS.world-35),y:clamp(p.y,35,LIMITS.world-35)};
  if(distance(at,s.player)<62||s.rocks.some(x=>distance(at,x)<x.r+r+20))return;
  s.rocks.push({...at,r,cavernObstacle:{kind,id:s.nextId++,owner:e.id,hp:115,until:s.time+16}});
}
function canPlaceGardenLens(s:Run,at:Vec,r:number){
  return Math.min(at.x,at.y,LIMITS.world-at.x,LIMITS.world-at.y)>=r+3&&
    distance(at,s.player)>=r+41&&s.rocks.every(o=>distance(o,at)>=o.r+r+7);
}
function canSweepGardenOrbit(s:Run,origin:Vec,angle:number,radius:number,sign:number){
  let p={x:origin.x+Math.cos(angle)*radius,y:origin.y+Math.sin(angle)*radius};
  if(!canPlaceGardenLens(s,p,20))return false;
  const obstacles=s.rocks.map((o,i)=>({...o,id:i+1,type:"rock" as const}));
  for(let i=1;i<=42;i++){
    const a=angle+sign*3.025*i/42,q={x:origin.x+Math.cos(a)*radius,y:origin.y+Math.sin(a)*radius};
    if(Math.min(q.x,q.y,LIMITS.world-q.x,LIMITS.world-q.y)<24||cavernSweep(p,q,21,obstacles).length)return false;
    p=q;
  }
  return true;
}
export function cavernQueenTick(c:Combat,e:Enemy,dt:number,walkRatio=1){
  const s=c.s,p=s.player,hosted=gardenBorrowedCavern(s,e.id),n=unit(p.x-e.x,p.y-e.y);
  const q=e.cavernQueen??={attack:"create",cycle:0,wait:.75,pulse:0,tell:0,active:0,phase:0,direction:n,origin:{x:e.x,y:e.y},points:[],targets:[]};
  if(e.hp<e.maxHp*.35&&q.phase===0){q.phase=1;c.effect(e,"mirror",95);}
  if(q.pendingRed){
    q.pendingRed=q.pendingRed.filter(x=>{
      if(x.fire>s.time)return true;
      const crystal=s.environment?.crystals.find(c=>c.id===x.id);
      if(crystal){if(distance(p,crystal)<78)c.hurt(e.damage);hitCrystals(c,crystal,0,crystal.hp+1);}
      return false;
    });
  }
  const hit=(beams:PrismBeam[])=>{
    if(beams.some(x=>segmentDistance(p,x.a,x.b)<30))c.hurt(e.damage*.91);
  };
  if(q.active>0){
    q.active-=dt;
    if(q.attack==="orbit"){
      for(const r of s.rocks)if(r.cavernObstacle?.kind==="orbit"&&r.cavernObstacle.owner===e.id&&r.cavernObstacle.orbit){
        const k=r.cavernObstacle.orbit;
        const a=k.angle+(hosted?dt*1.1*(k.direction??(q.phase?-1:1)):dt*(q.phase?-1.1:1.1));
        const next={x:e.x+Math.cos(a)*k.radius,y:e.y+Math.sin(a)*k.radius};
        if(next.x>=r.r&&next.y>=r.r&&next.x<=LIMITS.world-r.r&&next.y<=LIMITS.world-r.r&&
          !cavernSweep(r,next,r.r,s.rocks.filter(o=>o!==r).map((o,i)=>({...o,id:i,type:"rock"}))).length){
          k.angle=a;r.x=next.x;r.y=next.y;
          if(distance(r,p)<r.r+16)move(p,0,0,16,s.rocks);
        }
      }
      for(const beam of queenOrbit(s,e,q))hit([beam]);
    }
    if(q.attack==="ray")hit(prismPath(s,q.origin,q.direction,q.phase?3:2));
    return true;
  }
  if(q.tell>0){
    q.tell-=dt;if(q.tell>0)return true;
    if(q.attack==="create")for(const [i,pt] of q.points.entries())put(c,e,pt,i%3===0?"white":"violet");
    if(q.attack==="chain"){
      for(const id of q.targets){
        const original=s.environment?.crystals.find(x=>x.id===id);
        const unique=s.rocks.find(x=>x.cavernObstacle?.id===id);
        const location=original??unique;if(!location)continue;
        if(distance(p,location)<86)c.hurt(e.damage*1.15);
        if(original)hitCrystals(c,original,0,original.hp+1);
        else s.rocks=s.rocks.filter(x=>x!==unique);
      }
    }
    if(q.attack==="ray"){
      for(const beam of prismPath(s,q.origin,q.direction,q.phase?3:2)){
        const t=beam.target;if(!t)continue;
        const x=s.environment?.crystals.find(x=>x.id===t.id);
        if(t.kind==="gold"&&x)hitCrystals(c,x,0,x.hp+1);
        if(t.kind==="red"&&x&&!q.pendingRed?.some(a=>a.id===x.id))(q.pendingRed??=[]).push({id:x.id,fire:s.time+.65});
        if(t.kind==="blue"&&x){const z=c.zone(x,105,e.damage*.45,"cavern-frost",true,.28,.7,e.kind);if(z){z.anchor=x.id;if(cavern25OwnsActiveActor(s,e.id))z.cavern25Owner=e.id;}}
      }
      q.active=1.55;
    }
    if(q.attack==="orbit")q.active=2.75;
    q.wait=q.phase?1.55:2.25;
    return true;
  }
  q.wait-=dt;
  if(q.phase===0&&distance(e,p)>270)move(e,n.x*e.speed*.42*dt*walkRatio,n.y*e.speed*.42*dt*walkRatio,e.r,s.rocks);
  if(q.wait>0)return true;
  if(q.phase===1&&q.cycle%2===0){
    move(e,-n.y*135,n.x*135,e.r,s.rocks);
    put(c,e,{x:e.x+n.x*132,y:e.y+n.y*132},"violet");
  }
  q.attack=(["create","ray","chain","orbit"] as const)[q.cycle++%4];q.tell=q.phase?.83:1.06;
  q.origin={x:e.x,y:e.y};q.direction=unit(p.x-e.x,p.y-e.y);
  q.points=Array.from({length:4},(_,i)=>({x:e.x+Math.cos(i*1.57+q.cycle)*180,y:e.y+Math.sin(i*1.57+q.cycle)*180}));
  if(hosted&&q.attack==="create")q.points=q.points.filter(pt=>canPlaceGardenLens(s,pt,38));
  if(q.attack==="orbit"){
    const radius=153;
    for(let i=0;i<4;i++){
      const angle=i*Math.PI/2+q.cycle, x=e.x+Math.cos(angle)*radius,y=e.y+Math.sin(angle)*radius;
      if(Math.min(x,y,LIMITS.world-x,LIMITS.world-y)<23||distance(p,{x,y})<58||
        s.rocks.some(r=>distance(r,{x,y})<r.r+25)||
        (hosted&&!canSweepGardenOrbit(s,e,angle,radius,q.phase?-1:1)))continue;
      s.rocks.push({x,y,r:20,cavernObstacle:{kind:"orbit",id:s.nextId++,owner:e.id,until:s.time+q.tell+2.75,
        hp:94,orbit:{angle,radius,...(hosted?{direction:(q.phase?-1:1) as -1|1}:{})}}});
    }
  }
  if(hosted&&((q.attack==="create"&&q.points.length===0)||
    (q.attack==="orbit"&&!s.rocks.some(o=>o.cavernObstacle?.kind==="orbit"&&o.cavernObstacle.owner===e.id)))){
    q.tell=0;q.active=0;q.wait=.68;q.targets=[];
    s.event=q.attack==="orbit"?"棱镜光轨受阻 · 暂不释放":"此处无法布置棱镜";
    s.eventUntil=s.time+.7;
    return true;
  }
  q.targets=queenLenses(s).filter(x=>x.kind!=="rock"&&distance(x.at,e)<560&&
    (!hosted||s.rocks.some(o=>o.cavernObstacle?.owner===e.id&&o.cavernObstacle.id===x.id)))
    .sort((a,b)=>distance(e,a.at)-distance(e,b.at)).slice(0,q.phase?5:3).map(x=>x.id);
  c.sound("warning");return true;
}
export function queenOrbit(s:Run,e:Enemy,q:QueenState):PrismBeam[]{
  return s.rocks.filter(x=>x.cavernObstacle?.kind==="orbit"&&x.cavernObstacle.owner===e.id&&
    x.cavernObstacle.hp>0&&s.time<x.cavernObstacle.until).map(x=>{
    const n=unit(x.x-e.x,x.y-e.y),a={x:x.x,y:x.y};
    const tip={x:a.x+n.x*410,y:a.y+n.y*410};
    const hit=cavernSweep(a,tip,0,s.rocks.filter(o=>o!==x).map((o,i)=>({...o,id:i,type:"rock"})))[0];
    return {a,b:hit?{x:a.x+(tip.x-a.x)*hit.t,y:a.y+(tip.y-a.y)*hit.t}:tip};
  });
}
export function queenDamage(s:Run,e:Enemy,raw:number){
 return raw*(1-Math.min(.36,s.rocks.filter(r=>r.cavernObstacle?.kind==="white"&&r.cavernObstacle.owner===e.id).length*.12));
}
