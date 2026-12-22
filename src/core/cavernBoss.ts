import {cavernSweep,type CavernObstacle,type Vec,type AliceShield} from "./cavernPhysics";
export type CavernBoss="titan"|"alice";
export type Move="smash"|"charge"|"throw"|"bash"|"combo"|"guard"|"wall"|"dance"|"flash";
export type Notice={kind:"circle"|"capsule"|"fan"|"shield"; at:Vec; end?:Vec; r:number; time:number};
export type Event= {type:"hit";target:number;damage:number;push:Vec} |
 {type:"crystal"|"temporaryBreak";id:number} | {type:"temporaryRock"|"shieldWall";at:Vec;r:number;ttl:number} |
 {type:"stunned"|"shieldBreak"};
export interface Actor extends Vec {id:number;r:number;vx?:number;vy?:number}
export interface Arena{player:Actor; mobs:Actor[]; obstacles:CavernObstacle[]}
export interface State{kind:CavernBoss;pos:Vec;r:number;facing:number;hp:number;maxHp:number;mode:"ready"|"tell"|"strike"|"stun";clock:number;skill:Move;step:number;cycle:number;locked:Vec;target:Vec;hit:number[];shield?:AliceShield;weak:number;overload:boolean; marks:Vec[];}
const axis=(a:number)=>({x:Math.cos(a),y:Math.sin(a)});
const dist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const shifted=(a:Vec,n:Vec,d:number)=>({x:a.x+n.x*d,y:a.y+n.y*d});
const at=(x:Vec):Vec=>({x:x.x,y:x.y});
export function createCavernBoss(kind:CavernBoss,pos:Vec,maxHp:number):State{
 return {kind,pos:at(pos),r:kind==="titan"?50:34,facing:0,hp:maxHp,maxHp,mode:"ready",clock:.7,skill:kind==="titan"?"smash":"combo",step:0,cycle:0,locked:{x:1,y:0},target:at(pos),hit:[],weak:0,overload:false,marks:[],
 ...(kind==="alice"?{shield:{durability:maxHp*.46,max:maxHp*.46,absorbed:0,broken:false}}:{})};
}
const duration=(s:State)=>s.overload?.48:.86;
const chargeLen=(move:Move)=>move==="charge"?510:move==="flash"?350:195;
export function cavernTell(s:State):Notice[]{
 if(s.mode!=="tell")return [];
 const {skill,clock,pos,target,r}=s;
 const n=s.locked;
 if(skill==="smash"&&s.step>0)
  return Array.from({length:s.overload?12:8},(_,i)=>({kind:"circle" as const,at:shifted(pos,axis(i*2*Math.PI/(s.overload?12:8)),120+s.step*54),r:31,time:clock}));
 if(skill==="flash"&&s.marks.length)return s.marks.map(at=>({kind:"circle",at,r:48,time:clock}));
 if(skill==="charge"||skill==="bash"||skill==="flash")return [{kind:"capsule",at:pos,end:shifted(pos,n,chargeLen(skill)),r,time:clock}];
 if(skill==="throw"||skill==="wall")return [{kind:"circle",at:target,r:skill==="wall"?44:92,time:clock}];
 if(skill==="guard")return [{kind:"shield",at:pos,r:r+16,time:clock},{kind:"capsule",at:pos,end:shifted(pos,n,420),r:18,time:clock}];
 if(skill==="combo")return [{kind:s.step===2?"capsule":"fan",at:pos,end:shifted(pos,n,s.step===2?218:132),r:s.step===2?29:132,time:clock}];
 return [{kind:"circle",at:pos,r:skill==="smash"?158:104,time:clock}];
}
export function cavernStep(s:State,arena:Arena,dt:number,walkRatio=1):Event[]{
 const events:Event[]=[];
 if(!Number.isFinite(dt)||dt<=0||s.hp<=0)return events;
 s.weak=Math.max(0,s.weak-dt);
 if(s.kind==="titan")s.overload=s.hp<s.maxHp*.4;
 if(s.shield?.broken&&!s.overload){s.overload=true;s.mode="stun";s.clock=.9;events.push({type:"shieldBreak"});}
 const angle=Math.atan2(arena.player.y-s.pos.y,arena.player.x-s.pos.x);
 const steer=(rate:number)=>{
  const diff=Math.atan2(Math.sin(angle-s.facing),Math.cos(angle-s.facing));
  s.facing+=Math.max(-rate*dt,Math.min(rate*dt,diff));
 };
 const victims=[arena.player,...arena.mobs];
 const hit=(v:Actor,damage:number,force:number,n=s.locked)=>{
  if(s.hit.includes(v.id))return;
  s.hit.push(v.id);events.push({type:"hit",target:v.id,damage,push:{x:n.x*force,y:n.y*force}});
 };
 const circle=(p:Vec,r:number,damage:number,force=0)=>{
  for(const v of victims)if(dist(v,p)<r+v.r)hit(v,damage,force,axis(Math.atan2(v.y-p.y,v.x-p.x)));
 };
 s.clock-=dt;
 if(s.mode==="stun"){if(s.clock<=0){s.mode="ready";s.clock=.45;}return events;}
 if(s.mode==="ready"){
  steer(s.kind==="titan"?1.15:2.7);
  const speed=s.kind==="titan"?(s.overload?78:48):(s.overload?115:76);
  if(dist(s.pos,arena.player)>s.r+42){
   const next=shifted(s.pos,axis(s.facing),speed*dt*walkRatio);
   if(!cavernSweep(s.pos,next,s.r,arena.obstacles).length)s.pos=next;
   if(s.kind==="titan")for(const mob of arena.mobs)if(dist(mob,s.pos)<mob.r+s.r)events.push({type:"hit",target:mob.id,damage:0,push:{x:Math.cos(s.facing)*24,y:Math.sin(s.facing)*24}});
  }
  if(s.clock>0)return events;
  const seq:Move[]=s.kind==="titan"?["smash","charge","throw"]:s.overload?["combo","dance","flash"]:["bash","combo","guard","wall"];
  s.skill=seq[s.cycle++%seq.length];s.step=0;s.marks=[];s.mode="tell";s.clock=duration(s);s.locked=axis(s.facing);s.hit=[];
  s.target={x:arena.player.x+(arena.player.vx??0)*.5,y:arena.player.y+(arena.player.vy??0)*.5};
  if(s.skill==="guard"&&s.shield)s.shield.absorbed=0;
  return events;
 }
 if(s.mode==="tell"){
  if(s.skill==="charge"&&s.clock>.2){steer(.8);s.locked=axis(s.facing);}
  if(s.skill==="combo"&&s.step<2&&s.clock>.16){steer(1.6);s.locked=axis(s.facing+(s.step===0?-.28:.28));}
  if(s.clock>0)return events;
  s.mode="strike";
  if(s.skill==="charge"||s.skill==="bash"||(s.skill==="flash"&&!s.marks.length))s.clock=chargeLen(s.skill);
  else s.clock=0;
  return events;
 }
 const complete=()=>{s.mode="ready";s.clock=.8;};
 if(s.skill==="flash"&&s.clock<=0&&s.marks.length){for(const mark of s.marks)circle(mark,48,23);s.marks=[];complete();return events;}
 if(s.skill==="charge"||s.skill==="bash"||s.skill==="flash"){
  // Use the same locked direction for the telegraph and every swept displacement.
  const amount=Math.min(s.clock,(s.skill==="charge"?760:640)*dt);
  const end=shifted(s.pos,s.locked,amount),all=cavernSweep(s.pos,end,s.r,arena.obstacles);
  const block=all.find(h=>s.skill!=="charge"||h.obstacle.type!=="crystal");
  const t=block?.t??1;
  const last=shifted(s.pos,s.locked,amount*t);
  for(const {obstacle,t:when} of all)if((when<t||!block&&when<=t)&&obstacle.type==="crystal"&&!s.hit.includes(-obstacle.id)){
   s.hit.push(-obstacle.id);events.push({type:"crystal",id:obstacle.id});
  }
  const objects=victims.map(v=>({...v,type:"rock" as const}));
  for(const contact of cavernSweep(s.pos,last,s.r,objects)){
   const v=victims.find(v=>v.id===contact.obstacle.id)!;
   hit(v,s.skill==="bash"?20:32,86);
  }
  if(s.skill==="flash"){
    const progress=350-s.clock, next=progress+amount*t;
    for(let mark=Math.ceil((progress+.0001)/57)*57;mark<=next;mark+=57)s.marks.push(shifted(s.pos,s.locked,mark-progress));
  }
  s.pos=last;
  if(s.skill==="flash"&&s.marks.length&&(block||s.clock<=amount)){s.mode="tell";s.clock=.58;s.hit=[];return events;}
  if(block){if(block.obstacle.type==="temporary")events.push({type:"temporaryBreak",id:block.obstacle.id});
   if(s.kind==="titan"){s.mode="stun";s.clock=1.5;s.weak=2.65;events.push({type:"stunned"});}else complete();
  }else{
   s.clock-=amount;
   if(s.clock<=0){
    if(s.skill==="charge"&&s.overload&&s.step++===0){s.mode="tell";s.clock=.48;s.hit=[];}
    else complete();
   }
  }
  return events;
 }
 if(s.skill==="smash"){
  if(s.step===0){circle(s.pos,158,39,44);
   for(const o of arena.obstacles)if(o.type==="crystal"&&dist(o,s.pos)<158+o.r)events.push({type:"crystal",id:o.id});}
  else {
   const count=s.overload?12:8;
   for(let i=0;i<count;i++)circle(shifted(s.pos,axis(i*Math.PI*2/count),120+s.step*54),31,27);
  }
  s.step++;
  if(s.step<=3){s.mode="tell";s.clock=.25;s.hit=[];}else complete();
 }else if(s.skill==="throw"){circle(s.target,92,31,50);if(arena.obstacles.filter(o=>o.type==="temporary").length<4)events.push({type:"temporaryRock",at:s.target,r:41,ttl:16});complete();}
 else if(s.skill==="wall"){events.push({type:"shieldWall",at:s.target,r:44,ttl:8});complete();}
 else if(s.skill==="guard"){
  const end=shifted(s.pos,s.locked,420);if(cavernSweep(s.pos,end,18,[{...arena.player,type:"rock"}]).length)hit(arena.player,22+Math.min(32,(s.shield?.absorbed??0)*.11),42);
  complete();
 }else if(s.skill==="combo"){
  const len=s.step===2?218:132;
  const aim=Math.atan2(s.locked.y,s.locked.x),actual=Math.atan2(arena.player.y-s.pos.y,arena.player.x-s.pos.x);
  const inside=s.step===2?cavernSweep(s.pos,shifted(s.pos,s.locked,len),29,[{...arena.player,type:"rock"}]).length>0:
   dist(arena.player,s.pos)<=len+arena.player.r&&Math.cos(actual-aim)>=Math.cos(Math.PI/3);
  if(inside)hit(arena.player,(s.step===2?34:17)*(s.overload?1.2:1),s.step===2?45:12);
  if(++s.step<=2){s.mode="tell";s.clock=s.step===2?.57:.31;s.locked=axis(s.facing);s.hit=[];}else complete();
 }else if(s.skill==="dance"){
  steer(2.8);
  const next=shifted(s.pos,axis(s.facing),30);
  if(!cavernSweep(s.pos,next,s.r,arena.obstacles).length)s.pos=next;
  circle(s.pos,104,13,14);
  if(++s.step<4){s.mode="tell";s.clock=.29;s.hit=[];}else complete();
 }
 return events;
}
