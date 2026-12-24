import {attack06} from "./balance06";
import {noteBossMotion04} from "./chapterBossMotion04";
import {emitVisualEvent04} from "./chapterVisualEvents04";
import { castleBorrowedGarden, castleSeriesState, castleMultiRoute, cavern25OwnsActiveActor, garden25Route, gardenMultiRoute } from "./cavern25Context";
import { inPrivateChapter } from "./chapterRules";
import { gardenQaOnlyEnemy } from "../data/gardenSample";
import { newNicole,stepNicole,type GardenTravel } from "./gardenClockwork";
import { newAili,stepAili } from "./gardenPuppeteer";
import type { Combat } from "./combat";
import type { Enemy, EnemyId, Run } from "./types";
import { createRun } from "./create";
import { addBuff } from "./environment";
import { behavior } from "./enemyBehavior";
import { chapterFieldExperience } from "./chapterExperience";
import { LIMITS, ENEMIES } from "../data/content";
import { move,segmentDistance } from "./math";
import { newGardenBoss, stepGarden, gardenNotices, settlePudding, validGardenBoss, type GardenEvent } from "./gardenEncounters";
export interface GardenPlayer {
 poison:number; poisonTick:number; bomb:number; inertia:number; dx:number;dy:number;
}
export const isGardenQa=(s:Run)=>s.gardenQa===1&&!s.cavernQa&&!s.ruleset&&s.environment?.mapId==="garden"&&s.character==="ranger"&&s.mode==="endless";
export const usesGardenWorld=(s:Run)=>isGardenQa(s)||inPrivateChapter(s,"garden");
export const hasGardenContext=(s:Run,owner?:number)=>usesGardenWorld(s)||castleBorrowedGarden(s,owner);
const gardenStatusContext=(s:Run)=>hasGardenContext(s)||["mimi","pudding","nicole","aili"].some(k=>
 (castleSeriesState(s)?.cleared??s.castleMulti?.history?.at(-1))?.receipt.encounter===k);
