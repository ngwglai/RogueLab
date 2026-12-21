import type {Vec} from "./types";
import type {GardenArena} from "./gardenEncounters";
export type PuppetRole="knight"|"archer"|"dancer"|"doctor"|"bear";
export interface Puppet{ id:number;role:PuppetRole;p:Vec;hp:number;max:number;timer:number;severed:boolean;fuse:number }
interface Workshop {id:number;p:Vec;hp:number;ttl:number;timer:number}
export interface Aili extends Vec {id:number;hp:number;maxHp:number;serial:number;puppets:Puppet[];shops:Workshop[];control?:number;
 possess?:number;soul?:{to:number;progress:number};link?:{to:number;ttl:number};weak:number;
 phase:0|1|2;mode:"free"|"tell"|"finale";clock:number;turn:number;aim:Vec;}
export type PuppetEvent={kind:"puppetAttack";id:number;role:PuppetRole;from:Vec;to:Vec;enhanced:boolean}|
 {kind:"repair";id:number;amount:number}|{kind:"damage";id:number;amount:number}|
 {kind:"soul";host?:number}|{kind:"pull";id:number;delta:Vec}|{kind:"finale";ids:number[]}|
 {kind:"spawn";id:number;object:"puppet"|"workshop"};
const roles=["knight","archer","dancer","doctor","bear"] as const;
const dist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const heading=(a:Vec,b:Vec)=>{const d=dist(a,b)||1;return{x:(b.x-a.x)/d,y:(b.y-a.y)/d};};
export function newAili(id:number,p:Vec,hp:number):Aili{
 return {x:p.x,y:p.y,id,hp,maxHp:hp,serial:1,puppets:[],shops:[],weak:0,phase:0,mode:"free",clock:.85,turn:0,aim:{x:p.x,y:p.y}};
}
const existing=(s:Aili,id:number|undefined)=>s.puppets.find(x=>x.id===id&&x.hp>0);
export function damageAili(s:Aili,raw:number,target?:number){
 if(!Number.isFinite(raw)||raw<=0)return false;
 if(target===undefined){if(existing(s,s.possess))return false;s.hp=Math.max(0,s.hp-raw*(s.weak>0?1.35:1));return true;}
 const host=existing(s,target),shop=s.shops.find(x=>x.id===target);
 if(host){host.hp-=raw;if(s.possess===target)s.hp=Math.max(0,s.hp-raw);}
 else if(shop)shop.hp-=raw;
 return !!host||!!shop;
}
function spawn(s:Aili,p:Vec,out:PuppetEvent[]){
 if(s.puppets.length>=8)return;
 const role=roles[(s.serial-1)%roles.length],id=s.serial++;
 const max=role==="knight"?150:role==="bear"?135:95;
 s.puppets.push({id,role,p:{...p},max,hp:max,timer:1.2,severed:false,fuse:0});
 out.push({kind:"spawn",id,object:"puppet"});
}
function attack(s:Aili,x:Puppet,to:Vec,enhanced:boolean,out:PuppetEvent[]){
 if(x.severed)return;
 if(x.role==="doctor"){
  const damaged=s.puppets.filter(p=>p.hp>0&&!p.severed&&p.hp<p.max&&dist(x.p,p.p)<190)
    .sort((a,b)=>a.hp/a.max-b.hp/b.max);
  for(const p of damaged.slice(0,enhanced?8:1)){
    const amount=Math.min(p.max-p.hp,enhanced?22:17);p.hp+=amount;out.push({kind:"repair",id:p.id,amount});
  }
 }else out.push({kind:"puppetAttack",id:x.id,role:x.role,enhanced,from:{...x.p},to:{...to}});
}
export function stepAili(s:Aili,a:GardenArena,dt:number):PuppetEvent[]{
 const out:PuppetEvent[]=[];
 if(!Number.isFinite(dt)||dt<=0)return out;
 const t=Math.min(.1,dt), p=a.player;
 if(s.hp<=0){s.puppets=[];s.shops=[];delete s.link;delete s.possess;delete s.soul;return out;}
 s.weak=Math.max(0,s.weak-t);
 s.puppets=s.puppets.filter(x=>x.hp>0);
 s.shops=s.shops.filter(x=>x.hp>0&&x.ttl>0);
 if(s.possess!==undefined&&!existing(s,s.possess)){
  delete s.possess;s.weak=2.6;out.push({kind:"soul"});
 }
 if(s.link){
  const linked=existing(s,s.link.to);
  s.link.ttl-=t;
  if(!linked||s.link.ttl<=0)delete s.link;
  else {const d=dist(linked.p,p);if(d>175){
   const n=heading(p,linked.p),length=Math.min((d-175)*.24,210*t);out.push({kind:"pull",id:p.id,delta:{x:n.x*length,y:n.y*length}});
  }}
 }
 if(s.soul){
  const host=existing(s,s.soul.to);
  if(!host)delete s.soul;
  else if((s.soul.progress+=t)>=.88){s.possess=host.id;delete s.soul;out.push({kind:"soul",host:host.id});}
 }
 if(s.hp<s.maxHp*.2&&s.phase<2){
  delete s.soul;delete s.possess;s.phase=2;s.mode="finale";s.clock=1.05;
  out.push({kind:"finale",ids:s.puppets.filter(x=>x.hp>0&&!x.severed).map(x=>x.id)});
 }else if(s.hp<s.maxHp*.5&&s.phase===0)s.phase=1;
 for(const shop of s.shops){
  shop.ttl-=t;shop.timer-=t;
  if(s.mode!=="finale"&&shop.ttl>0&&shop.timer<=0){spawn(s,shop.p,out);shop.timer=2.7;}
 }
 for(const x of s.puppets){
  if(x.severed){
   const n=heading(x.p,p),q={x:x.p.x+n.x*132*t,y:x.p.y+n.y*132*t};
   if(!a.hosted||!a.rocks.some(r=>dist(r,q)<r.r+15))x.p=q;
   x.fuse-=t;
   if(x.fuse<=0||dist(x.p,p)<25){
    if(dist(x.p,p)<87)out.push({kind:"damage",id:p.id,amount:23});x.hp=0;
   }continue;
  }
  const enhanced=x.id===s.control||x.id===s.possess;
  const range=x.role==="archer"?250:x.role==="doctor"?165:90;
  if(dist(x.p,p)>range){
   const n=heading(x.p,p),speed=(enhanced?92:64)*t;
   const to={x:x.p.x+n.x*speed,y:x.p.y+n.y*speed};
   if(!a.rocks.some(r=>dist(r,to)<r.r+15))x.p=to;
  }
  if((x.timer-=t)<=0){attack(s,x,p,enhanced,out);x.timer=enhanced?1.45:2.45;}
 }
 s.clock-=t;if(s.clock>0)return out;
 if(s.mode==="finale"){
  for(const x of s.puppets)if(x.hp>0&&!x.severed)attack(s,x,p,true,out);
  s.mode="free";s.clock=2.5;return out;
 }
 if(s.mode==="free"){s.mode="tell";s.clock=.78;s.aim={x:p.x,y:p.y};return out;}
 const healthy=s.puppets.filter(x=>x.hp>0&&!x.severed);
 const controller=healthy[s.turn%Math.max(1,healthy.length)];
 if(controller)s.control=controller.id;else delete s.control;
 if(s.turn%4===0&&s.shops.length<2){
  const id=s.serial++, pos={x:Math.min(a.size-36,Math.max(36,s.x+63)),y:Math.min(a.size-36,Math.max(36,s.y-51))};
  if(!a.rocks.some(x=>dist(x,pos)<x.r+23)){s.shops.push({id,p:pos,hp:140,ttl:14,timer:.3});out.push({kind:"spawn",id,object:"workshop"});}
 }else if(s.turn%4===1){
  const x=healthy.find(x=>x.id!==s.possess);
  if(x){x.severed=true;x.fuse=1.62;}
 }else if(s.turn%4===2){
  const x=healthy.find(x=>x.role!=="doctor"),n=heading(s,s.aim);
  const rel={x:p.x-s.x,y:p.y-s.y},fwd=rel.x*n.x+rel.y*n.y;
  if(x&&fwd>0&&fwd<440&&Math.abs(rel.x*n.y-rel.y*n.x)<p.r+19)s.link={to:x.id,ttl:4.75};
 }else if(s.phase===1&&s.possess===undefined&&healthy[0])s.soul={to:healthy[0].id,progress:0};
 s.turn++;s.mode="free";s.clock=2.2;return out;
}
