import { LIMITS } from "../data/content";
import { cavern25OwnsActiveActor, gardenBorrowedCavern } from "./cavern25Context";
import type { Combat } from "./combat";
import type { Enemy,EnemyId,Run,Vec } from "./types";
import { move, unit, distance, segmentDistance } from "./math";
import { behavior } from "./enemyBehavior";
import { addBuff } from "./environment";
export interface TwinState {
  partner:number; leader:boolean; survived:boolean; index:number;
  tell?: {kind:"swap"|"beam"|"cross"|"lance"|"sweep"|"leap"|"shot"|"bind"|"protect"|"phantom";seconds:number;point:Vec;direction:Vec};
  beam?:number; cool:number; weakened:number; phase:"paired"|"solo";
}
export function pairTwins(a:Enemy,b:Enemy){
  a.cavernTwin={partner:b.id,leader:true,survived:false,index:0,cool:.8,weakened:0,phase:"paired"};
  b.cavernTwin={partner:a.id,leader:false,survived:false,index:0,cool:1.1,weakened:0,phase:"paired"};
}
function tilt(a:Vec,t:number){return {x:a.x*Math.cos(t)-a.y*Math.sin(t),y:a.x*Math.sin(t)+a.y*Math.cos(t)};}
export function gardenTwinPathClear(s:Run,from:Vec,to:Vec,r:number) {
  return Math.min(to.x,to.y,LIMITS.world-to.x,LIMITS.world-to.y)>r+1&&
    s.rocks.every(o=>segmentDistance(o,from,to)>o.r+r);
}
export function twinLinkVisible(s:Run,a:Enemy,b:Enemy) {
  return !gardenBorrowedCavern(s,a.id)||gardenTwinPathClear(s,a,b,9);
}
function gardenTwinPads(s:Run,e:Enemy,peer:Enemy,t:NonNullable<TwinState["tell"]>) {
  const side=tilt(t.direction,Math.PI/2),left={x:t.point.x+side.x*185,y:t.point.y+side.y*185},
    right={x:t.point.x-side.x*185,y:t.point.y-side.y*185};
  if(distance(left,right)>e.r+peer.r+12&&gardenTwinPathClear(s,e,left,e.r+2)&&gardenTwinPathClear(s,peer,right,peer.r+2))
    return [left,right] as const;
}
function gardenSuitable(s:Run,e:Enemy,peer:Enemy|undefined,t:NonNullable<TwinState["tell"]>) {
  if(t.kind==="beam")return !!peer&&twinLinkVisible(s,e,peer);
  if(t.kind==="cross")return !!peer&&!!gardenTwinPads(s,e,peer,t);
  if(t.kind==="swap")return !!peer&&gardenTwinPathClear(s,peer,peer,e.r+2)&&gardenTwinPathClear(s,e,e,peer.r+2)&&
    distance(peer,s.player)>e.r+19&&distance(e,s.player)>peer.r+19;
  if(t.kind==="leap")return gardenTwinPathClear(s,e,t.point,e.r+1);
  return true;
}
export function cavernTwinTick(c:Combat,e:Enemy,dt:number,walkRatio=1){
  const t=e.cavernTwin;if(!t)return false;
  const s=c.s,p=s.player,hosted=gardenBorrowedCavern(s,e.id);
  const motion=cavern25OwnsActiveActor(s,e.id)?{motion:{owner:e.id,wait:0,track:0,turn:0,bounces:0}}:{};
  const peer=s.enemies.find(x=>x.id===t.partner&&x.hp>0&&x.cavernTwin?.partner===e.id);
  if(!peer&&t.phase==="paired"){
    t.phase="solo";t.survived=true;delete t.tell;delete t.beam;
    if(e.kind==="narlie"){const b=behavior(e);b.shield=e.maxHp*.12;b.shieldTime=7;}
  }
  t.cool-=dt;t.weakened=Math.max(0,t.weakened-dt);
  if(t.beam!==undefined){
    if(!peer||t.beam<=0||!twinLinkVisible(s,e,peer))delete t.beam;
    else{t.beam-=dt;if(segmentDistance(p,e,peer)<25)c.hurt(e.damage);}
  }
  if(t.tell){
    t.tell.seconds-=dt;
    if(t.tell.seconds>0)return true;
    const tell=t.tell,{kind,point,direction}=tell;delete t.tell;
    if(hosted&&!gardenSuitable(s,e,peer,tell)){t.cool=Math.max(.48,t.cool);return true;}
    if(kind==="swap"&&peer){const old={x:e.x,y:e.y};e.x=peer.x;e.y=peer.y;peer.x=old.x;peer.y=old.y;peer.cavernTwin!.cool=.25;}
    if(kind==="beam"&&peer)t.beam=1.55;
    if(kind==="cross"&&peer){
      const a=tilt(direction,Math.PI/2);
      for(const [i,x] of [e,peer].entries()){
        const sign=i===0?1:-1,v={x:point.x+a.x*185*sign,y:point.y+a.y*185*sign};
        move(x,v.x-x.x,v.y-x.y,x.r,s.rocks);
        x.cavernTwin!.tell={kind:x.kind==="narlie"?"lance":"shot",seconds:.58,point,direction:unit(point.x-x.x,point.y-x.y)};
      }
    }
    if(kind==="lance"){
      const start={x:e.x,y:e.y};move(e,direction.x*160,direction.y*160,e.r,s.rocks);
      if(segmentDistance(p,start,e)<e.r+16)c.hurt(e.damage*1.12);
      if(t.survived)c.shoot(hosted?{x:e.x,y:e.y}:e,direction,e.damage*.65,"enemy",e.kind,true,{life:1.4,...motion});
    }
    if(kind==="sweep"&&distance(e,p)<136){
      const old=p.hp+p.shield;c.hurt(e.damage);
      if(p.hp+p.shield<old&&p.hp>0){const n=unit(p.x-e.x,p.y-e.y);move(p,n.x*63,n.y*63,16,s.rocks);}
    }
    if(kind==="leap"){
      move(e,point.x-e.x,point.y-e.y,e.r,s.rocks);
      if(distance(e,p)<114)c.hurt(e.damage*1.3);
    }
    if(kind==="phantom"){
      const entry={x:point.x-direction.x*84,y:point.y-direction.y*84};
      if(hosted&&!gardenTwinPathClear(s,{x:entry.x-direction.x*112,y:entry.y-direction.y*112},
        {x:entry.x+direction.x*112,y:entry.y+direction.y*112},21))return true;
      const line=c.zone(entry,20,e.damage*.96,"cavernPhantomSpear",true,.55,.21,"noya");
      if(line)line.shape={kind:"bar",angle:Math.atan2(direction.y,direction.x),
        length:224,halfAngle:Math.PI/4,omega:0,vx:0,vy:0,owner:e.id};
    }
    if(kind==="shot")for(let i=-2;i<=2;i++)c.shoot(hosted?{x:e.x,y:e.y}:e,tilt(direction,i*.13),e.damage*.77,"enemy",e.kind,true,{life:2.8,...motion});
    if(kind==="bind"&&distance(p,point)<81){const old=p.hp+p.shield;c.hurt(e.damage);if(p.hp+p.shield<old)addBuff(s,"slow",1.7,"enemy");}
    if(kind==="protect"&&peer){const b=behavior(peer);b.shield=peer.maxHp*.085;b.shieldTime=5;b.shieldOwner=e.id;t.weakened=5;}
    t.cool=Math.max(.48,t.cool);return true;
  }
  const n=unit(p.x-e.x,p.y-e.y),d=distance(e,p);
  const speed=e.kind==="narlie"?e.speed:e.speed*(d<205?-1:d>345?1:.18);
  move(e,n.x*speed*dt*walkRatio,n.y*speed*dt*walkRatio,e.r,s.rocks);
  if(t.cool>0)return true;
  const combo=t.leader&&peer&&t.index%3===2;
  const own=e.kind==="narlie"?["lance","sweep","leap"] as const:["shot","bind","protect"] as const;
  const common=["swap","beam","cross"] as const;
  let kind: NonNullable<TwinState["tell"]>["kind"]=combo?common[Math.floor(t.index/3)%3]:own[t.index%3];
  if(!peer&&e.kind==="noya"&&kind==="protect"){
    move(e,n.y*110,-n.x*110,e.r,s.rocks);kind="phantom";
  }
  t.index++;t.cool=e.kind==="narlie"?2.15:2.65;
  t.tell={kind,seconds:kind==="beam"?.9:.62,point:{
    x:p.x+(kind==="leap"?p.dx*p.speed*.3:0),
    y:p.y+(kind==="leap"?p.dy*p.speed*.3:0),
  },direction:n};
  if(hosted&&!gardenSuitable(s,e,peer,t.tell)){delete t.tell;t.cool=.58;return true;}
  c.sound("warning");return true;
}
export function cavernTwinDamage(c:Combat,e:Enemy,damage:number){
  const t=e.cavernTwin;if(!t)return damage;
  const p=c.s.enemies.find(x=>x.id===t.partner&&x.hp>0&&x.cavernTwin?.partner===e.id);
  return damage*(p&&distance(p,e)<240?.72:1)*(t.weakened>0?1.25:1);
}
