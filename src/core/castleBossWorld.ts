import {attack06} from "./balance06";
import {noteBossMotion04} from "./chapterBossMotion04";
import { inPrivateChapter } from "./chapterRules";
import { castleQaOnlyEnemy } from "../data/castleBossSample";
import { defeatLateCastle,lateCastleNotices,tickLateCastle,validateLateCastle } from "./castleLateWorld";
import { damageMiaProp } from "./castleMia";
import type { Combat } from "./combat";
import type { Enemy, EnemyId, Run, Vec } from "./types";
import { LIMITS } from "../data/content";
import { behavior } from "./enemyBehavior";
import { addBuff } from "./environment";
import { move } from "./math";
import { castleDamage, castleNotices, damageCastleProp, newCastleBoss, stepCastleBoss, type CastleFx } from "./castleBosses";
export interface CastleTrap {owner:number;id:number;center:Vec;half:number;until:number;}
export const castleBossQa=(s:Run)=>s.castleBossQa===1&&String(s.environment?.mapId)==="castle"&&String(s.ruleset)==="castle-bells-v1"&&
  s.mode==="endless"&&!s.cavernQa&&!s.gardenQa;

export const usesCastleBossWorld=(s:Run)=>castleBossQa(s)||inPrivateChapter(s,"castle");

function discharge(c:Combat,owner:Enemy,events:CastleFx[]){
 const s=c.s,p=s.player;
 let landed=false;
 for(const x of events){
  if(x.type==="beat"&&owner.kind==="shion"&&s.chapterTerrain04)noteBossMotion04(s,owner,"release",p.x-owner.x);
  if(x.type==="hit"){
   const hp=p.hp+p.shield;c.hurt(x.damage*attack06(c.s));if(p.hp+p.shield<hp)landed=true;
   if(x.delta&&p.hp>0&&p.hp+p.shield<hp)move(p,x.delta.x,x.delta.y,16,s.rocks);
  }else if(x.type==="slow"){
   addBuff(s,"slow",x.ttl,"enemy");
  }else if(x.type==="trap"){
   s.castleTrap={owner:owner.id,id:x.id,center:{...x.center},half:x.half,until:s.time+x.ttl};
  }else if(x.type==="release"){
   if(s.castleTrap?.owner===owner.id&&s.castleTrap.id===x.id)delete s.castleTrap;
  }else if(x.type==="cue"){if(x.key!=="castle-hina-impact"||landed)c.sound(x.key);}
  else if(x.type==="shot"){
   if(x.kind==="paint-delayed-thunder"||x.kind==="paint-delayed-star"){
    const thunder=x.kind==="paint-delayed-thunder";
    const z=c.zone(x.p,thunder?42:58,(thunder?23:27)*attack06(c.s),x.kind,true,thunder?.62:.93,.21,"eina");
    if(z)z.shape={kind:"fan",angle:0,length:z.r,halfAngle:Math.PI,owner:owner.id,omega:0,vx:0,vy:0};
   }else{
    const speed=Math.hypot(x.v.x,x.v.y)||1;
    const wave=x.kind==="paint-pushing-wave",beast=x.kind==="paint-beast-charge";
    c.shoot(x.p,{x:x.v.x/speed,y:x.v.y/speed},(wave?17:beast?28:12)*attack06(c.s),x.kind,"eina",true,
     {vx:x.v.x,vy:x.v.y,r:wave?29:beast?23:8,life:beast?1.2:2.9,motion:{wait:0,turn:0,track:0,bounces:0,owner:owner.id}});
   }
  }
 }
}
function arenaFor(s:Run){return {player:{x:s.player.x,y:s.player.y,r:16,vx:s.player.dx*s.player.speed,vy:s.player.dy*s.player.speed},
 width:LIMITS.world,height:LIMITS.world,solids:s.rocks};}
