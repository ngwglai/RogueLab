import type {Vec} from "./types";
type Sweet="green"|"gold"|"pink"|"blue"|"purple"|"gray"|"poison"|"bomb";
export type GardenNotice={shape:"circle"|"fan"|"path"|"blink";at:Vec;r:number;aim?:Vec;eta:number;key:string};
type Drop={id:number;p:Vec;kind:Sweet;ttl:number;reversing?:boolean};
type Roller={p:Vec;v:Vec;ttl:number;bounces:number;hit:number[]};
type Pool={p:Vec;ttl:number;r:number};
type Food={id:number;type:"piece"|"split";p:Vec;hp:number;max:number;ttl:number;returnAt:number};
export interface GardenActor extends Vec {id:number;r:number;hp:number;maxHp:number;vx?:number;vy?:number;elite?:boolean;boss?:boolean;coins?:number;xp?:number}
export interface GardenArena {hosted?:boolean;walkRatio?:number;player:GardenActor;normal:readonly GardenActor[]; sweets?:readonly {id:number;p:Vec;sweet:Sweet}[]; rocks:readonly (Vec&{r:number})[];size:number}
export type GardenEvent={kind:"damage";target:number;amount:number}|{kind:"push";target:number;delta:Vec}|
 {kind:"sweet";target:number;sweet:Sweet;duration:number}|{kind:"slow";target:number;duration:number;factor:number}|
 {kind:"consume";target:number}|{kind:"consume-sweet";target:number}|{kind:"reward";coins:number;xp:number}|{kind:"inertia";target:number;duration:number}|
 {kind:"phase";phase:"feast"|"stuffed"};
