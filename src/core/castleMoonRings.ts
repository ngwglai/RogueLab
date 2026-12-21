import type { Vec } from "./types";

type Solid=Vec&{r:number};
export type MoonRing={id:number;start:number;end:number;from:number;to:number;gap:number;halfGap:number;band:number;hit:boolean};
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const angle=(p:Vec,c:Vec)=>Math.atan2(p.y-c.y,p.x-c.x);
const distance=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const rad=(r:MoonRing,t:number)=>r.from+(r.to-r.from)*Math.max(0,Math.min(1,(t-r.start)/(r.end-r.start)));
export function moonRingRadius(r:MoonRing,t:number){return rad(r,t);}
/** Same gap and band for draw, fairness and collision; body must fit the open wedge. */
export function moonRingHits(r:MoonRing,center:Vec,player:Solid,t:number){
 if(t<r.start||t>r.end)return false;
 return moonRingFootprint(r,center,player,t);
}
function moonRingFootprint(r:MoonRing,center:Vec,p:Solid,t:number){
 const d=distance(p,center);
 if(Math.abs(d-rad(r,t))>r.band+p.r)return false;
 if(r.halfGap>=Math.PI)return false;
 if(d<=p.r)return true;
 return Math.abs(wrap(angle(p,center)-r.gap))+Math.asin(p.r/d)>=r.halfGap;
}
export function sweepMoonRing(r:MoonRing,c:Vec,previous:Solid,current:Solid,from:number,to:number){
 const span=to-from;
 if(span<=0)return moonRingHits(r,c,current,to);
 const lo=Math.max(from,r.start),hi=Math.min(to,r.end);
 if(lo>hi)return false;
 // Subdivide before testing; inflate only by maximum unresolved displacement to avoid missing a fast crossing.
 const count=Math.max(1,Math.ceil((hi-lo)*240));
 const speed=distance(previous,current)/span+Math.abs(r.to-r.from)/(r.end-r.start);
 for(let i=0;i<count;i++){
  const t=lo+(hi-lo)*(i+.5)/count,u=(t-from)/span;
  if(moonRingFootprint(r,c,{x:previous.x+(current.x-previous.x)*u,y:previous.y+(current.y-previous.y)*u,r:current.r+speed*(hi-lo)/count/2},t))return true;
 }
 return false;
}
function distanceToSegment(p:Vec,a:Vec,b:Vec){
 const x=b.x-a.x,y=b.y-a.y,u=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
 return Math.hypot(p.x-(a.x+x*u),p.y-(a.y+y*u));
}
export type MoonPlan={rings:MoonRing[];route:Vec[];speed:number;delay:number;origin:Vec};
export type MoonArena={player:Solid;solids:readonly Solid[];width:number;height:number;speed:number};
type MotionPath={points:Vec[];speed:number;delay:number};
function samplePath(path:MotionPath,t:number){
 let left=Math.max(0,t-path.delay)*path.speed;
 for(let i=1;i<path.points.length;i++){
  const a=path.points[i-1],b=path.points[i],d=distance(a,b);
  if(left<=d&&d>0)return {x:a.x+(b.x-a.x)*left/d,y:a.y+(b.y-a.y)*left/d};
  left-=d;
 }
 return path.points[path.points.length-1];
}
function safePad(p:Vec,a:MoonArena){
 return p.x>=a.player.r&&p.y>=a.player.r&&p.x<=a.width-a.player.r&&p.y<=a.height-a.player.r&&
 a.solids.every(s=>distance(p,s)>s.r+a.player.r+2);
}
export function validateMoonRoute(plan:MoonPlan,a:MoonArena){
 if(!plan.route.length||plan.speed>a.speed||plan.speed<=0||plan.delay<0||distance(plan.route[0],a.player)>.01||
  !plan.route.every(p=>safePad(p,a)))return false;
 for(let i=1;i<plan.route.length;i++)if(a.solids.some(s=>distanceToSegment(s,plan.route[i-1],plan.route[i])<=s.r+a.player.r+2))return false;
 const path={points:plan.route,speed:plan.speed,delay:plan.delay};
 for(const ring of plan.rings){
  const count=Math.ceil((ring.end-ring.start)*120);
  for(let i=0;i<count;i++){
   const x=ring.start+(ring.end-ring.start)*i/count,y=ring.start+(ring.end-ring.start)*(i+1)/count;
   const p=samplePath(path,x),q=samplePath(path,y);
   // Account for a route corner that may fall between sample endpoints.
   if(sweepMoonRing(ring,plan.origin,{...p,r:a.player.r+2},{...q,r:a.player.r+2},x,y))return false;
  }
 }
 return true;
}
/** Fails closed: no authored pulse unless its complete simultaneous sequence has a movement witness. */
export function buildMoonPlan(origin:Vec,a:MoonArena,finale:boolean,seed:number):MoonPlan|undefined{
 const speed=Math.min(170,a.speed*.68);
 if(!Number.isFinite(speed)||speed<25||!safePad(a.player,a))return;
 const base=angle(a.player,origin);
 const route0={x:a.player.x,y:a.player.y};
 for(const steer of [1,-1,.62,-.62,.29,-.29,0]){
  const route=[route0];
  for(let i=1;i<=4;i++){
   const d=Math.min(185,Math.max(70,distance(a.player,origin)));
   const ang=base+steer*i*.105;
   route.push({x:route0.x+(Math.cos(ang)-Math.cos(base))*d*1.95,
    y:route0.y+(Math.sin(ang)-Math.sin(base))*d*1.95});
  }
  const delay=.38,path={points:route,speed,delay};
  for(const widen of [.42,.58,.84,1.18,1.62]){
   const rings:MoonRing[]=[];
   for(let i=0;i<(finale?4:3);i++){
    const start=.95+i*.64, end=start+1.9,from=finale?450:34,to=finale?27:515;
    const key={id:seed+i,start,end,from,to,gap:base,halfGap:widen,band:10,hit:false};
    // Center the preview gap on the witness as it passes through this ring, not on an unrelated die roll.
    let intersect=start+.95;
    for(let k=0;k<=70;k++){
     const t=start+(end-start)*k/70,w=samplePath(path,t);
     if(Math.abs(distance(w,origin)-rad(key,t))<Math.abs(distance(samplePath(path,intersect),origin)-rad(key,intersect)))intersect=t;
    }
    key.gap=wrap(angle(samplePath(path,intersect),origin)+(i%2?.095:-.095)*steer);
    rings.push(key);
   }
   const plan={origin:{x:origin.x,y:origin.y},delay,route,speed,rings};
   if(validateMoonRoute(plan,a))return plan;
  }
 }
 return;
}