export function createGardenQaRun(seed:number){
 const s=createRun("endless","ranger",seed,undefined,"ward","garden");s.gardenQa=1;return s;
}
export function gardenMove(s:Run,dx:number,dy:number,dt:number){
 if(!gardenStatusContext(s)||!s.gardenPlayer||s.gardenPlayer.inertia<=0||s.player.dash>0)return {x:dx,y:dy};
 const p=s.gardenPlayer,t=Math.min(1,dt*12);
 p.dx+=(dx-p.dx)*t;p.dy+=(dy-p.dy)*t;
 return {x:p.dx,y:p.dy};
}
const status=(s:Run)=>s.gardenPlayer??={poison:0,poisonTick:0,bomb:0,inertia:0,dx:0,dy:0};
export function gardenPlayerTick(c:Combat,dt:number){
 const s=c.s,x=s.gardenPlayer;if(!gardenStatusContext(s)||!x)return;
 x.inertia=Math.max(0,x.inertia-dt);
 if(x.poison>0){x.poison=Math.max(0,x.poison-dt);x.poisonTick-=dt;
  if(x.poisonTick<=0){x.poisonTick=.75;c.hurt(6,"ambient");}}
 if(x.bomb>0){x.bomb-=dt;
  if(x.bomb<=0){x.bomb=0;c.effect(s.player,"critical",80);c.hurt(24,"ambient");}}
 if(castleMultiRoute(s)&&x.poison<=0&&x.bomb<=0&&x.inertia<=0)delete s.gardenPlayer;
}
function pay(s:Run,evt:Extract<GardenEvent,{kind:"reward"}>){
 s.player.xp=Math.min(LIMITS.number,s.player.xp+chapterFieldExperience(s,evt.xp));
 if(s.journey)s.journey.gold=Math.min(LIMITS.number,s.journey.gold+evt.coins);
}
export function settleGardenBoss(s:Run,e:Enemy){
 if(hasGardenContext(s,e.id)&&e.gardenBoss?.kind==="pudding")
  for(const evt of settlePudding(e.gardenBoss))if(evt.kind==="reward")pay(s,evt);
}
export function gardenWorldDamage(s:Run,e:Enemy,value:number){
 return hasGardenContext(s,e.id)&&e.gardenBoss?.kind==="pudding"&&e.gardenBoss.move==="stuffed"?value*1.42:value;
}
export function gardenWorldTick(c:Combat,e:Enemy,dt:number,spawn:(c:Combat,id:EnemyId,p:{x:number;y:number})=>Enemy|undefined,travel?:GardenTravel,walkRatio=1){
 const s=c.s;if(!hasGardenContext(s,e.gardenFood?.owner??e.gardenProp?.owner??e.id))return false;
 if(e.gardenFood||e.gardenProp)return true;
 if(gardenSecondWave(c,e,dt,spawn,travel,walkRatio))return true;
 if(e.kind!=="mimi"&&e.kind!=="pudding")return false;
 const state=e.gardenBoss??=newGardenBoss(e.kind,e,e.maxHp);
 const carried=state.kind==="pudding"?s.enemies.filter(x=>x.gardenFood?.owner===e.id):[];
 if(state.kind==="pudding")for(const x of carried){
  const obj=state.food.find(o=>o.id===x.gardenFood!.local);
  if(obj)obj.hp=x.hp;
 }
 state.p={x:e.x,y:e.y};state.hp=e.hp;
 const nonboss=s.enemies.filter(x=>x.id!==e.id&&x.hp>0&&!x.gardenFood&&!x.behavior?.rewardless);
 const a={walkRatio,player:{id:0,...s.player,r:16,vx:s.player.dx*s.player.speed,vy:s.player.dy*s.player.speed},
  normal:nonboss.map(x=>({...x,boss:!!ENEMIES[x.kind].boss,xp:ENEMIES[x.kind].xp,coins:s.journey?4:0})),
  hosted:castleBorrowedGarden(s,e.id),sweets:castleBorrowedGarden(s,e.id)?castleSeriesState(s)!.sweets??[]:(s.environment?.candies??[]).map(x=>({id:x.id,p:{x:x.x,y:x.y},sweet:({
   speed:"green",haste:"gold",heal:"pink",xp:"blue",slow:"purple",weak:"gray",
   curseHaste:"purple",curseCooldown:"gray",moon:"gold",
  } as const)[x.kind]})),rocks:s.rocks,size:LIMITS.world};
 const beforeRolls=state.kind==="mimi"&&s.chapterTerrain04&&state.move==="roll"?state.rolls.slice():undefined;
 const ev=stepGarden(state,a,dt);
 if(state.kind==="mimi"&&beforeRolls&&state.rolls.some(x=>!beforeRolls.includes(x))){
  noteBossMotion04(s,e,"release",state.dir.x);
 }
 e.x=state.p.x;e.y=state.p.y;e.r=state.r;e.hp=state.hp;
 if(state.kind==="pudding"){
   for(const x of carried)if(!state.food.some(o=>o.id===x.gardenFood!.local))x.hp=0;
   state.food=state.food.filter(o=>{
     let x=carried.find(x=>x.gardenFood!.local===o.id&&x.hp>0);
     if(!x){
       x=spawn(c,"crawler",o.p);
       if(!x)return false;
       x.gardenFood={owner:e.id,local:o.id};
       const b=behavior(x);b.rewardless=true;b.child=true;
     }
     x.x=o.p.x;x.y=o.p.y;x.hp=o.hp;x.maxHp=o.max;x.r=12;
     return true;
   });
 }
 for(const q of ev){
  const x="target" in q&&q.target!==0?s.enemies.find(v=>v.id===q.target&&v.hp>0):undefined;
  if(q.kind==="damage"&&q.target===0)c.hurt(q.amount*attack06(c.s));
  if(q.kind==="push"){
    const who=q.target===0?s.player:x;
    if(who)move(who,q.delta.x,q.delta.y,who===s.player?16:x!.r,s.rocks);
  }
  if(q.kind==="consume"&&x){
    const b=behavior(x); b.rewardless=true;x.gardenConsumed=true;x.hp=0;
    if(s.chapterTerrain04)emitVisualEvent04(s,{kind:"consume",id:x.id,p:x,end:e,radius:x.r,source:"pudding"});
  }
  if(q.kind==="consume-sweet"){
   if(s.chapterTerrain04){
    const sweet=a.sweets.find(x=>x.id===q.target);
    if(sweet)emitVisualEvent04(s,{kind:"consume",id:q.target,p:sweet.p,end:e,radius:13,source:"pudding"});
   }
   if(castleBorrowedGarden(s,e.id)){const o=castleSeriesState(s)!;if(o.sweets)o.sweets=o.sweets.filter(x=>x.id!==q.target);}
   else if(s.environment)s.environment.candies=s.environment.candies.filter(x=>x.id!==q.target);
  }
  if(q.kind==="reward")pay(s,q);
  if(q.kind==="slow"){if(q.target===0)addBuff(s,"slow",q.duration,"enemy");else if(x)x.slow=Math.max(x.slow,q.duration);}
  if(q.kind==="inertia"&&q.target===0)status(s).inertia=Math.max(status(s).inertia,q.duration);
  if(q.kind==="sweet"&&q.target===0){
    if(q.sweet==="pink")c.heal(25);
    else if(q.sweet==="blue")s.player.xp=Math.min(LIMITS.number,s.player.xp+chapterFieldExperience(s,18));
    else if(q.sweet==="poison"){const p=status(s);p.poison=3;p.poisonTick=.4;}
    else if(q.sweet==="bomb"){const p=status(s);if(!p.bomb)p.bomb=.72;}
    else addBuff(s,({green:"speed",gold:"haste",purple:"slow",gray:"weak"} as const)[q.sweet],q.duration);
  }
 }
 return true;
}
export function gardenWorldNotices(s:Run){
 return hasGardenContext(s)?s.enemies.flatMap(e=>e.hp>0&&e.gardenBoss&&hasGardenContext(s,e.id)?gardenNotices(e.gardenBoss):[]):[];
}
export function validateGardenQa(s:Run){
 if(s.gardenQa!==undefined&&!isGardenQa(s))return false;
 if(!usesGardenWorld(s)&&(s.gardenQa!==undefined||s.enemies.some(e=>gardenQaOnlyEnemy(e.kind)&&!castleBorrowedGarden(s,e.id))))return false;
 const q=s.gardenPlayer;
 if(q&&(!gardenStatusContext(s)||![q.poison,q.poisonTick,q.bomb,q.inertia,q.dx,q.dy].every(Number.isFinite)||
  q.poison<0||q.poison>3||q.bomb<0||q.bomb>.72||q.inertia<0||q.inertia>.34))return false;
 for(const e of s.enemies){
  const q=e.gardenBoss,f=e.gardenFood,n=e.gardenNicole,a=e.gardenAili,g=e.gardenProp;
  if(n&&(!hasGardenContext(s,e.id)||e.kind!=="nicole"||n.id!==e.id||n.boxes.length>12||
    ![n.age,n.power,n.clock,n.hp,n.x,n.y].every(Number.isFinite)||n.power<0||n.power>100||
    !n.boxes.every(b=>["red","blue","yellow","black"].includes(b.kind)&&[b.p.x,b.p.y,b.hp,b.fuse,b.vx,b.vy].every(Number.isFinite))))return false;
  if(a&&(!hasGardenContext(s,e.id)||e.kind!=="aili"||a.id!==e.id||a.puppets.length>8||a.shops.length>2||
    ![a.phase,a.weak,a.clock,a.hp,a.x,a.y].every(Number.isFinite)||![0,1,2].includes(a.phase)||
    !a.puppets.every(p=>["knight","archer","bear","dancer","doctor"].includes(p.role)&&[p.p.x,p.p.y,p.hp,p.max,p.fuse].every(Number.isFinite))))return false;
  if(g&&(!hasGardenContext(s,g.owner)||!Number.isSafeInteger(g.owner)||!Number.isSafeInteger(g.local)||
    !s.enemies.some(own=>own.id===g.owner&&(g.type==="box"?own.gardenNicole?.boxes.some(x=>x.id===g.local):
      (g.type==="puppet"?own.gardenAili?.puppets:own.gardenAili?.shops)?.some(x=>x.id===g.local)))))return false;
  if(q&&(!hasGardenContext(s,e.id)||q.kind!==e.kind||q.p.x!==e.x||q.p.y!==e.y||!validGardenBoss(q,LIMITS.world)))return false;
  if(f&&(!hasGardenContext(s,f.owner)||!Number.isSafeInteger(f.owner)||!Number.isSafeInteger(f.local)||
   !s.enemies.some(x=>x.id===f.owner&&x.gardenBoss?.kind==="pudding"&&x.gardenBoss.food.some(y=>y.id===f.local))))return false;
  if(e.gardenConsumed!==undefined)return false;
 }
 return true;
}