type MimiMove="rain"|"roll"|"caramel"|"reverse"|"feast";
type PuddingMove="vacuum"|"leap"|"cream"|"split"|"stuffed";
interface Base {p:Vec;hp:number;maxHp:number;r:number;cool:number;turn:number;dir:Vec;serial:number}
export interface Mimi extends Base {
 kind:"mimi"; move?:MimiMove; timer:number; dots:Vec[]; drops:Drop[]; rolls:Roller[]; pools:Pool[];
 consumed:number; feastUsed:boolean; speedUntil:number; hasteUntil:number; slowUntil:number; weakUntil:number; poisonUntil:number;
}
export interface Pudding extends Base {
 kind:"pudding"; move?:PuddingMove; timer:number; stage:"tell"|"active"; target:Vec;
 fullness:number; jumpLeft:number; food:Food[]; swallowed:number[]; sweetsEaten:number[]; trails:Pool[]; purse:{coins:number;xp:number}; pulses:number;
}
export type GardenBoss=Mimi|Pudding;
const config={drops:24, rolls:3, pools:5, food:12, swallowed:256};
const all:Sweet[]=["green","gold","pink","blue","purple","gray"];
const opposite:Record<Sweet,Sweet>={green:"purple",purple:"green",gold:"gray",gray:"gold",pink:"poison",blue:"bomb",poison:"poison",bomb:"bomb"};
const dist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const toward=(a:Vec,b:Vec):Vec=>{const d=dist(a,b)||1;return{x:(b.x-a.x)/d,y:(b.y-a.y)/d};};
const along=(p:Vec,n:Vec,m:number):Vec=>({x:p.x+n.x*m,y:p.y+n.y*m});
const copy=(p:Vec):Vec=>({x:p.x,y:p.y});
const unitAngle=(a:number):Vec=>({x:Math.cos(a),y:Math.sin(a)});
const clip=(p:Vec,r:number,a:GardenArena)=>({x:Math.max(r,Math.min(a.size-r,p.x)),y:Math.max(r,Math.min(a.size-r,p.y))});
const insideFan=(o:Vec,n:Vec,p:Vec,r:number,half=.63)=>{
 const d=dist(o,p),v=toward(o,p);return d<=r&&(d<1e-7||n.x*v.x+n.y*v.y>=Math.cos(half));
};
function move(p:Vec,n:Vec,m:number,r:number,a:GardenArena){
 const total=Math.max(1,Math.ceil(Math.abs(m)/Math.max(4,r*.4)));const out=copy(p);
 for(let i=0;i<total;i++){
  const destination=clip(along(out,n,m/total),r,a);
  if(a.rocks.some(o=>dist(o,destination)<o.r+r))break;
  out.x=destination.x;out.y=destination.y;
 }return out;
}
export function newGardenBoss(kind:"mimi"|"pudding",p:Vec,hp:number):GardenBoss{
 const obj={p:copy(p),hp,maxHp:hp,r:kind==="mimi"?38:42,cool:.7,turn:0,dir:{x:1,y:0},serial:1};
 return kind==="mimi"?{...obj,kind,timer:0,dots:[],drops:[],rolls:[],pools:[],consumed:0,feastUsed:false,
 speedUntil:0,hasteUntil:0,slowUntil:0,weakUntil:0,poisonUntil:0}:
 {...obj,kind,timer:0,stage:"tell",target:copy(p),fullness:0,jumpLeft:0,food:[],swallowed:[],sweetsEaten:[],trails:[],purse:{coins:0,xp:0},pulses:0};
}
export function puddingSize(fullness:number){
 return fullness<25?{r:34,speed:120,damage:1,jumps:2}:fullness<50?{r:43,speed:90,damage:1.07,jumps:1}:
  fullness<75?{r:55,speed:64,damage:1.28,jumps:1}:{r:fullness>=100?72:66,speed:fullness>=100?0:43,damage:1.55,jumps:1};
}
export function settlePudding(s:Pudding):GardenEvent[]{
 const r=s.purse;if(!r.coins&&!r.xp)return [];
 s.purse={coins:0,xp:0};return [{kind:"reward",coins:r.coins,xp:r.xp}];
}
export function damageGardenFood(s:Pudding,id:number,damage:number){
 const x=s.food.find(o=>o.id===id);
 if(!x||!Number.isFinite(damage)||damage<=0)return false;
 x.hp-=damage;if(x.hp<=0)s.food=s.food.filter(o=>o!==x);return true;
}
function drop(s:Mimi,p:Vec,kind:Sweet){if(s.drops.length<config.drops)s.drops.push({id:s.serial++,p:copy(p),kind,ttl:14});}
const validSweet=(k:Sweet)=>["green","gold","pink","blue"].includes(k);
function bossSweet(s:Mimi,k:Sweet){
 if(k==="green")s.speedUntil=5;
 if(k==="gold")s.hasteUntil=5;
 if(k==="pink")s.hp=Math.min(s.maxHp,s.hp+s.maxHp*.055);
 if(k==="blue")s.cool=Math.max(.2,s.cool-1.25);
 if(k==="purple")s.slowUntil=4;
 if(k==="gray")s.weakUntil=4;
 if(k==="poison")s.poisonUntil=3;
 if(k==="bomb")s.hp=Math.max(0,s.hp-s.maxHp*.045);
}
function mimiStep(s:Mimi,a:GardenArena,dt:number,out:GardenEvent[]){
 const p=a.player,n=toward(s.p,p), d=(id:number,base:number)=>out.push({kind:"damage",target:id,amount:base*(s.weakUntil>0?.72:1)});
 for(const k of ["speedUntil","hasteUntil","slowUntil","weakUntil","poisonUntil"] as const)s[k]=Math.max(0,s[k]-dt);
 if(s.poisonUntil>0)s.hp=Math.max(0,s.hp-s.maxHp*.015*dt);
 if(s.hp<=0)return;
 if(!s.feastUsed&&s.hp<s.maxHp*.4){for(const x of s.drops)delete x.reversing;s.feastUsed=true;s.move="feast";s.timer=2.3;s.consumed=0;out.push({kind:"phase",phase:"feast"});}
 s.drops=s.drops.filter(x=>x.ttl>0);
 for(const x of s.drops){
  x.ttl-=dt;
  if(s.move==="feast")x.p=along(x.p,toward(x.p,s.p),Math.min(dist(x.p,s.p),185*dt));
  if(dist(x.p,p)<p.r+14){
   x.ttl=0;out.push({kind:"sweet",target:p.id,sweet:x.kind,duration:5});
  }else if(dist(x.p,s.p)<s.r+11&&(validSweet(x.kind)||s.move==="feast")){
   x.ttl=0;bossSweet(s,x.kind);if(s.move==="feast")s.consumed++;
  }
 }
 for(const x of s.pools){x.ttl-=dt;if(x.ttl<=0)continue;for(const e of [p,...a.normal])
  if(e.hp>0&&dist(x.p,e)<x.r+e.r)out.push({kind:"slow",target:e.id,duration:.32,factor:.62});}
 s.pools=s.pools.filter(x=>x.ttl>0);
 for(const x of s.rolls){
  x.ttl-=dt;
  const m=Math.hypot(x.v.x,x.v.y), steps=Math.max(1,Math.ceil(m*dt/12));
  for(let i=0;i<steps&&x.ttl>0;i++){
   const y=along(x.p,x.v,dt/steps),hit=a.rocks.find(o=>dist(y,o)<o.r+17);
   if(hit||Math.min(y.x,y.y,a.size-y.x,a.size-y.y)<17){
    const normal=hit?toward(hit,x.p): Math.min(y.x,a.size-y.x)<17?{x:1,y:0}:{x:0,y:1};
    const dot=2*(x.v.x*normal.x+x.v.y*normal.y);
    x.v={x:(x.v.x-dot*normal.x)*1.18,y:(x.v.y-dot*normal.y)*1.18};
    if(++x.bounces>=4)x.ttl=0;
   }else x.p=y;
   if(!x.hit.includes(p.id)&&dist(p,x.p)<p.r+17){d(p.id,18);x.hit.push(p.id);}
  }
  if(x.ttl<=0&&((s.serial+x.bounces)%3!==0))drop(s,x.p,all[s.serial%all.length]);
 }
 s.rolls=s.rolls.filter(x=>x.ttl>0);
 if(s.move){
  s.timer-=dt;if(s.timer>0)return;
  if(s.move==="rain")for(const [i,x] of s.dots.entries()){
   if(dist(p,x)<52+p.r)d(p.id,16);
   if((i+s.turn)%3!==0)drop(s,x,all[(s.turn+i)%all.length]);
  }
  if(s.move==="roll"&&s.rolls.length<config.rolls)s.rolls.push({p:copy(s.p),v:{x:s.dir.x*175,y:s.dir.y*175},ttl:5,bounces:0,hit:[]});
  if(s.move==="caramel"&&s.pools.length<config.pools)s.pools.push({p:copy(s.dots[0]??p),ttl:9,r:72});
  if(s.move==="reverse")for(const x of s.drops)if(x.reversing){x.kind=opposite[x.kind];delete x.reversing;}
  if(s.move==="feast"&&dist(p,s.p)<155+p.r)d(p.id,21+Math.min(44,s.consumed*4));
  delete s.move;s.cool=s.hasteUntil>0?1.6:2.5;
  return;
 }
 s.cool-=dt;
 const best=s.drops.filter(x=>x.ttl>0&&validSweet(x.kind)).sort((x,y)=>dist(x.p,s.p)-dist(y.p,s.p))[0];
 if(best||dist(p,s.p)>210)s.p=move(s.p,best?toward(s.p,best.p):n,54*dt*(a.walkRatio??1)*(s.speedUntil>0?1.4:1)*(s.slowUntil>0?.62:1),s.r,a);
 if(s.cool>0)return;
 s.move=(["rain","roll","caramel","reverse"] as const)[s.turn++%4];s.timer=s.move==="reverse"?.88:.74;s.dir=n;
 const placement=(i:number)=>clip(along(p,unitAngle(i*1.9+s.turn),i*39),35,a);
 s.dots=s.move==="rain"?Array.from({length:7},(_,i)=>placement(i)):[placement(0)];
 if(s.move==="reverse")for(const x of s.drops)if(x.ttl>0)x.reversing=true;
}
function puddingStep(s:Pudding,a:GardenArena,dt:number,out:GardenEvent[]){
 const p=a.player, n=toward(s.p,p), cfg=puddingSize(s.fullness);
 s.r=cfg.r;
 for(const x of s.trails){x.ttl-=dt;if(x.ttl>0&&dist(x.p,p)<x.r+p.r)out.push({kind:"inertia",target:p.id,duration:.32});}
 s.trails=s.trails.filter(x=>x.ttl>0);
 const leapPoint=()=>{
   const goal=clip(along(p,{x:p.vx??0,y:p.vy??0},.28),s.r,a);
   return move(s.p,toward(s.p,goal),dist(s.p,goal),s.r,a);
 };
 const damage=(m:number)=>out.push({kind:"damage",target:p.id,amount:m*cfg.damage});
 const push=(e:GardenActor,d:Vec,m:number)=>out.push({kind:"push",target:e.id,delta:{x:d.x*m,y:d.y*m}});
 const item=(at:Vec,type:Food["type"])=>{
   if(a.hosted&&a.rocks.some(r=>dist(at,r)<r.r+12))return;
  if(s.food.length<config.food)s.food.push({id:s.serial++,p:copy(at),type,hp:type==="piece"?36:75,max:type==="piece"?36:75,ttl:8,returnAt:type==="split"?3:0});
 };
 for(const x of s.food){
  x.ttl-=dt;x.returnAt-=dt;
  if(x.ttl<=0||x.hp<=0)continue;
  if(x.type==="split")x.p=move(x.p,toward(x.p,x.returnAt<=0?s.p:p),dt*87,12,a);
  if(x.type==="split"&&x.returnAt>0&&dist(x.p,p)<p.r+12)damage(7*dt);
  if((x.type==="piece"||x.returnAt<=0)&&dist(x.p,s.p)<s.r+12){
   x.ttl=0;s.fullness=Math.min(100,s.fullness+(x.type==="piece"?5:11));
   if(x.type==="split")s.hp=Math.min(s.maxHp,s.hp+s.maxHp*.012);
  }
 }
 s.food=s.food.filter(x=>x.ttl>0&&x.hp>0);
 const stuff=()=>{
   if(s.fullness<100||s.move==="stuffed")return false;
   s.move="stuffed";s.stage="tell";s.timer=2.25;out.push({kind:"phase",phase:"stuffed"});return true;
 };
 stuff();
 if(s.move){
  s.timer-=dt;
  if(s.move==="stuffed"){
   if(s.timer<=0){if(dist(s.p,p)<175+p.r)damage(38);
    out.push(...settlePudding(s));s.fullness=58;delete s.move;s.cool=1.25;}
   return;
  }
  if(s.stage==="tell"){
    if(s.timer>0)return;
    if(s.move==="leap"){
      const span=dist(s.p,s.target);
      s.p=move(s.p,toward(s.p,s.target),span,s.r,a);
      if(dist(s.p,p)<s.r+43+p.r)damage(29);
      for(let i=0;i<3;i++)item(along(s.p,unitAngle(i*2.1+s.turn),s.r+20),"piece");
      if(--s.jumpLeft>0){s.target=leapPoint();s.timer=.56;return;}
    }
    if(s.move==="split"){s.fullness=Math.max(0,s.fullness-21);
      for(let i=0;i<3;i++)item(along(s.p,unitAngle(i*2.1),s.r+22),"split");}
    if(s.move==="vacuum"||s.move==="cream"){s.stage="active";s.timer=s.move==="vacuum"?1.65:1.35;s.pulses=0;
      if(s.move==="cream")s.fullness=Math.max(0,s.fullness-20);
      return;}
  }else if(s.move==="vacuum"){
    const width=260+s.r;
    for(const candy of a.sweets??[])if(!s.sweetsEaten.includes(candy.id)&&s.sweetsEaten.length<config.swallowed&&insideFan(s.p,s.dir,candy.p,width)){
      if(dist(candy.p,s.p)<=s.r+38){s.sweetsEaten.push(candy.id);s.fullness=Math.min(100,s.fullness+8);out.push({kind:"consume-sweet",target:candy.id});}
    }
    for(const x of [p,...a.normal])if(x.hp>0&&!x.boss&&insideFan(s.p,s.dir,x,width)){
      if(x.id===p.id){
       if(dist(x,s.p)<s.r+23&&s.pulses===0){damage(25);push(x,s.dir,116);s.pulses=1;}
       else if(s.pulses===0)push(x,toward(x,s.p),152*dt);
      }else if(!x.elite&&!s.swallowed.includes(x.id)&&s.swallowed.length<config.swallowed){
       if(dist(x,s.p)<s.r+28){
        s.swallowed.push(x.id);s.purse.coins+=x.coins??0;s.purse.xp+=x.xp??0;s.fullness=Math.min(100,s.fullness+13);
        out.push({kind:"consume",target:x.id});
       }else push(x,toward(x,s.p),195*dt);
      }
    }
    if(stuff()||s.timer>0)return;
  }else if(s.move==="cream"){
    const previous=Math.atan2(s.dir.y,s.dir.x),aim=Math.atan2(n.y,n.x);
    const delta=Math.atan2(Math.sin(aim-previous),Math.cos(aim-previous));
    s.dir=unitAngle(previous+Math.max(-dt*.66,Math.min(dt*.66,delta)));
    const trail=clip(along(s.p,s.dir,s.r+88),27,a);
    if(s.trails.length<6&&s.trails.every(x=>dist(x.p,trail)>35))s.trails.push({p:trail,r:38,ttl:3.2});
    if(insideFan(s.p,s.dir,p,226+s.r,.48)){
      out.push({kind:"inertia",target:p.id,duration:.34});
      const pulse=Math.floor((1.35-s.timer)/.28);
      if(s.pulses<=pulse){damage(10);s.pulses=pulse+1;}
    }
    if(s.timer>0)return;
  }
  delete s.move;s.cool=2.25;return;
 }
 s.p=move(s.p,n,cfg.speed*dt*(a.walkRatio??1),s.r,a);s.cool-=dt;if(s.cool>0)return;
 s.move=(["vacuum","leap","cream","split"] as const)[s.turn++%4];
 if(s.fullness<20&&(s.move==="cream"||s.move==="split"))s.move="leap";
 s.stage="tell";s.timer=.72;s.dir=n;s.jumpLeft=cfg.jumps;
 s.target=leapPoint();
}
export function stepGarden(s:GardenBoss,a:GardenArena,dt:number):GardenEvent[]{
 if(!Number.isFinite(dt)||dt<=0)return [];
 if(s.hp<=0)return s.kind==="pudding"?settlePudding(s):[];
 const out:GardenEvent[]=[];
 for(let remaining=Math.min(dt,.25);remaining>1e-8;){const step=Math.min(.025,remaining);remaining-=step;
  if(s.kind==="mimi")mimiStep(s,a,step,out);else puddingStep(s,a,step,out);
  if(s.hp<=0)break;
 }
 return out;
}
export function gardenNotices(s:GardenBoss):GardenNotice[]{
 if(!s.move)return [];
 if(s.kind==="mimi"){
   if(s.move==="reverse")return s.drops.filter(x=>x.reversing&&x.ttl>0).map(x=>({shape:"blink",at:x.p,r:19,eta:s.timer,key:"reverse"}));
   if(s.move==="feast")return [{shape:"circle",at:s.p,eta:s.timer,r:155,key:"feast"}];
   if(s.move==="roll")return [{shape:"path",at:s.p,aim:s.dir,r:17,eta:s.timer,key:"roll"}];
   return s.dots.map(at=>({shape:"circle",at,r:s.move==="rain"?52:72,eta:s.timer,key:s.move!}));
 }
 if(s.move==="vacuum"||s.move==="cream")return [{shape:"fan",at:s.p,aim:s.dir,eta:s.timer,r:(s.move==="vacuum"?260:226)+s.r,key:s.move}];
 return [{shape:"circle",at:s.move==="leap"?s.target:s.p,eta:s.timer,r:s.move==="stuffed"?175:s.r+43,key:s.move}];
}

