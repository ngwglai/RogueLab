import type { Vec } from "./types";
import { buildMoonPlan, sweepMoonRing, type MoonArena, type MoonPlan } from "./castleMoonRings";

type Cast={kind:"star"|"crescent"|"fall"|"links"|"gravity"|"mark";at:number;until:number;p:Vec;dir:Vec;index:number;fired:boolean;mark?:"sun"|"moon"};
export type Selena={kind:"selena";owner:number;t:number;phase:0|1|2;finale:"unused"|"chant"|"spent";cool:number;index:number;
 star:number;next:number;dark:number[];pending?:Cast;wave?:{at:number;plan:MoonPlan};previous?:Vec};
export type SelenaFx=
 |{type:"strike";kind:"star"|"crescent"|"fall"|"burst";at:Vec;dir:Vec;index:number}
 |{type:"damage";damage:number}
 |{type:"pull";at:Vec;r:number;strength:number;dt:number}
 |{type:"advance";at:Vec;speed:number}
 |{type:"blessing"};
export const newSelena=(owner:number):Selena=>({kind:"selena",owner,t:0,phase:0,finale:"unused",cool:1,index:0,star:0,next:1,dark:[]});
const dist=(p:Vec,q:Vec)=>Math.hypot(p.x-q.x,p.y-q.y);
const axis=(a:number)=>({x:Math.cos(a),y:Math.sin(a)});
const unit=(a:Vec,b:Vec)=>{const d=dist(a,b)||1;return {x:(b.x-a.x)/d,y:(b.y-a.y)/d};};
const add=(p:Vec,d:Vec,r:number)=>({x:p.x+d.x*r,y:p.y+d.y*r});
export function selenaClock(p:Vec,i:number,phase=0){
 return add(p,axis(Math.PI*(i/6-.5)),phase===2?345:155);
}
function clearPoint(p:Vec,a:MoonArena){return p.x>=a.player.r+4&&p.y>=a.player.r+4&&p.x<=a.width-a.player.r-4&&p.y<=a.height-a.player.r-4&&a.solids.every(o=>dist(o,p)>o.r+a.player.r+4);}
function freeMark(p:Vec,side:Vec,a:MoonArena){
 // The correct half is selected from space the player already occupies; before selection they can always stand still.
 if(!clearPoint(a.player,a))return false;
 return (a.player.x-p.x)*side.x+(a.player.y-p.y)*side.y>=a.player.r+4;
}
function lineDist(p:Vec,a:Vec,b:Vec){
 const dx=b.x-a.x,dy=b.y-a.y,u=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(p.x-a.x-u*dx,p.y-a.y-u*dy);
}
export function selenaLinks(z:Cast,t:number){
 return Array.from({length:3},(_,i)=>{
  const n=axis(z.index*Math.PI/10+(t-z.at)*.34+i*Math.PI/3);
  return [add(z.p,n,285),add(z.p,n,-285)] as const;
 });
}
function begin(s:Selena,p:Vec,a:MoonArena,v:Vec){
 const order=s.phase===0?["star","crescent","star","fall"] as const:s.phase===1?["links","gravity","mark"] as const:["star","rings","star","fall"] as const;
 const type=order[s.index++%order.length];
 if(type==="rings"){const plan=buildMoonPlan(p,a,false,s.next);if(plan){s.next+=plan.rings.length;s.wave={at:s.t,plan};}s.cool=plan?4.4:.95;return;}
 const index=type==="star"?s.star++%12:s.index%12;
 const place=type==="star"?selenaClock(p,index,s.phase):type==="fall"?
  add(a.player,v,Math.min(.40,80/(Math.hypot(v.x,v.y)||1))):type==="gravity"?{x:a.player.x,y:a.player.y}:p;
 const dir=type==="mark"?unit(p,a.player):unit(place,a.player);
 const choose=type==="mark"&&dist(place,a.player)<30?add(a.player,axis(index*Math.PI/6),42):place;
 const side=type==="mark"?unit(choose,a.player):dir;
 const mark=type==="mark"?(s.index%2?"sun":"moon"):undefined;
 const n=mark==="moon"?{x:-side.x,y:-side.y}:side;
 if(type==="mark"&&!freeMark(choose,side,a)){s.cool=1;return;}
 const at=s.t+(type==="mark"?1.45:type==="fall"?.82:.67);
 const until=at+(type==="links"?2.1:type==="gravity"?1.7:.09);
 s.pending={kind:type,at,until,p:{x:Math.min(a.width,Math.max(0,choose.x)),y:Math.min(a.height,Math.max(0,choose.y))},dir:n,index,fired:false,...(mark?{mark}:{})};
 s.cool=until-s.t+.27;
}
export function stepSelena(s:Selena,hp:number,maxHp:number,p:Vec,a:MoonArena,v:Vec,dt:number):SelenaFx[]{
 const out:SelenaFx[]=[];
 if(hp<=0){delete s.pending;delete s.wave;s.dark=[];if(s.finale==="chant")s.finale="spent";return out;}
 const prev=s.t;s.t+=dt;s.cool-=dt;
 const phase=hp<=maxHp*.35?2:hp<=maxHp*.7?1:0;
 if(phase>s.phase){s.phase=phase;s.index=0;delete s.pending;delete s.wave;s.cool=.62;}
 const startFinal=hp<maxHp*.1&&s.finale==="unused";
 if(startFinal){
  s.finale="chant";delete s.pending;delete s.wave;
  const plan=buildMoonPlan(p,a,true,s.next);
  if(plan){s.next+=plan.rings.length;s.wave={at:s.t,plan};}
  else{s.finale="spent";s.cool=.82;}
 }
 const w=s.wave;
 if(w){
  for(const r of w.plan.rings){
   if(r.hit||!sweepMoonRing(r,w.plan.origin,{...(s.previous??a.player),r:a.player.r},a.player,prev-w.at,s.t-w.at))continue;
   out.push({type:"damage",damage:s.finale==="chant"?36:28});r.hit=true;
  }
  if(s.t-w.at>w.plan.rings[w.plan.rings.length-1].end){
   delete s.wave;
   if(s.finale==="chant"){s.finale="spent";s.cool=.9;}
  }
 }
 s.previous={x:a.player.x,y:a.player.y};
 const z=s.pending;
 if(z&&s.t>=z.at){
  if(z.kind==="links"){
   if(s.t<=z.until&&selenaLinks(z,s.t).some(([x,y])=>lineDist(a.player,x,y)<a.player.r+5)&&!z.fired){
    out.push({type:"damage",damage:24});z.fired=true;
   }
  }else if(z.kind==="gravity"){
   if(s.t<z.until)out.push({type:"pull",at:z.p,r:245,strength:112,dt});
   else if(!z.fired){out.push({type:"strike",kind:"burst",at:z.p,dir:z.dir,index:z.index});z.fired=true;}
  }else if(!z.fired){
   z.fired=true;
   if(z.kind==="mark"){
    const score=(a.player.x-z.p.x)*z.dir.x+(a.player.y-z.p.y)*z.dir.y;
    out.push((z.mark==="moon"?score<0:score>=0)?{type:"blessing"}:{type:"damage",damage:29});
   }else{
    out.push({type:"strike",kind:z.kind,at:z.p,dir:z.dir,index:z.index});
    if(z.kind==="star"){while(s.dark.length<=z.index)s.dark.push(0);s.dark[z.index]=s.t+1.45;}
   }
  }
  if(s.t>=z.until)delete s.pending;
 }
 if(s.phase===2&&!s.wave&&!s.pending&&dist(a.player,p)>126)out.push({type:"advance",at:a.player,speed:91});
 if(!s.wave&&!s.pending&&s.cool<=0&&s.finale!=="chant")begin(s,p,a,v);
 return out;
}
