import { armForestStarfall } from "./forestImpactCards";
import { segmentCircleTime } from "./attackGeometry";
import { bindForestOrbit, claimForestOrbit, confirmForestSoloHit, forestSwordBase, hasForestAnnihilation, makeForestSoloSword, uniqueForestBattleTarget } from "./forestAnnihilationCard";
import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";
import { LIMITS } from "../data/content";
import type { Enemy,Run,Vec } from "./types";
import { distance,segmentDistance,unit,random } from "./math";
import { forestGrowth,activeUniversalWeapons,anotherForestId } from "./forestGrowthState";
import { settleForestOrdinaryAttack, forestBarrageExtraElapsed, hasForestAttackCards } from "./forestAttackCards";
import { forestDuetReceipt } from "./forestDuetProof";
import { forestDodgeAttackRate } from "./forestMobilityCards";
import { growthStats } from "./forestGrowth";
import type { Strike,UniversalRuntime,WeaponClock,WeaponEffect,WeaponEffectTag } from "./forestUniversalState";

// Target identity must be the existing Enemy object, not a coincident rock or a raw id.
export type ForestUniversalSolid=Vec&{r:number;targetEnemy?:Enemy};
type Solid=ForestUniversalSolid;
export interface ForestUniversalPort {
  nearby(point:Vec,radius:number):readonly Enemy[];
  damage(target:Enemy,attack:Strike,credit:string,origin:Vec):void;
  obstacles():readonly Solid[];
  tempo:number;
}
type CombatAdapter = {
  s:Run;grid:{nearby(point:Vec,radius:number):Enemy[]};
  damage(e:Enemy,raw:number,source:string,crit:boolean,from:Vec,context:{kind:"hit"|"proc";damageType:Strike["kind"];attackId:number;credit:string;soloApproval?:ReturnType<typeof confirmForestSoloHit>}):void;
};
export function createForestUniversalPort(combat:CombatAdapter,getActualExtra:()=>readonly Solid[]=()=>[],tempo=1):ForestUniversalPort{
  return {
    nearby:(p,r)=>combat.grid.nearby(p,r),
    damage:(e,a,credit,origin)=>combat.damage(e,a.raw,credit,a.kind!=="card",origin,{kind:a.kind==="card"?"proc":"hit",damageType:a.kind,attackId:a.id,credit,soloApproval:a.kind!=="card"&&a.soloTarget===e.id?confirmForestSoloHit(combat.s,a.id,e.id):undefined}),
    obstacles:()=>[...combat.s.rocks,...getActualExtra()],
    tempo,
  };
}
const TAU=Math.PI*2, MAX_EFFECTS=100, MAX_HITS=1200;
const unitOr=(a:Vec,b:Vec)=>Math.hypot(a.x,a.y)>1e-6?unit(a.x,a.y):b;
const p=(x:number,y:number):Vec=>({x,y});
const plus=(a:Vec,b:Vec,s=1)=>p(a.x+b.x*s,a.y+b.y*s);
const minus=(a:Vec,b:Vec)=>p(a.x-b.x,a.y-b.y);
const snap=(a:Vec):Vec=>p(Math.max(0,Math.min(LIMITS.world,a.x)),Math.max(0,Math.min(LIMITS.world,a.y)));
const touching=(e:Enemy,c:Vec,r:number)=>distance(e,c)<=r+e.r;
const byId=(a:Enemy,b:Enemy)=>a.id-b.id;
const dSort=(o:Vec)=>(a:Enemy,b:Enemy)=>distance(a,o)-distance(b,o)||byId(a,b);
const sat=(s:Run)=>plus(s.player,p(25,-34));
const limitRange=(x:number)=>Math.min(LIMITS.world*2,Math.max(0,x));
const live=(port:ForestUniversalPort,o:Vec,r:number)=>port.nearby(o,limitRange(r+96)).filter(e=>e.hp>0&&touching(e,o,r));
const trace=(a:Vec,b:Vec,solids:readonly Solid[],pad=0,target?:Enemy) => {
  const diff=minus(b,a),ls=diff.x**2+diff.y**2;
  if(ls<=1e-9)return 1;
  let nearest=1;
  for(const x of solids) {
    if(target&&(x===target||x.targetEnemy===target))continue;
    const r=x.r+pad, d=minus(a,x),c=d.x*d.x+d.y*d.y-r*r;
    if(c<=0)return 0;
    const q=d.x*diff.x+d.y*diff.y, k=q*q-ls*c;
    if(k<0||q>0)continue;
    const t=(-q-Math.sqrt(k))/ls;
    if(t>=0&&t<nearest)nearest=t;
  }
  return nearest;
};
function realSweepCanHit(origin:Vec,direction:Vec,length:number,pad:number,victim:Enemy,solid:readonly Solid[],wallPad=0){
  const end=snap(plus(origin,direction,length));
  const hit=segmentCircleTime(origin,end,victim,victim.r+pad);
  const cut=trace(origin,end,solid,wallPad);
  return hit!==undefined&&(cut===1||hit<cut);
}
const targetDirection=(o:Vec,e:Enemy,fallback:Vec)=>unitOr(minus(e,o),fallback);
function target(port:ForestUniversalPort,o:Vec,r:number,solid?:readonly Solid[]){
  return live(port,o,r).filter(e=>!solid||trace(o,e,solid,0,e)>=.99999).sort(dSort(o))[0];
}
const state=(s:Run)=>{const g=forestGrowth(s)!;return g.universalRuntime??={schema:1,clocks:{},effects:[]};};
const startAttack=(s:Run,id:UniversalWeaponId,tier:number,power:number):{primary:Strike;echo?:Strike;duetOrdinal?:number}|undefined=>{
  const action=anotherForestId(s);
  if(action===undefined)return;
  const spec=FOREST_WEAPONS[id];
  const {factor,duetOrdinal}=settleForestOrdinaryAttack(s,{kind:spec.damageType,attackId:action});
  const raw=power*spec.coefficient*(1+(tier-1)*.10);
  return {primary:{raw:Math.min(1e12,raw*factor),id:action,kind:spec.damageType},
    ...(duetOrdinal===undefined?{}:{duetOrdinal,echo:{raw:Math.min(1e12,raw),id:action,kind:"card"}})};
};
const emit=(port:ForestUniversalPort,e:Enemy,a:Strike,id:UniversalWeaponId,o:Vec)=>port.damage(e,a,a.kind==="card"?"duet":FOREST_WEAPONS[id].card,o);
function effect(r:UniversalRuntime,weapon:UniversalWeaponId,tag:WeaponEffectTag,attack:Strike,args:Partial<WeaponEffect> & Pick<WeaponEffect,"point"|"origin">){
  if(r.effects.length>=MAX_EFFECTS)return false;
  r.effects.push({weapon,tag,attack,direction:p(0,0),radius:16,life:4,wait:0,length:0,traveled:0,hits:[],resolved:false,...args});
  return true;
}
export function orbPoints(s:Run,angle:number,range=1){
  return [0,1,2].map(i=>plus(s.player,p(Math.cos(angle+i*TAU/3),Math.sin(angle+i*TAU/3)),limitRange(97*range)));
}
function orbitSoleTarget(s:Run,port:ForestUniversalPort,radius:number,solid:readonly Solid[]){
  return uniqueForestBattleTarget(s,live(port,s.player,radius+18),e=>{
    if(Math.abs(distance(s.player,e)-radius)>e.r+18)return false;
    const center=plus(s.player,targetDirection(s.player,e,p(1,0)),radius);
    return trace(center,e,solid,0,e)>=.99999;
  });
}
function orbit(s:Run,dt:number,r:UniversalRuntime,id:UniversalWeaponId,c:WeaponClock,tier:number,power:number,range:number,frequency:number,port:ForestUniversalPort,terrain:readonly Solid[]){
  const before=c.angle;
  c.angle=(c.angle+TAU*dt*frequency/FOREST_WEAPONS[id].period)%TAU;
  if(!c.cycle||c.angle<before){
    c.cycle=anotherForestId(s)||0;
    if(c.cycle&&hasForestAttackCards(s))c.cycleAction={id:0,factor:1};
    else {delete c.cycleAction;if(c.cycle)armForestStarfall(s,{kind:"attack",attackId:c.cycle});}
    if(c.soloOrbit!==undefined)delete c.soloOrbit;
    bindForestOrbit(s,c);
  }
  c.contacts=c.contacts.filter(x=>{x.left-=dt;return x.left>0;});
  if(!c.cycle)return;
  const at=orbPoints(s,c.angle,range);
  const orbitRadius=limitRange(97*range);
  for(let index=0;index<at.length;index++){
    const center=at[index];
    for(const e of live(port,center,18).sort(byId)){
      if(c.contacts.length>=240||c.contacts.some(x=>x.target===e.id&&x.orb===index))continue;
      c.contacts.push({target:e.id,orb:index,left:.60});
      // Register the first actual contact of this orbit, not an empty turn or every target.
      if(c.cycleAction?.id===0){
        const shot=anotherForestId(s);
        if(shot===undefined)delete c.cycleAction;
        else {
          const {factor,duetOrdinal}=settleForestOrdinaryAttack(s,{kind:"attack",attackId:shot});
          c.cycleAction={id:shot,factor,...(duetOrdinal===undefined?{}:{duet:forestDuetReceipt(s,shot,duetOrdinal)})};
        }
      }
      const action=c.cycleAction?.id||c.cycle;
      const open=c.soloOrbit!==undefined&&trace(center,e,terrain,0,e)>=.99999;
      if(c.soloOrbit?.state==="waiting")claimForestOrbit(s,c,action,open?orbitSoleTarget(s,port,orbitRadius,terrain):undefined,orbitRadius,index,e);
      const solo=open&&c.soloOrbit?.state==="claimed"&&c.soloOrbit.claim.body.id===e.id&&
        orbitSoleTarget(s,port,orbitRadius,terrain)===e?e.id:undefined;
      const raw=power*.8*(1+(tier-1)*.10);
      emit(port,e,{id:action,raw:Math.min(1e12,raw*(c.cycleAction?.factor??1)),kind:"attack",soloTarget:solo},id,center);
      // One echo shares each actual contact of the one rolled cycle; never a second contact clock or re-roll.
      if(c.cycleAction?.duet&&e.hp>0&&trace(center,e,terrain,0,e)>=.99999)
        emit(port,e,{id:action,raw:Math.min(1e12,raw),kind:"card"},id,center);
    }
  }
}
function fire(s:Run,r:UniversalRuntime,id:UniversalWeaponId,tier:number,power:number,range:number,port:ForestUniversalPort,solid:readonly Solid[]){
  const o=p(s.player.x,s.player.y),face=unitOr(p(s.player.dx,s.player.dy),p(1,0)),scale=limitRange(range);
  if(r.effects.length>=MAX_EFFECTS)return false;
  if(id==="orbitalSatellite"){
    const origin=sat(s),e=target(port,origin,525*scale,solid);if(!e)return false;
    const dir=unitOr(minus(e,origin),face), b=snap(plus(origin,dir,525*scale)),end=plus(origin,minus(b,origin),trace(origin,b,solid));
    const midpoint=plus(origin,minus(end,origin),.5),victims=port.nearby(midpoint,limitRange(distance(origin,end)/2+109))
      .filter(x=>x.hp>0&&segmentDistance(x,origin,end)<=x.r+13).sort(dSort(origin));
    if(!victims.length)return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    const beam={origin,point:end,direction:dir,radius:13,life:.19,resolved:true};
    effect(r,id,"satellite",a,beam);
    let soloTarget:number|undefined;
    if(hasForestAnnihilation(s)){
      const candidate=uniqueForestBattleTarget(s,live(port,origin,525*scale),x=>
        trace(origin,x,solid,0,x)>=.99999&&realSweepCanHit(
          origin,targetDirection(origin,x,face),525*scale,13,x,solid));
      if(candidate!==undefined&&uniqueForestBattleTarget(s,victims)===candidate)soloTarget=candidate.id;
    }
    for(const x of victims)emit(port,x,soloTarget===undefined?a:{...a,soloTarget},id,origin);
    if(shot.echo&&shot.duetOrdinal!==undefined&&effect(r,id,"satellite",shot.echo,{...beam,duet:{
      ...forestDuetReceipt(s,a.id,shot.duetOrdinal),slot:0,origin,raw:shot.echo.raw,
    }}))for(const x of victims)if(x.hp>0)emit(port,x,shot.echo,id,origin);
    return true;
  }
  if(id==="smite") {
    const e=live(port,o,490*scale).sort((a,b)=>b.hp-a.hp||dSort(o)(a,b))[0];if(!e)return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    return effect(r,id,"smite",a,{origin:o,point:p(e.x,e.y),radius:34,target:e.id,wait:.26});
  }
  if(id==="meteorRain") {
    const nearby=live(port,o,535*scale).sort(dSort(o)).slice(0,24);if(!nearby.length||r.effects.length>MAX_EFFECTS-8)return false;
    const count=(a:Enemy)=>port.nearby(a,122).filter(e=>e.hp>0&&distance(a,e)<=122).length;
    const density=nearby.map(e=>[e,count(e)] as const).sort((x,y)=>y[1]-x[1]||dSort(o)(x[0],y[0]));
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    for(let i=0;i<8;i++){
      const [e]=density[Math.floor(random(s)*Math.min(4,density.length))],angle=random(s)*TAU,lead=i===0?0:random(s)*94;
      effect(r,id,"meteor",a,{origin:o,point:snap(plus(e,p(Math.cos(angle),Math.sin(angle)),lead)),radius:limitRange(76*scale),wait:.24+i*.07});
    }
    return true;
  }
  if(id==="swordArray") {
    if(!live(port,o,535*scale).length||r.effects.length>MAX_EFFECTS-12)return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    const length=Math.min(LIMITS.world,550*scale);
    const double=shot.echo&&shot.duetOrdinal!==undefined&&r.effects.length<=MAX_EFFECTS-24;
    const blades=hasForestAnnihilation(s)?Array.from({length:12},(_,i)=>forestSwordBase(o,i)):undefined;
    let solo:Enemy|undefined;
    if(blades){
      // Count all possible early targets of this whole twelve-blade action.
      // Each blade separately proves its actual starting path before claiming.
      solo=uniqueForestBattleTarget(s,live(port,o,58+length+10),x=>
        blades.some(({base,direction})=>trace(base,x,solid,0,x)>=.99999&&
          realSweepCanHit(base,targetDirection(base,x,direction),length,10,x,solid,2)));
    }
    for(let i=0;i<12;i++){
      const {direction,base,delay}=blades?.[i]??forestSwordBase(o,i);
      let stamp:WeaponEffect["soloSword"];
      if(solo&&target(port,base,length,solid)===solo){
        const guide=targetDirection(base,solo,direction);
        const cut=trace(base,snap(plus(base,guide,length)),solid,2);
        stamp=makeForestSoloSword(s,a.id,solo,base,guide,length,cut===1?1+1e-6:cut,i);
      }
      effect(r,id,"sword",stamp?{...a,soloTarget:solo!.id}:a,{origin:o,point:base,direction,radius:10,length,wait:delay,
        ...(stamp?{soloSword:stamp}:{}),...(double?{duetSourceSlot:i}:{})});
    }
    if(double)for(let i=0;i<12;i++){
      const {direction,base,delay}=blades?.[i]??forestSwordBase(o,i);
      effect(r,id,"sword",shot.echo!,{origin:o,point:base,direction,radius:10,length,wait:delay,duet:{
        ...forestDuetReceipt(s,a.id,shot.duetOrdinal!),slot:i,origin:o,raw:shot.echo!.raw,
      }});
    }
    return true;
  }
  if(id==="ironHammer") {
    const arena=live(port,o,325*scale).sort(dSort(o)), e=arena.find(x=>trace(o,x,solid,0,x)>=.99999);
    const dir=e?unitOr(minus(e,o),face):face;
    const final=snap(plus(o,dir,limitRange(120*scale))),point=plus(o,minus(final,o),trace(o,final,solid));
    const r1=limitRange(101*scale);
    if(!arena.some(x=>touching(x,point,r1)&&trace(o,x,solid,0,x)>=.99999))return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    return effect(r,id,"hammer",a,{origin:o,point,radius:r1,direction:dir,wait:.28});
  }
  if(id==="windTome"){
    const e=target(port,o,620*scale,solid);
    if(!e)return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    return effect(r,id,"wind",a,{origin:o,point:o,direction:unitOr(minus(e,o),face),radius:limitRange(37*scale),length:Math.min(LIMITS.world,630*scale)});
  }
  if(id==="skyCurtain"){
    if(!live(port,o,680*scale).length)return false;
    const shot=startAttack(s,id,tier,power);if(!shot)return false;const a=shot.primary;
    const width=Math.min(LIMITS.world,1280*scale),b=snap(plus(o,p(-1,0),width/2));
    return effect(r,id,"curtain",a,{origin:b,point:b,direction:p(1,0),radius:limitRange(410*scale),length:Math.min(LIMITS.world-b.x,width),wait:.48});
  }
  return false;
}
function finish(f:WeaponEffect,life=.22) {
  f.life=life;f.resolved=true;
  if(f.soloSword){delete f.soloSword;delete f.attack.soloTarget;}
}
function advance(r:UniversalRuntime,s:Run,dt:number,port:ForestUniversalPort,solid:readonly Solid[],enabled:Set<string>){
  let waitingCopies:Map<string,WeaponEffect>|undefined;
  for(const f of r.effects) {
    if(!enabled.has(f.weapon)){f.life=0;continue;}
    if(f.resolved){f.life-=dt;continue;}
    const previous=f.wait;
    f.wait=Math.max(0,previous-dt);
    if(f.tag==="smite") {
      const e=s.enemies.find(e=>e.id===f.target&&e.hp>0);
      if(e)f.point=p(e.x,e.y);
      if(f.wait>1e-9)continue;
      if(e)emit(port,e,f.attack,f.weapon,f.origin);
      finish(f);continue;
    }
    if(f.wait>1e-9)continue;
    if(f.tag==="meteor"||f.tag==="hammer"){
      for(const e of live(port,f.point,f.radius).sort(byId)){
        if(f.tag==="hammer"&&trace(f.origin,e,solid,0,e)<.99999)continue;
        emit(port,e,f.attack,f.weapon,f.origin);
      }
      finish(f,.27);continue;
    }
    const moveTime=Math.max(0,dt-previous);
    if(moveTime<=1e-9)continue;
    const old=f.point, left=Math.max(0,f.length-f.traveled);
    if(f.tag==="curtain"){
      const advance=Math.min(left,1020*moveTime);f.point=plus(old,f.direction,advance);f.traveled+=advance;
      const mid=plus(old,minus(f.point,old),.5),seen=new Set(f.hits);
      for(const e of port.nearby(mid,limitRange(Math.hypot(advance/2+49,f.radius)+96)).filter(e=>e.hp>0).sort(byId)){
        if(f.hits.length>=MAX_HITS||seen.has(e.id)||Math.abs(e.y-mid.y)>f.radius+e.r||Math.abs(e.x-mid.x)>advance/2+49+e.r)continue;
        f.hits.push(e.id);emit(port,e,f.attack,f.weapon,mid);
      }
      if(f.traveled>=f.length-1e-6)finish(f,.17);
      continue;
    }
    if(f.tag!=="sword"&&f.tag!=="wind"){finish(f,.15);continue;}
    if(f.tag==="sword"&&f.traveled===0){
      if(f.duet){
        if(!f.duet.aimed){finish(f,.09);f.life=0;continue;}
      }else{
        const e=target(port,old,f.length,solid);
        if(e)f.direction=unitOr(minus(e,old),f.direction);
        if(f.duetSourceSlot!==undefined){
          if(!waitingCopies){
            waitingCopies=new Map();
            for(const x of r.effects)if(x.tag==="sword"&&x.duet&&!x.duet.aimed)
              waitingCopies.set(x.attack.id+":"+x.duet.slot,x);
          }
          const copy=waitingCopies.get(f.attack.id+":"+f.duetSourceSlot);
          if(copy?.duet){copy.direction={...f.direction};copy.duet.aimed=true;}
          delete f.duetSourceSlot;
        }
      }
    }
    const b=snap(plus(old,f.direction,Math.min(left,moveTime*(f.tag==="sword"?1180:440)))), collision=trace(old,b,solid,f.tag==="wind"?5:2);
    f.point=plus(old,minus(b,old),collision);f.traveled+=distance(old,f.point);
    const seen=new Set(f.hits),mid=plus(old,minus(f.point,old),.5);
    for(const e of port.nearby(mid,limitRange(distance(old,f.point)/2+f.radius+96)).filter(e=>e.hp>0).sort(dSort(old))){
      if(seen.has(e.id)||f.hits.length>=MAX_HITS||segmentDistance(e,old,f.point)>e.r+f.radius)continue;
      f.hits.push(e.id);emit(port,e,f.attack,f.weapon,old);
      if(f.tag==="sword"){f.point=p(e.x,e.y);finish(f,.09);break;}
    }
    if(!f.resolved&&(collision<1||distance(old,f.point)<1e-6||f.traveled>=f.length-1e-6))finish(f,.12);
  }
  r.effects=r.effects.filter(x=>x.life>0);
}
export function stepForestUniversalWeapons(s:Run,dt:number,port:ForestUniversalPort){
  const g=forestGrowth(s);
  if(!g||s.phase!=="playing"||!Number.isFinite(dt)||dt<=0||dt>.25)return;
  const all=activeUniversalWeapons(s);
  if(!all.length){if(g.universalRuntime){g.universalRuntime.effects=[];g.universalRuntime.clocks={};}return;}
  const r=state(s),enabled=new Set<string>(all.map(w=>w.id)),n=growthStats(s)!;
  const terrain=port.obstacles(),rate=Math.min(4,Math.max(.25,n.weaponFrequency*Math.max(1,port.tempo||1)));
  for(const id of Object.keys(r.clocks) as UniversalWeaponId[])if(!enabled.has(id))delete r.clocks[id];
  advance(r,s,dt,port,terrain,enabled);
  for(const e of all){
    const c=r.clocks[e.id]??={left:0,angle:0,cycle:0,contacts:[]};
    const attack=FOREST_WEAPONS[e.id].damageType==="attack";
    const actualRate=attack?forestDodgeAttackRate(s,rate,4):rate;
    const extra=attack?forestBarrageExtraElapsed(s,dt):0;
    if(e.id==="orbGuard"){orbit(s,dt,r,e.id,c,e.tier,n.power,n.attackRadiusMultiplier,actualRate*(1+extra/dt),port,terrain);continue;}
    c.left=Math.max(0,c.left-dt-extra);
    if(c.left<=1e-9){
      c.left=fire(s,r,e.id,e.tier,n.power,n.attackRadiusMultiplier,port,terrain)?FOREST_WEAPONS[e.id].period/actualRate:.17;
    }
  }
}