/** Candidate data only. Public storage must reject these sidecars until explicitly integrated. */
export function validGardenBoss(s:GardenBoss,size:number){
 const point=(p:Vec)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=size&&p.y<=size;
 const validId=(id:number)=>Number.isSafeInteger(id)&&id>0;
 const bounded=(x:number,min:number,max:number)=>Number.isFinite(x)&&x>=min&&x<=max;
 if(!s||!point(s.p)||![s.dir?.x,s.dir?.y].every(Number.isFinite)||!validId(s.serial)||
   !Number.isSafeInteger(s.turn)||s.turn<0||!Number.isFinite(s.cool)||!bounded(s.hp,0,s.maxHp)||
   !bounded(s.maxHp,1,1e12)||!bounded(s.r,1,90)||!bounded(s.timer,-.3,3))return false;
 if(s.kind==="mimi")return (s.move===undefined||["rain","roll","caramel","reverse","feast"].includes(s.move))&&
  typeof s.feastUsed==="boolean"&&Number.isSafeInteger(s.consumed)&&s.consumed>=0&&
  Array.isArray(s.drops)&&s.drops.length<=config.drops&&s.drops.every(x=>validId(x.id)&&point(x.p)&&Object.hasOwn(opposite,x.kind)&&bounded(x.ttl,-.3,14))&&
  new Set(s.drops.map(x=>x.id)).size===s.drops.length&&Array.isArray(s.dots)&&s.dots.length<=7&&s.dots.every(point)&&
  Array.isArray(s.pools)&&s.pools.length<=config.pools&&s.pools.every(x=>point(x.p)&&bounded(x.ttl,-.3,9)&&bounded(x.r,1,80))&&
  Array.isArray(s.rolls)&&s.rolls.length<=config.rolls&&s.rolls.every(x=>point(x.p)&&[x.v?.x,x.v?.y].every(Number.isFinite)&&
   bounded(x.ttl,0,5)&&Number.isSafeInteger(x.bounces)&&x.bounces>=0&&x.bounces<4&&Array.isArray(x.hit)&&x.hit.length<=1&&x.hit.every(id=>id===0))&&
  [s.speedUntil,s.hasteUntil,s.slowUntil,s.weakUntil,s.poisonUntil].every(x=>bounded(x,0,5));
 return s.kind==="pudding"&&(s.move===undefined||["vacuum","leap","cream","split","stuffed"].includes(s.move))&&
  ["tell","active"].includes(s.stage)&&point(s.target)&&bounded(s.fullness,0,100)&&
  Number.isInteger(s.jumpLeft)&&bounded(s.jumpLeft,0,2)&&Number.isInteger(s.pulses)&&bounded(s.pulses,0,7)&&
  Array.isArray(s.food)&&s.food.length<=config.food&&s.food.every(x=>validId(x.id)&&point(x.p)&&["piece","split"].includes(x.type)&&
   bounded(x.hp,0,x.max)&&bounded(x.max,1,75)&&bounded(x.ttl,0,8)&&bounded(x.returnAt,-8,3))&&
  new Set(s.food.map(x=>x.id)).size===s.food.length&&
  Array.isArray(s.swallowed)&&s.swallowed.length<=config.swallowed&&s.swallowed.every(validId)&&new Set(s.swallowed).size===s.swallowed.length&&
  Array.isArray(s.sweetsEaten)&&s.sweetsEaten.length<=config.swallowed&&s.sweetsEaten.every(validId)&&new Set(s.sweetsEaten).size===s.sweetsEaten.length&&
  Array.isArray(s.trails)&&s.trails.length<=6&&s.trails.every(x=>point(x.p)&&bounded(x.ttl,0,3.2)&&bounded(x.r,1,50))&&
  !!s.purse&&[s.purse.coins,s.purse.xp].every(x=>bounded(x,0,1e12));
}
