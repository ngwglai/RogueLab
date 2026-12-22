import {terrainBoundaryPath04,terrainSegmentClear04} from "./chapterTerrain04";
import {distance,unit} from "./math";
import type {Run,Vec,Enemy} from "./types";

const step=80, n=44, total=n*n;
const at=(i:number)=>({x:step*(1+i%n),y:step*(1+Math.floor(i/n))});
const near=(p:Vec)=>(Math.max(0,Math.min(n-1,Math.round(p.y/step)-1)))*n+
 Math.max(0,Math.min(n-1,Math.round(p.x/step)-1));
const neighbor=(i:number)=>[i%n>0?i-1:-1,i%n<n-1?i+1:-1,i>=n?i-n:-1,i<total-n?i+n:-1];
const cache=new WeakMap<Run,Map<number,{key:string;neighbors:Int16Array;next:Int16Array;target:number;aim?:{stamp:number;x:number;y:number;rocks:Run["rocks"];count:number;target:number}}>>();
const legal=(s:Run,a:Vec,b:Vec,r:number)=>
 terrainSegmentClear04(a,b,r,s.rocks)&&terrainBoundaryPath04(s,a,b,r);

export function pursuit04(s:Run,e:Enemy):Vec|undefined{
 if(!s.chapterTerrain04||legal(s,e,s.player,e.r))return;
 const radius=Math.ceil(e.r/8)*8;
 let pool=cache.get(s);if(!pool){pool=new Map();cache.set(s,pool);}
 let graph=pool.get(radius);
 // Positions of static/dynamic terrain, sampled only when the direct pursuit has failed.
 const key=s.environment?.mapId;
 if(!key||key==="eclipse")return;
 if(graph?.key!==key){
  const neighbors=new Int16Array(total*4).fill(-1), authored=s.rocks.filter(r=>r.crystalId===undefined&&r.cavernObstacle===undefined);
  for(let i=0;i<total;i++)for(const [k,j] of neighbor(i).entries())
   if(j>=0&&terrainBoundaryPath04(s,at(i),at(j),radius)&&terrainSegmentClear04(at(i),at(j),radius,authored))neighbors[i*4+k]=j;
  graph={key,neighbors,next:new Int16Array(total).fill(-1),target:-1};pool.set(radius,graph);
 }
 const exact=key==="forest"?radius:Math.max(0,e.r-.00001);
 const closest=(p:Vec,onlyReached:boolean)=>{
  const k=near(p), px=k%n, py=Math.floor(k/n);
  let best=-1, cost=Infinity;
  for(let y=Math.max(0,py-2);y<=Math.min(n-1,py+2);y++)for(let x=Math.max(0,px-2);x<=Math.min(n-1,px+2);x++){
   const j=y*n+x,node=at(j),c=distance(node,p);
   if(c<cost&&(!onlyReached||graph.next[j]>=0)&&legal(s,p,node,onlyReached?exact:radius)){best=j;cost=c;}
  }
  return best;
 };
 const aim=graph.aim;
 let target:number;
 if(key!=="forest"&&aim&&aim.stamp===s.time&&aim.x===s.player.x&&aim.y===s.player.y&&
    aim.rocks===s.rocks&&aim.count===s.rocks.length&&
    (aim.target<0||legal(s,s.player,at(aim.target),radius)))target=aim.target;
 else{
  target=closest(s.player,false);
  if(key!=="forest")graph.aim={stamp:s.time,x:s.player.x,y:s.player.y,rocks:s.rocks,count:s.rocks.length,target};
 }
 if(target<0)return;
 if(graph.target!==target){
  const q=[target],next=graph.next;next.fill(-1);next[target]=target;
  for(let k=0;k<q.length;k++){const i=q[k];for(let d=0;d<4;d++){
   const j=graph.neighbors[4*i+d];if(j<0||next[j]>=0)continue;
   next[j]=i;q.push(j);
  }}
  graph.target=target;
 }
 const start=closest(e,true);if(start<0)return;
 const j=graph.next[start], waypoint=j===start?s.player:legal(s,e,at(j),exact)?at(j):at(start);
 return unit(waypoint.x-e.x,waypoint.y-e.y);
}
