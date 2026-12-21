export type Vec={x:number;y:number};
export type CavernObstacle=Vec&{id:number;r:number;type:"rock"|"crystal"|"temporary"};
export type CavernContact={t:number;obstacle:CavernObstacle};
export function cavernSweep(start:Vec,end:Vec,r:number,obstacles:readonly CavernObstacle[]):CavernContact[]{
 const dx=end.x-start.x,dy=end.y-start.y,a=dx*dx+dy*dy;
 const hits:CavernContact[]=[];
 for(const o of obstacles){
  const x=start.x-o.x,y=start.y-o.y,c=x*x+y*y-(r+o.r)**2;
  if(c<=0){hits.push({t:0,obstacle:o});continue;}
  if(a<=1e-12)continue;
  const b=x*dx+y*dy,d=b*b-a*c;
  if(d<0)continue;
  const t=(-b-Math.sqrt(d))/a;
  if(t>=0&&t<=1)hits.push({t,obstacle:o});
 }
 return hits.sort((a,b)=>a.t-b.t||Number(a.obstacle.type==="crystal")-Number(b.obstacle.type==="crystal")||a.obstacle.id-b.obstacle.id);
}
export interface AliceShield{durability:number;max:number;broken:boolean;absorbed:number;}
export type CavernHitKind="direct"|"area"|"dot";
export function aliceDamage(shield:AliceShield,actor:Vec,facing:number,origin:Vec|undefined,raw:number,kind:CavernHitKind,guard:boolean){
 const amount=Math.max(0,raw);
 if(shield.broken||kind==="dot")return {body:amount,shield:0,brokenNow:false};
 const delta=origin?Math.atan2(origin.y-actor.y,origin.x-actor.x)-facing:Math.PI/2;
 const dot=Math.cos(delta);
 const share=kind==="area"?.35:dot>=.5-1e-10?.78:0;
 const consumed=Math.min(shield.durability,amount*share);
 shield.durability-=consumed;
 if(guard&&kind==="direct"&&share>0)shield.absorbed=Math.min(shield.max*.36,shield.absorbed+consumed);
 const brokenNow=shield.durability<=0; shield.broken ||= brokenNow;
 return {body:(amount-consumed)*(kind==="direct"&&dot<=-.5+1e-10?1.25:1),shield:consumed,brokenNow};
}
