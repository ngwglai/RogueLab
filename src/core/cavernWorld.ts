import {attack06} from "./balance06";
import { gardenBorrowedCavern } from "./cavern25Context";
import { inPrivateChapter } from "./chapterRules";
import { cavernQaOnlyEnemy } from "../data/cavernSample";
import type { Combat } from "./combat";
import type { Enemy, Run, Zone } from "./types";
import { createRun } from "./create";
import { cavernStep, cavernTell, createCavernBoss } from "./cavernBoss";
import type { CavernObstacle, CavernHitKind } from "./cavernPhysics";
import { aliceDamage } from "./cavernPhysics";
import { hitCrystals } from "./environment";
import { clamp, move } from "./math";
import { LIMITS } from "../data/content";
export function createCavernQaRun(seed:number):Run{
  const s=createRun("endless","ranger",seed,undefined,"ward","cavern");
  s.cavernQa=1;
  return s;
}
export function isCavernQa(s:Run){
  return s.cavernQa===1&&s.environment?.mapId==="cavern"&&!s.ruleset&&s.character==="ranger"&&s.mode==="endless";
}
export const usesCavernWorld=(s:Run)=>isCavernQa(s)||inPrivateChapter(s,"cavern");
export const hasCavernBossContext=(s:Run,owner?:number)=>usesCavernWorld(s)||gardenBorrowedCavern(s,owner);
export function cavernWorldTick(c:Combat,e:Enemy,dt:number,walkRatio=1){
  const s=c.s;
  if(!hasCavernBossContext(s,e.id)||(e.kind!=="titan"&&e.kind!=="alice"))return false;
  const state=e.cavernBoss??=createCavernBoss(e.kind,e,e.maxHp);
  state.hp=e.hp;
  const obstacles:CavernObstacle[]=s.rocks.map((r,i)=>({
    x:r.x,y:r.y,r:r.r,id:r.crystalId??r.cavernObstacle?.id??-(i+1),
    type:r.crystalId!==undefined?"crystal":r.cavernObstacle?.kind==="rock"?"temporary":"rock",
  }));
  const events=cavernStep(state,{
    player:{id:0,x:s.player.x,y:s.player.y,r:16,vx:s.player.dx*s.player.speed,vy:s.player.dy*s.player.speed},
    mobs:s.enemies.filter(x=>x.hp>0&&x.id!==e.id&&!x.cavernBoss),obstacles,
  },dt,walkRatio);
  e.x=clamp(state.pos.x,e.r,LIMITS.world-e.r);
  e.y=clamp(state.pos.y,e.r,LIMITS.world-e.r);
  state.pos={x:e.x,y:e.y};
  for(const q of events){
    if(q.type==="hit"){
      if(q.target===0){
        const p=s.player,before=p.hp+p.shield;
        c.hurt(q.damage*attack06(c.s));
        if(p.hp+p.shield<before&&p.hp>0)move(p,q.push.x,q.push.y,16,s.rocks);
      }else if(e.kind==="titan"){
        const mob=s.enemies.find(x=>x.id===q.target&&x.hp>0);
        if(mob){mob.hp-=q.damage;move(mob,q.push.x,q.push.y,mob.r,s.rocks);}
      }
    }else if(q.type==="crystal"){
      const crystal=s.environment?.crystals.find(x=>x.id===q.id);
      if(crystal)hitCrystals(c,crystal,0,crystal.hp+1);
    }else if(q.type==="temporaryBreak")s.rocks=s.rocks.filter(r=>r.cavernObstacle?.id!==q.id);
    else if(q.type==="temporaryRock"||q.type==="shieldWall"){
      const pos={x:clamp(q.at.x,q.r,LIMITS.world-q.r),y:clamp(q.at.y,q.r,LIMITS.world-q.r)};
      if(s.rocks.every(o=>Math.hypot(pos.x-o.x,pos.y-o.y)>q.r+o.r)){
        move(s.player,0,0,16,[{...pos,r:q.r}]);
        s.rocks.push({...pos,r:q.r,cavernObstacle:{id:s.nextId++,owner:e.id,
          kind:q.type==="temporaryRock"?"rock":"wall",until:s.time+q.ttl,hp:q.type==="shieldWall"?125:1}});
      }
    }else c.effect(e,q.type==="shieldBreak"?"shield":"hurt",72);
  }
  return true;
}
export function cavernTelegraphs(s:Run){
  if(!hasCavernBossContext(s))return [];
  return s.enemies.flatMap(e=>e.hp>0&&e.cavernBoss&&hasCavernBossContext(s,e.id)?cavernTell(e.cavernBoss):[]);
}
export function expireCavernTerrain(s:Run){
  if(hasCavernBossContext(s))s.rocks=s.rocks.filter(r=>!r.cavernObstacle||(r.cavernObstacle.until>s.time&&r.cavernObstacle.hp>0&&(r.cavernObstacle.kind!=="orbit"||s.enemies.some(e=>e.id===r.cavernObstacle!.owner&&e.hp>0&&e.kind==="crystalQueen"))));
}
export function applyCavernWallHit(s:Run,rock:Run["rocks"][number],amount:number){
  const x=rock.cavernObstacle;
  if(!x||x.kind==="rock"||!hasCavernBossContext(s,x.owner))return;
  x.hp-=Math.max(0,amount);if(x.hp<=0)s.rocks=s.rocks.filter(r=>r!==rock);
}
export function cavernWorldDamage(c:Combat,e:Enemy,raw:number,kind:CavernHitKind,origin?:{x:number;y:number}){
  const state=e.cavernBoss;
  if(!state||!hasCavernBossContext(c.s,e.id))return raw;
  if(e.kind==="titan")return raw*(state.weak>0?1.4:state.overload?1.17:1);
  if(!state.shield)return raw;
  const result=aliceDamage(state.shield,e,state.facing,origin,raw,kind,state.skill==="guard"&&state.mode==="tell");
  if(result.shield>0)c.effect(e,"shield",46,String(Math.round(result.shield)));
  return result.body;
}
export function validateCavernQa(s:Run){
  const privateRun=usesCavernWorld(s);
  if(s.cavernQa!==undefined&&!isCavernQa(s))return false;
  if(!privateRun&&(s.cavernQa!==undefined||
    s.enemies.some(e=>cavernQaOnlyEnemy(e.kind)&&!gardenBorrowedCavern(s,e.id))||
    s.zones.some(z=>z.kind==="cavernPhantomSpear"&&(!z.shape||!gardenBorrowedCavern(s,z.shape.owner)))))return false;
  for(const r of s.rocks)if(r.cavernObstacle){
    const t=r.cavernObstacle;
    if(!hasCavernBossContext(s,t.owner)||!["rock","wall","violet","white","orbit"].includes(t.kind)||!Number.isSafeInteger(t.id)||t.id<1||
      !Number.isSafeInteger(t.owner)||t.owner<1||!Number.isFinite(t.hp)||t.hp<=0||
      !Number.isFinite(t.until)||t.until>s.time+16.01||
      (t.kind==="orbit"?
        (!t.orbit||!Number.isFinite(t.orbit.angle)||t.orbit.radius!==153||t.hp>94||
          (gardenBorrowedCavern(s,t.owner)?(t.orbit.direction!==1&&t.orbit.direction!==-1):t.orbit.direction!==undefined)||
          !s.enemies.some(e=>e.id===t.owner&&e.kind==="crystalQueen")||t.until>s.time+4):
        t.orbit!==undefined))return false;
  }
  if(new Set(s.rocks.flatMap(r=>r.cavernObstacle?[r.cavernObstacle.id]:[])).size!==s.rocks.filter(r=>r.cavernObstacle).length)return false;
  for(const e of s.enemies){
    const t=e.cavernTwin;
    if(t){
      const peer=s.enemies.find(x=>x.id===t.partner);
      if(!hasCavernBossContext(s,e.id)||!["narlie","noya"].includes(e.kind)||!Number.isSafeInteger(t.partner)||t.partner<1||t.partner===e.id||
        (peer&&(peer.cavernTwin?.partner!==e.id||peer.kind===e.kind||peer.bossOrdinal!==e.bossOrdinal))||
        !["solo","paired"].includes(t.phase)||typeof t.survived!=="boolean"||typeof t.leader!=="boolean"||
        !Number.isSafeInteger(t.index)||t.index<0||![t.cool,t.weakened].every(Number.isFinite)||
        (t.beam!==undefined&&(!Number.isFinite(t.beam)||t.beam< -1||t.beam>1.55))||
        (t.tell&&(!["swap","beam","cross","lance","sweep","leap","shot","bind","protect","phantom"].includes(t.tell.kind)||
          ![t.tell.seconds,t.tell.point?.x,t.tell.point?.y,t.tell.direction?.x,t.tell.direction?.y].every(Number.isFinite))))return false;
    }else if(e.kind==="narlie"||e.kind==="noya")return false;
    const queen=e.cavernQueen;
    if(queen){
      if(!hasCavernBossContext(s,e.id)||e.kind!=="crystalQueen"||![0,1].includes(queen.phase)||
        !["create","ray","chain","orbit"].includes(queen.attack)||!Number.isSafeInteger(queen.cycle)||queen.cycle<0||
        ![queen.wait,queen.tell,queen.active,queen.direction?.x,queen.direction?.y,queen.origin?.x,queen.origin?.y].every(Number.isFinite)||
        !Array.isArray(queen.targets)||queen.targets.length>5||!queen.targets.every(Number.isSafeInteger)||
        !Array.isArray(queen.points)||queen.points.length>4||!queen.points.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y))||
        (queen.pendingRed&&(!Array.isArray(queen.pendingRed)||queen.pendingRed.length>9||
          !queen.pendingRed.every(a=>Number.isSafeInteger(a?.id)&&Number.isFinite(a?.fire)))))return false;
    }
    const q=e.cavernBoss;if(!q)continue;
    if(!hasCavernBossContext(s,e.id)||e.kind!==q.kind||!["titan","alice"].includes(e.kind)||q.pos.x!==e.x||q.pos.y!==e.y||
      !["ready","tell","strike","stun"].includes(q.mode)||
      !["smash","charge","throw","bash","combo","guard","wall","dance","flash"].includes(q.skill)||
      ![q.facing,q.hp,q.maxHp,q.r,q.clock,q.weak,q.target.x,q.target.y,q.locked.x,q.locked.y].every(Number.isFinite)||
      !Number.isSafeInteger(q.step)||q.step<0||q.step>4||!Number.isSafeInteger(q.cycle)||q.cycle<0||
      !Array.isArray(q.hit)||q.hit.length>1200||!q.hit.every(Number.isSafeInteger)||!Array.isArray(q.marks)||q.marks.length>7||
      !q.marks.every(m=>Number.isFinite(m?.x)&&Number.isFinite(m?.y))||
      (q.kind==="alice"&&(!q.shield||![q.shield.durability,q.shield.max,q.shield.absorbed].every(Number.isFinite)||
       q.shield.durability<0||q.shield.durability>q.shield.max||typeof q.shield.broken!=="boolean")))return false;
  }
  return true;
}
