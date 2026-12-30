import {noteBossMotion04} from "./chapterBossMotion04";
import { cavern25ForestOwner } from "./cavern25Context";
import { FOREST_FLIGHT_LIMIT, startForestRewind } from "./forestGeometry";
import type { Combat } from "./combat";
import type { Enemy, EnemyId, Vec } from "./types";
import { unit, move, distance, segmentDistance } from "./math";
import { LIMITS } from "../data/content";
import { behavior } from "./enemyBehavior";

export interface ForestBossState {
  initialized: boolean;
  roar: number;
  rooted: number;
  weak: number;
  stage: number;
  pulse: number;
  spikes?: { remaining:number; nextAt:number };
  dash?: { speed:number; length:number; bite:boolean };
  orbit?: number;
  summon?: number;
  haste?: number;
}
export interface ForestTargetState {
  owner: number;
  kind: "moon" | "bramble" | "sun" | "thorn" | "bite" | "star";
  born: number;
  ready: number;
  expires: number;
  pulse: number;
  angle?: number;
}
type Spawn = (c:Combat, kind:EnemyId, p?:Vec, elite?:boolean) => Enemy|undefined;

export function wolfTravel(p:Vec,n:Vec,length:number,r:number,rocks:readonly (Vec&{r:number})[]){
  let allowed=length;
  for(const o of rocks){
    const x=o.x-p.x,y=o.y-p.y,t=x*n.x+y*n.y,lateral=x*x+y*y-t*t, radius=(o.r+r)**2;
    if(t>=0&&lateral<radius)allowed=Math.min(allowed,Math.max(0,t-Math.sqrt(radius-lateral)-.01));
  }
  for(const [x,k] of [[p.x,n.x],[p.y,n.y]])
    if(Math.abs(k)>1e-9)allowed=Math.min(allowed,Math.max(0,((k>0?LIMITS.world-r:r)-x)/k));
  return allowed;
}
export function cageLayout(center:Vec,a:number,rocks:readonly (Vec&{r:number})[]){
  const point=(d:number,t:number)=>({x:center.x+Math.cos(t)*d,y:center.y+Math.sin(t)*d});
  const safe=(p:Vec,r:number)=>Math.min(p.x,p.y,LIMITS.world-p.x,LIMITS.world-p.y)>=r;
  for(let i=0;i<16;i++){
    const gap=a+i*Math.PI/8,end=point(238,gap);
    if(!safe(end,20)||rocks.some(o=>segmentDistance(o,center,end)<o.r+20))continue;
    return Array.from({length:11},(_,i)=>point(148,gap+(i+2)*Math.PI/7))
      .filter(p=>safe(p,28)&&rocks.every(o=>distance(o,p)>=o.r+28));
  }
  return [];
}
export function forestBossAI(c:Combat,e:Enemy,dt:number,spawn:Spawn,walkRatio=1):boolean {
  if (!["warden","wolfKing","witch","flora"].includes(e.kind)) return false;
  const s=c.s,p=s.player, d=distance(e,p), n=unit(p.x-e.x,p.y-e.y);
  const hosted=cavern25ForestOwner(s)===e.id;
  const a=Math.atan2(n.y,n.x), b=e.forestBoss??={initialized:false,roar:0,rooted:0,weak:0,stage:0,pulse:0};
  const hard=e.hp<e.maxHp*.4;
  const speed=e.speed*(e.slow>0?.48:1);
  const walkSpeed=speed*walkRatio;
  const circle=(point:Vec,r:number,delay:number,key:string,scale=1)=>{
    const z=c.zone(hosted?{x:point.x,y:point.y}:point,r,e.damage*scale,key,true,delay,.22,e.kind);
    if(hosted&&z&&key!=="forestLoneRoar")z.shape={kind:"fan",angle:0,length:r,halfAngle:Math.PI,omega:0,vx:0,vy:0,owner:e.id};
    return z;
  };
  const bar=(length:number,width:number,delay:number,key:string,dir=n)=>{
    const z=circle({x:e.x+dir.x*length/2,y:e.y+dir.y*length/2},width,delay,key);
    if(z) z.shape={kind:"bar",angle:Math.atan2(dir.y,dir.x),length,halfAngle:Math.PI/4,omega:0,vx:0,vy:0,owner:e.id};
  };
  let flights=e.kind==="witch"?s.bullets.filter(x=>x.life>0&&x.forestFlight).length:0;
  const lock=(dir:Vec,delay:number,secs:number,bite:boolean)=>{
    const v=speed*(bite?3:4.1),len=wolfTravel(e,dir,v*secs,e.r,s.rocks);
    b.dash={speed:v,length:len,bite};
    if(len>=.01)bar(len,e.r+16,delay,bite?"forestBite":"forestHunt",dir);
  };
  const fire=(t:number,delay=0,track=0,turn=0)=>{
    if(e.kind==="witch"&&flights>=FOREST_FLIGHT_LIMIT)return;
    const spawned=c.shoot(e,{x:Math.cos(t),y:Math.sin(t)},e.damage,"enemy",e.kind,true,{life:6,...(e.kind==="witch"?{forestFlight:{points:[{x:e.x,y:e.y}]}}:{}),motion:{wait:delay,track,turn,bounces:0,owner:e.id}});
    if(spawned&&e.kind==="witch")flights++;
  };
  const child=(kind:EnemyId,point:Vec)=>{
    const r=kind==="crawler"?29:26;
    if(hosted&&(Math.min(point.x,point.y,LIMITS.world-point.x,LIMITS.world-point.y)<=r||
      s.rocks.some(o=>distance(o,point)<o.r+r)))return;
    const x=spawn(c,kind,{x:point.x,y:point.y});
    if(x){const y=behavior(x);y.rewardless=true;y.child=true;y.summonOwner=e.id}
    return x;
  };
  const guards=()=>s.enemies.filter(x=>x.hp>0&&x.behavior?.summonOwner===e.id&&x.kind==="runner");
  const pack=()=>{
    let spawned=0;
    for(let i=guards().length;i<3;i++) {
      const t=a+i*2.1; if(child("runner",{x:e.x+Math.cos(t)*70,y:e.y+Math.sin(t)*70}))spawned++;
    }
    return spawned;
  };
  const cultivate=(point:Vec,i:number,fast=false)=>{
    if(s.enemies.filter(x=>x.hp>0&&x.forestTarget?.owner===e.id).length>=12) return;
    const x=child("crawler",point);
    if(x){
      x.r=17; x.speed=0; x.damage=0; x.maxHp=x.hp=e.maxHp*.014;
      x.forestTarget={owner:e.id,kind:(["sun","thorn","bite","star"] as const)[i%4],born:s.time,ready:s.time+(hard?0:fast?3:7),expires:s.time+35,pulse:0};
      if(s.chapterTerrain04)noteBossMotion04(s,e,"release",point.x-e.x);
    }
  };
  if(!b.initialized){ b.initialized=true;if(e.kind==="wolfKing")pack(); }
  e.timer-=dt*((b.haste??0)>s.time?1.55:1);
  if(e.kind==="warden"){
    const was=b.rooted>0;
    b.rooted=Math.max(0,b.rooted-dt); b.weak=Math.max(0,b.weak-dt);
    if(was&&!b.rooted)b.weak=2.2;
    if(!b.rooted)move(e,n.x*walkSpeed*dt,n.y*walkSpeed*dt,e.r,s.rocks);
    if(b.spikes&&s.time>=b.spikes.nextAt){
      circle({x:p.x,y:p.y},39,.58,"forestSpikes",.75);
      if(--b.spikes.remaining<=0)delete b.spikes;else b.spikes.nextAt=s.time+.46;
    }
    if(e.timer>0)return true;
    c.sound("warning");
    e.timer=4+e.phase%2;
    if(e.phase%3===0)bar(290,50,.92,"forestSlam");
    if(e.phase%3===1){b.rooted=2.6;b.spikes={remaining:4,nextAt:s.time};}
    if(e.phase%3===2){
      b.rooted=1.4;
      for(const point of cageLayout(p,a,s.rocks)){
        const x=child("crawler",point);
        if(x){x.r=28; x.speed=0; x.maxHp=x.hp=e.maxHp*.018;x.forestTarget={owner:e.id,kind:"bramble",born:s.time,ready:s.time+.9,expires:s.time+6,pulse:0};}
      }
    }
  }else if(e.kind==="wolfKing"){
    b.roar=Math.max(0,b.roar-dt);
    if(b.summon!==undefined&&s.time>=b.summon){
      const spawned=pack();
      if(spawned>0)c.effect(e,"forestPackCall",spawned);
      delete b.summon;
    }
    if(guards().length){
      for(const z of s.zones)if(z.kind==="forestLoneRoar"&&z.forestOwner===e.id&&z.delay>0)z.life=0;
    }else if(b.roar<=0){
      const z=circle(e,140,.7,"forestLoneRoar",.75);if(z)z.forestOwner=e.id;
      b.roar=2.25;
    }
    if(b.orbit!==undefined){
      if(b.orbit>s.time){move(e,-n.y*walkSpeed*2.35*dt,n.x*walkSpeed*2.35*dt,e.r,s.rocks);return true;}
      delete b.orbit;
      lock(n,.7,.38,false);e.dashPattern={wait:.7,time:.38,left:2,dx:n.x,dy:n.y};
    }
    if(e.dashPattern){
      const q=e.dashPattern;
      if(q.wait>0)q.wait-=dt;
      else if(q.time>0){
        const before={x:e.x,y:e.y},direction={x:q.dx,y:q.dy},v=b.dash?.speed??speed*4.1;
        const d=wolfTravel(e,direction,Math.min(b.dash?.length??Infinity,v*Math.min(q.time,dt)),e.r,s.rocks);
        e.x+=q.dx*d;e.y+=q.dy*d;q.time-=dt;
        if(b.dash)b.dash.length=Math.max(0,b.dash.length-d);
        if(d>0&&segmentDistance(p,before,e)<e.r+16)c.hurt(e.damage);
      }else if(--q.left>0){
        const v=unit(p.x+p.dx*95-e.x,p.y+p.dy*95-e.y);
        q.dx=v.x;q.dy=v.y;q.wait=.58;q.time=.35;lock(v,.58,.35,false);
      }else{delete e.dashPattern;delete b.dash;e.timer=Math.max(e.timer,.39);}
    }else move(e,n.x*walkSpeed*dt,n.y*walkSpeed*dt,e.r,s.rocks);
    if(e.timer>0||e.dashPattern)return true;
    c.sound("warning");e.timer=3.7;
    if(e.phase%3===0&&d<200){
      lock(n,.55,.22,true);e.dashPattern={wait:.55,time:.22,left:1,dx:n.x,dy:n.y};
    }else if(e.phase%3!==2)b.orbit=s.time+.53;
    else {b.summon=s.time+.62;c.effect(e,"forestSummonCall",84);}
  }else if(e.kind==="witch"){
    // Warden and witch IDs remain loadable; new state is optional in old runs.
    if(e.timer>1.05){
      const sign=d<235?-1:d>430?1:0;
      move(e,(n.x*sign-n.y*.47)*walkSpeed*dt,(n.y*sign+n.x*.47)*walkSpeed*dt,e.r,hosted?s.rocks:[]);
    }
    if(e.timer>0)return true;
    c.sound("warning");
    e.timer=hard?2.9:4.3;
    const pattern=e.phase%4;
    if(pattern===0||hard&&pattern===2)
      for(let i=0;i<3;i++)for(let j=-3;j<=3;j++)fire(a+j*.16+i*.09,.46+i*.21);
    if(pattern===1||hard&&pattern===3)
      for(let i=0;i<5;i++)for(const side of [-1,1])for(let j=0;j<5;j++)fire(a+j*2*Math.PI/5+side*i*.26+side*.31,.44+i*.16);
    if(pattern===2||hard&&pattern===1)
      for(let i=-1;i<=1;i++){
        if(s.enemies.filter(x=>x.hp>0&&x.forestTarget?.kind==="moon"&&x.forestTarget.owner===e.id).length>=6)break;
        const angle=a+i*.38;
        const x=child("crawler",{x:e.x+Math.cos(angle)*65,y:e.y+Math.sin(angle)*65});
        if(x){x.maxHp=x.hp=e.maxHp*.012;x.r=16;x.damage=e.damage*.85;x.speed=0;
          x.forestTarget={owner:e.id,kind:"moon",born:s.time,ready:s.time+.55,expires:s.time+5.85,pulse:0,angle};}
      }
    if(pattern===3||hard&&pattern===1)
      for(const x of s.bullets)if(x.enemy&&x.motion?.owner===e.id&&x.forestFlight)startForestRewind(x.forestFlight);
  }else{
    b.pulse-=dt;
    const own=s.enemies.filter(x=>x.hp>0&&x.forestTarget?.owner===e.id);
    if(hard&&!b.stage){b.stage=1; for(const x of own) x.forestTarget!.ready=s.time; c.sound("warning");}
    if(b.pulse<=0){
      b.pulse=hard?2.3:4.7; const i=e.phase+own.length;
      cultivate({x:e.x+Math.cos(i*2.4)*106,y:e.y+Math.sin(i*2.4)*106},i);
    }
    if(e.timer>0)return true;
    e.timer=hard?3.7:5.1;
    c.sound("warning");
    if(e.phase%4===0)for(let i=0;i<4;i++)cultivate({x:p.x+Math.cos(a+i*1.57)*126,y:p.y+Math.sin(a+i*1.57)*126},i,true);
    if(e.phase%4===1){const kinds=["runner","butterfly","guard","fairy"] as const; for(let i=0;i<3&&s.enemies.filter(x=>x.hp>0&&x.behavior?.summonOwner===e.id&&!x.forestTarget).length<7;i++)child(kinds[(i+e.phase)%4],{x:e.x+Math.cos(i*2.1)*82,y:e.y+Math.sin(i*2.1)*82});}
    if(e.phase%4===2){for(const x of own)if(x.forestTarget!.ready<=s.time&&distance(x,e)<420)x.forestTarget!.pulse=-(s.time+1.15);}
    if(e.phase%4===3&&hard)for(const x of own)if(x.forestTarget!.ready<=s.time)circle(x,58,.86,"forestPetals",.7);
  }
  e.phase++;
  return true;
}
// Summons still heal and can still be destroyed. A bigger expedition body does not
// multiply the flower's healing out of proportion to the damage of ordinary builds.
function flowerHealingFactor(s: Combat["s"], e: Enemy) {
  const admittedFlora = s.layout06 && s.chapterEdition === "chapters-complete-v1" &&
    e.kind === "flora" && e.bossOrdinal === 4;
  return admittedFlora ? 0.23 : 1;
}
export function forestTargetAI(c:Combat,e:Enemy,dt:number):boolean {
  const t=e.forestTarget;if(!t)return false;
  const s=c.s,p=s.player,owner=s.enemies.find(x=>x.id===t.owner&&x.hp>0);
  if(!owner||s.time>=t.expires){e.hp=0;return true}
  const d=distance(e,p),hosted=cavern25ForestOwner(s)===t.owner;
  // Real Cave crystals can appear during combat. Keep host terrain; retire only the overlapped local object.
  if(hosted&&t.kind!=="moon"&&s.rocks.some(o=>distance(o,e)<o.r+e.r-.01)){e.hp=0;return true;}
  const petal=(r:number,amount:number,delay:number)=>{
   const z=c.zone(hosted?{x:e.x,y:e.y}:e,r,amount,"forestPetals",true,delay,.22,owner.kind);
   if(hosted&&z)z.shape={kind:"fan",angle:0,length:r,halfAngle:Math.PI,omega:0,vx:0,vy:0,owner:t.owner};
  };
  if(t.kind==="moon"){
    if(s.time<t.ready)return true;
    const tracking=s.time<t.ready+1.45;
    let angle=t.angle??0;
    if(tracking){const aim=Math.atan2(p.y-e.y,p.x-e.x), diff=Math.atan2(Math.sin(aim-angle),Math.cos(aim-angle));angle+=Math.max(-1.4*dt,Math.min(1.4*dt,diff));}
    t.angle=angle;
    const speed=tracking?93:318;
    move(e,Math.cos(angle)*speed*dt,Math.sin(angle)*speed*dt,e.r,cavern25ForestOwner(s)===t.owner?s.rocks:[]);
    if(distance(e,p)<e.r+16){c.hurt(e.damage);e.hp=0;}
    return true;
  }
  if(t.kind==="bramble"){
    if(s.time>=t.ready&&d<e.r+15){
      c.hurt(e.damage*.55);
    }
    return true;
  }
  if(s.time<t.ready)return true;
  if(t.pulse<0){
    if(s.time< -t.pulse)return true;
    if(t.kind==="sun")owner.hp=Math.min(owner.maxHp,owner.hp+owner.maxHp*.045*flowerHealingFactor(s,owner));
    if(t.kind==="bite"){const o=behavior(owner);o.shield=owner.maxHp*.045;o.shieldTime=4;}
    if(t.kind==="star"&&owner.forestBoss)owner.forestBoss.haste=s.time+5;
    if(t.kind==="thorn")petal(124,owner.damage,.65);
    e.hp=0;return true;
  }
  if(t.pulse===0){e.maxHp*=1.75;e.hp*=1.75}
  if(s.time>=t.pulse){
    const enhanced=owner.forestBoss?.stage===1;
    t.pulse=s.time+(enhanced?2.2:3.2);
    if(t.kind==="sun")for(const x of s.enemies)if(x.hp>0&&!x.forestTarget&&distance(x,e)<120)x.hp=Math.min(x.maxHp,x.hp+x.maxHp*(enhanced?.048:.027)*flowerHealingFactor(s,x));
    if(t.kind==="thorn"&&d<440)c.shoot(hosted?{x:e.x,y:e.y}:e,unit(p.x-e.x,p.y-e.y),owner.damage*.65,"enemy",owner.kind,true,hosted?{motion:{owner:t.owner,wait:0,track:0,turn:0,bounces:0}}:{});
    if(t.kind==="bite"&&d<135)petal(65,owner.damage*.66,.54);
  }
  return true;
}