export function stepCastleWorldBoss(c:Combat,e:Enemy,dt:number,spawn:(c:Combat,id:EnemyId,p:Vec)=>Enemy|undefined,walkRatio=1){
 const s=c.s;if(!usesCastleBossWorld(s))return false;
 if(e.castleProp)return true;
 if(e.castleLate){tickLateCastle(c,e,dt,spawn,walkRatio);return true;}
 const kind=String(e.kind);
 if(kind!=="eina"&&kind!=="shion")return false;
 const boss=e.castleBoss??=newCastleBoss(kind,e.id,e,e.maxHp);
 boss.hp=e.hp;boss.p={x:e.x,y:e.y};
 const props=s.enemies.filter(x=>x.castleProp?.owner===e.id);
 for(const prop of props){
  const id=prop.castleProp!.local, item=boss.kind==="eina"?boss.frames.find(x=>x.id===id):boss.instruments.find(x=>x.id===id);
  if(item)item.hp=Math.min(item.hp,prop.hp);
  if(item&&item.hp<=0)discharge(c,e,damageCastleProp(boss,id,1));
 }
 const firstId=boss.next;
 const events=stepCastleBoss(boss,arenaFor(s),dt);
 if(s.chapterTerrain04&&boss.kind==="eina"&&events.some(x=>x.type==="cue"&&x.key==="castle-ena-brush")){
  const emitted=boss.pigment.find(x=>x.id>=firstId);
  if(emitted)noteBossMotion04(s,e,"release",emitted.p.x-e.x);
 }
 discharge(c,e,events);
 const list=boss.kind==="eina"?boss.frames:boss.instruments;
 for(const prop of props)if(!list.some(x=>x.id===prop.castleProp!.local))prop.hp=0;
 for(const item of [...list]){
  let prop=props.find(x=>x.castleProp!.local===item.id&&x.hp>0);
  if(!prop){
   prop=spawn(c,"crawler",item.p);
   if(!prop){discharge(c,e,damageCastleProp(boss,item.id,1e6));continue;}
   prop.castleProp={owner:e.id,local:item.id};behavior(prop).rewardless=true;
   prop.maxHp=item.hp;
  }
  prop.x=item.p.x;prop.y=item.p.y;prop.hp=item.hp;prop.r="half" in item?item.half===109?22:20:18;
 }
 return true;
}
export function onCastlePropDamage(c:Combat,prop:Enemy,damage:number){
 if(!prop.castleProp||!usesCastleBossWorld(c.s)||damage<=0)return;
 const owner=c.s.enemies.find(x=>x.id===prop.castleProp!.owner&&x.hp>0);
 if(owner?.castleLate?.kind==="mia")damageMiaProp(owner.castleLate,prop.castleProp.local,damage);
 if(owner?.castleBoss)discharge(c,owner,damageCastleProp(owner.castleBoss,prop.castleProp.local,damage));
}
export function castleWorldDamage(s:Run,e:Enemy,value:number){
 if(!usesCastleBossWorld(s))return value;
 if(e.castleLate?.kind==="mia"){const n=Math.min(e.castleLate.shield,value);e.castleLate.shield-=n;return value-n;}
 return e.castleBoss?castleDamage(e.castleBoss,value):value;
}
export function activeCastleTrap(s:Run){
 const t=s.castleTrap;
 return t&&usesCastleBossWorld(s)&&t.until>s.time&&s.enemies.some(e=>
  e.id===t.owner&&e.hp>0&&e.castleBoss?.kind==="eina"&&e.castleBoss.frames.some(x=>x.id===t.id&&x.hp>0))
  ? t : undefined;
}
export function castlePlayerBounds(s:Run){
 if(!s.castleTrap||!usesCastleBossWorld(s))return;
 const t=activeCastleTrap(s);
 if(!t){delete s.castleTrap;return;}
 const half=t.half-16,p=s.player;
 p.x=Math.max(t.center.x-half,Math.min(t.center.x+half,p.x));
 p.y=Math.max(t.center.y-half,Math.min(t.center.y+half,p.y));
}
export function defeatCastleWorldBoss(c:Combat,e:Enemy){
 if(!usesCastleBossWorld(c.s)||(!e.castleBoss&&!e.castleLate))return;
 const s=c.s;
 defeatLateCastle(e);
 if(e.castleBoss){e.castleBoss.hp=0;discharge(c,e,stepCastleBoss(e.castleBoss,arenaFor(s),0));}
 for(const prop of s.enemies)if(prop.castleProp?.owner===e.id)prop.hp=0;
 for(const b of s.bullets)if(b.motion?.owner===e.id)b.life=0;
 for(const z of s.zones)if(z.shape?.owner===e.id)z.life=0;
}
export function worldCastleNotices(s:Run){
 return usesCastleBossWorld(s)?s.enemies.flatMap(e=>e.hp>0?(e.castleBoss?castleNotices(e.castleBoss,arenaFor(s)):lateCastleNotices(e)):[]):[];
}
export function validCastleBossWorld(s:Run){
 const marker=usesCastleBossWorld(s);
 if(s.castleBossQa!==undefined&&!castleBossQa(s))return false;
 if(!marker&&(s.castleBossQa!==undefined||s.enemies.some(e=>castleQaOnlyEnemy(e.kind))))return false;
 const t=s.castleTrap;
 const point=(x:Vec)=>!!x&&Number.isFinite(x.x)&&Number.isFinite(x.y)&&x.x>=0&&x.y>=0&&x.x<=LIMITS.world&&x.y<=LIMITS.world;
 if(t&&(!marker||!point(t.center)||t.half!==109||!Number.isFinite(t.until)||t.until>s.time+4.26||
  !s.enemies.some(e=>e.id===t.owner&&e.castleBoss?.kind==="eina"&&e.castleBoss.frames.some(f=>f.id===t.id&&f.trapped))))return false;
 for(const e of s.enemies){
  const b=e.castleBoss,d=e.castleProp;
  if(e.castleLate&&(!marker||!validateLateCastle(e)))return false;
  if(d&&(!marker||!Number.isSafeInteger(d.owner)||!Number.isSafeInteger(d.local)||
   !s.enemies.some(x=>x.id===d.owner&&(x.castleLate?.kind==="mia"?x.castleLate.props:x.castleBoss?.kind==="eina"?x.castleBoss.frames:x.castleBoss?.instruments??[]).some(y=>y.id===d.local))))return false;
  if(!b)continue;
  if(!marker||b.id!==e.id||String(e.kind)!==b.kind||!point(b.p)||![b.hp,b.maxHp,b.time].every(Number.isFinite)||
    !Number.isSafeInteger(b.next)||b.next<1||!Number.isSafeInteger(b.cycle)||b.cycle<0)return false;
  if(b.kind==="eina"){
   if(![0,1].includes(b.phase)||!Array.isArray(b.frames)||b.frames.length>5||!Array.isArray(b.pigment)||b.pigment.length>85||
    !Array.isArray(b.mix)||b.mix.length>20||!Array.isArray(b.pairs)||b.pairs.length>400||
    !b.frames.every(x=>point(x.p)&&Number.isSafeInteger(x.id)&&[29,109].includes(x.half)&&
     ["volcano","wave","thunder","stars","beast","portrait"].includes(x.role)&&[x.hp,x.timer,x.burst].every(Number.isFinite))||
    (b.aim&&(!Array.isArray(b.aim.strokes)||b.aim.strokes.length>24||!["splash","stroke","gallery","portrait","flood"].includes(b.aim.kind)||!b.aim.strokes.every(x=>point(x.p)))))return false;
  }else if(b.kind==="shion"){
   if(!["adagio","allegro","rhapsody","rest"].includes(b.movement)||typeof b.finale!=="boolean"||
    ![b.phaseLeft,b.tobBeat,b.beat].every(Number.isFinite)||!Array.isArray(b.instruments)||b.instruments.length>5||
    !Array.isArray(b.notes)||b.notes.length>88||!Array.isArray(b.zones)||b.zones.length>28||
    !b.instruments.every(x=>point(x.p)&&[x.hp,x.id].every(Number.isFinite)&&["violin","piano","drum","harp","flute"].includes(x.name))||
    (b.solo&&(!Array.isArray(b.solo.position)||b.solo.position.length!==3||!b.solo.position.every(point)||b.solo.step<0||b.solo.step>2)))return false;
  }else return false;
 }
 return true;
}