function gardenSecondWave(c:Combat,e:Enemy,dt:number,spawn:(c:Combat,id:EnemyId,p:{x:number;y:number})=>Enemy|undefined,travel?:GardenTravel,walkRatio=1){
 const s=c.s;if(e.kind!=="nicole"&&e.kind!=="aili")return false;
 const castleHosted=castleBorrowedGarden(s,e.id);
 const hosted=(garden25Route(s)||gardenMultiRoute(s))&&cavern25OwnsActiveActor(s,e.id)||castleHosted;
 const allies=s.enemies.filter(x=>x.hp>0&&x.id!==e.id&&!x.gardenProp&&!x.gardenFood);
 const p=s.player;
 const a={hosted:castleHosted,walkRatio,player:{id:0,...p,r:16,vx:p.dx*p.speed,vy:p.dy*p.speed},normal:allies.map(x=>({...x,boss:!!ENEMIES[x.kind].boss})),rocks:s.rocks,size:LIMITS.world};
 const props=s.enemies.filter(x=>x.gardenProp?.owner===e.id);
 const current=e.kind==="nicole"?(e.gardenNicole??=newNicole(e.id,e,e.maxHp)):(e.gardenAili??=newAili(e.id,e,e.maxHp));
 current.x=e.x;current.y=e.y;current.hp=e.hp;
 if(e.gardenNicole)for(const x of props)if(x.gardenProp?.type==="box"){
  const b=e.gardenNicole.boxes.find(b=>b.id===x.gardenProp?.local);
  if(b)b.hp=x.hp;
 }
 if(e.gardenAili)for(const x of props){
  const list=x.gardenProp?.type==="puppet"?e.gardenAili.puppets:e.gardenAili.shops;
  const y=list.find(q=>q.id===x.gardenProp?.local);
  if(y)y.hp=x.hp;
 }
 if(e.kind==="nicole"&&e.gardenNicole){
  for(const out of stepNicole(e.gardenNicole,{...a,player:{...a.player,vx:travel?.velocity.x??0,vy:travel?.velocity.y??0}},dt,travel)){
    if(s.chapterTerrain04&&(out.type==="key-open"||out.type==="rewind"))
      emitVisualEvent04(s,{kind:out.type==="key-open"?"clock-open":"clock-rewind",id:e.id,p:e,radius:e.r,source:"nicole"});
    if(out.type!=="blast")continue;
    if(s.chapterTerrain04)noteBossMotion04(s,e,"release",out.at.x-e.x);
   c.effect(out.at,"critical",out.range);
   if(s.chapterTerrain04)emitVisualEvent04(s,{kind:"clock-blast",id:out.id,owner:e.id,
    p:out.at,radius:out.range,source:"nicole"});
   for(const id of out.targets){
    if(id===0){
     if(!castleHosted||!s.rocks.some(r=>segmentDistance(r,out.at,p)<r.r))c.hurt(22*attack06(c.s));
    }else {
     const x=s.enemies.find(z=>z.id===id&&z.hp>0);
     if(x&&(!castleHosted||!s.rocks.some(r=>segmentDistance(r,out.at,x)<r.r)))x.hp=Math.max(0,x.hp-42);
    }
   }
  }
 }else if(e.gardenAili){
  const previousHost=e.gardenAili.puppets.find(p=>p.id===e.gardenAili?.possess)?.p;
  for(const out of stepAili(e.gardenAili,a,dt)){
    if(s.chapterTerrain04&&out.kind==="soul"){
      const host=e.gardenAili.puppets.find(p=>p.id===out.host)?.p;
      emitVisualEvent04(s,{kind:"soul-shift",id:e.id,p:host?e:previousHost??e,end:host??e,radius:e.r,source:"aili"});
    }
    if(out.kind==="pull"){
      const beforeX=p.x,beforeY=p.y;move(p,out.delta.x,out.delta.y,16,s.rocks);
      if(s.chapterTerrain04&&(beforeX!==p.x||beforeY!==p.y))noteBossMotion04(s,e,"release",p.x-e.x);
    }
    if(out.kind==="damage")c.hurt(out.amount*attack06(c.s));
    if(out.kind==="puppetAttack"){
      const n={x:out.to.x-out.from.x,y:out.to.y-out.from.y},angle=Math.atan2(n.y,n.x);
      if(out.role==="archer"){
        const count=out.enhanced?3:1;
        for(let i=0;i<count;i++){
         const a=angle+(i-(count-1)/2)*.13;
         if(hosted)c.shoot(out.from,{x:Math.cos(a),y:Math.sin(a)},(out.enhanced?17:11)*attack06(c.s),"enemy","aili",true,
           {motion:{owner:e.id,wait:0,track:0,turn:0,bounces:0}});
         else c.shoot(out.from,{x:Math.cos(a),y:Math.sin(a)},(out.enhanced?17:11)*attack06(c.s),"enemy","aili",true);
        }
      }else if(out.role==="knight"&&out.enhanced){
       const z=c.zone({x:out.from.x+Math.cos(angle)*77,y:out.from.y+Math.sin(angle)*77},26,21*attack06(c.s),"gardenPuppetLunge",true,.44,.25,"aili");
       if(z)z.shape={kind:"bar",angle,length:154,halfAngle:Math.PI/4,owner:e.id,omega:0,vx:0,vy:0};
      }else {
       const point=out.role==="bear"&&out.enhanced?out.to:out.from;
       const z=c.zone(point,out.role==="dancer"?76:58,(out.enhanced?21:13)*attack06(c.s),"gardenPuppet"+out.role,true,.48,.24,"aili");
       if(z&&hosted)z.garden25Owner=e.id;
      }
    }
  }
 }
 e.x=current.x;e.y=current.y;e.hp=Math.min(current.hp,e.hp);current.hp=e.hp;
 const desired=(e.gardenNicole?e.gardenNicole.boxes.map(b=>({id:b.id,p:b.p,hp:b.hp,max:34,type:"box" as const})):
  [...(e.gardenAili?.puppets??[]).map(b=>({id:b.id,p:b.p,hp:b.hp,max:b.max,type:"puppet" as const})),
   ...(e.gardenAili?.shops??[]).map(b=>({id:b.id,p:b.p,hp:b.hp,max:140,type:"workshop" as const}))]).filter(x=>x.hp>0);
 for(const old of props)if(!desired.some(y=>y.id===old.gardenProp?.local))old.hp=0;
 for(const a of desired){
  let x=props.find(x=>x.gardenProp!.local===a.id);
  if(!x){
    x=castleHosted&&s.rocks.some(r=>Math.hypot(r.x-a.p.x,r.y-a.p.y)<r.r+(a.type==="workshop"?20:15))?undefined:spawn(c,"crawler",a.p);
    if(!x){
      if(e.gardenNicole)e.gardenNicole.boxes=e.gardenNicole.boxes.filter(x=>x.id!==a.id);
      if(e.gardenAili){e.gardenAili.puppets=e.gardenAili.puppets.filter(x=>x.id!==a.id);e.gardenAili.shops=e.gardenAili.shops.filter(x=>x.id!==a.id);}
      continue;
    }
    x.gardenProp={owner:e.id,local:a.id,type:a.type};behavior(x).rewardless=true;
  }
  x.x=a.p.x;x.y=a.p.y;x.r=a.type==="workshop"?20:15;x.hp=a.hp;x.maxHp=a.max;
 }
 return true;
}
export function gardenHostedDamage(s:Run,e:Enemy,damage:number){
 if(!hasGardenContext(s,e.id))return damage;
 if(e.gardenAili){
  if(e.gardenAili.puppets.some(x=>x.id===e.gardenAili!.possess&&x.hp>0))return 0;
  return damage*(e.gardenAili.weak>0?1.35:1);
 }
 if(e.gardenNicole?.mode==="wind")return damage*1.35;
 return damage;
}

/** Mirror real post-shield proxy HP before the World can prune the actor. Each applied hit has one owner. */
export function onGardenDamageApplied(s:Run,e:Enemy,actual:number){
 if(!hasGardenContext(s,e.gardenFood?.owner??e.gardenProp?.owner??e.id)||actual<=0)return;
 if(e.gardenFood){
  const id=e.gardenFood;
  const p=s.enemies.find(x=>x.id===id.owner)?.gardenBoss;
  if(p?.kind==="pudding"){
   const food=p.food.find(x=>x.id===id.local);
   if(food)food.hp=Math.max(0,e.hp);
  }
 }
 const g=e.gardenProp;
 if(!g)return;
 const owner=s.enemies.find(x=>x.id===g.owner&&x.hp>0);
 if(g.type==="box"){
  const item=owner?.gardenNicole?.boxes.find(x=>x.id===g.local);
  if(item)item.hp=Math.max(0,e.hp);
 }else if(owner?.gardenAili){
  const a=owner.gardenAili,list=g.type==="puppet"?a.puppets:a.shops;
  const item=list.find(x=>x.id===g.local);
  if(!item)return;
  item.hp=Math.max(0,e.hp);
  if(g.type==="puppet"&&a.possess===g.local){
   owner.hp=Math.max(0,owner.hp-actual);a.hp=owner.hp;
  }
 }
}
