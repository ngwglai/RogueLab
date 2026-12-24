import {CHAPTER_TERRAIN_04, CHAPTER_PERIMETER_04, terrainRocks04} from "../data/chapterTerrain04";
import {LIMITS} from "../data/content";
import {distance,move,segmentDistance} from "./math";
import type {EnemyId,Rock,Run,Vec} from "./types";

// Only the new Cavern true door thresholds and rear loop connectors reserve a small no-crystal landing line.
const CAVERN_ROOM_ACCESS:readonly (readonly [Vec,Vec])[]=[
 [{x:900,y:1040},{x:1320,y:1040}],[{x:2250,y:1050},{x:2700,y:1050}],
 [{x:760,y:2840},{x:1260,y:2870}],[{x:2280,y:2850},{x:2790,y:2870}],
];
type Map04=keyof typeof CHAPTER_TERRAIN_04;
export type Solid04=Vec & {r:number};
export function terrainSegmentClear04(a:Vec,b:Vec,r:number,solids:readonly Solid04[]){
 const interior=(p:Vec)=>p.x>r&&p.y>r&&p.x<LIMITS.world-r&&p.y<LIMITS.world-r;
 if(!interior(a)||!interior(b))return false;
 const x0=Math.min(a.x,b.x)-r,x1=Math.max(a.x,b.x)+r,y0=Math.min(a.y,b.y)-r,y1=Math.max(a.y,b.y)+r;
 for(const o of solids)if(o.x+o.r>=x0&&o.x-o.r<=x1&&o.y+o.r>=y0&&o.y-o.r<=y1&&segmentDistance(o,a,b)<=o.r+r)return false;
 return true;
}
/** Controlled new-run graybox hook. Never replaces terrain in an ongoing run. */
export function initializeTerrain04(s:Run,map:Map04){
 if(s.chapterTerrain04||s.time!==0||s.enemies.length!==0||s.environment?.mapId!==map)throw Error("Expected a new run on the requested map");
 const plan=CHAPTER_TERRAIN_04[map], next:Run["rocks"]=terrainRocks04(map,s.layout06?s.seed:undefined);
 const crystals=(s.environment?.crystals??[]).map(c=>({...c}));
 const crystalAccess=(p:Vec)=>map!=="cavern"||plan.mouths.every(q=>distance(p,q)>125)&&
  CAVERN_ROOM_ACCESS.every(([a,b])=>segmentDistance(p,a,b)>95);
 for(const c of crystals){
  // Reserve both travel axes and enough room for a large pursuer.
  const gap=s.layout06?114:40;
  const legal=(p:Vec)=>crystalAccess(p)&&terrainBoundaryFits04(map,p,gap)&&
   distance(p,plan.spawn)>gap+45&&distance(p,plan.arena.center)>plan.arena.radius+35&&
   (!s.layout06||(Math.abs(p.x-1800)>108&&Math.abs(p.y-1800)>108))&&terrainSegmentClear04(p,p,gap,next);
  let candidate=Array.from({length:49},(_,i)=>({x:c.x+((i%7)-3)*76,y:c.y+(Math.floor(i/7)-3)*76}))
   .sort((a,b)=>distance(a,c)-distance(b,c)).find(legal);
  if(!candidate&&s.layout06){
   let nearest=Infinity;
   for(let y=480;y<=3120;y+=88)for(let x=480;x<=3120;x+=88){
    const p={x,y},d=distance(p,c);
    if(d<nearest&&legal(p)){candidate=p;nearest=d;}
   }
  }
  if(!candidate)throw Error("No authored-crystal clearance");
  Object.assign(c,candidate);
  next.push({x:c.x,y:c.y,r:22,crystalId:c.id});
 }
 Object.assign(s.player,plan.spawn);
 s.rocks=next;
 s.chapterTerrain04="chapter-terrain-04-v1";
 if(s.environment)s.environment.crystals=crystals;
}

/** Preserve seeded angle/order; seek legal local placement without drawing another random value. */
export function authoredSpawnPoint04(s:Run,wanted:Vec,r:number,kind:EnemyId):Vec|undefined{
 const map=s.environment?.mapId;
 if(!s.chapterTerrain04||!map||map==="eclipse")return wanted;
 const plan=CHAPTER_TERRAIN_04[map];
 const valid=(p:Vec)=>p.x>=55+r&&p.y>=55+r&&p.x<=LIMITS.world-55-r&&p.y<=LIMITS.world-55-r&&
  terrainBoundaryFits04(map,p,r+1)&&distance(p,s.player)>r+31&&terrainSegmentClear04(p,p,r+1,s.rocks)&&
  (kind!=="narlie"&&kind!=="noya"||s.enemies.every(e=>e.hp<=0||e.kind!=="narlie"&&e.kind!=="noya"||distance(e,p)>r+e.r+12));
 if(valid(wanted))return wanted;
 for(const radius of [55,115,190,280])for(let i=0;i<12;i++){
  const a=i*Math.PI/6,p={x:wanted.x+Math.cos(a)*radius,y:wanted.y+Math.sin(a)*radius};
  if(valid(p))return p;
 }
 return [...plan.mouths].sort((a,b)=>distance(a,wanted)-distance(b,wanted)).find(valid);
}


export function chapterTerrain04Enabled(){
 return import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_TERRAIN==="chapter-terrain-04-v1";
}
export function terrainBoundaryFits04(map:Map04,p:Vec,r:number){
 const poly=CHAPTER_PERIMETER_04[map];
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i];
  if(segmentDistance(p,a,b)<=r)return false;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
export function terrainRunFits04(s:Run,p:Vec,r:number){
 const map=s.environment?.mapId;
 return !s.chapterTerrain04||!!map&&map!=="eclipse"&&terrainBoundaryFits04(map,p,r);
}

/** Swept disk against a concave perimeter; legal endpoints alone do not authorize a crossing. */
export function terrainBoundaryPath04(s:Run,a:Vec,b:Vec,r:number){
 const map=s.environment?.mapId;
 if(!s.chapterTerrain04)return true;
 if(!map||map==="eclipse")return false;
 // A strictly interior convex core rectangle avoids repeated whole-perimeter sweeps.
 // All three authored room perimeters contain [650,2800]×[700,2800].
 const core=(p:Vec)=>p.x-r>650&&p.y-r>700&&p.x+r<2800&&p.y+r<2800;
 if(map!=="forest"&&core(a)&&core(b))return true;
 if(!terrainBoundaryFits04(map,a,r)||!terrainBoundaryFits04(map,b,r))return false;
 const poly=CHAPTER_PERIMETER_04[map];
 const cross=(p:Vec,q:Vec,v:Vec)=>(q.x-p.x)*(v.y-p.y)-(q.y-p.y)*(v.x-p.x);
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length];
  if(cross(a,b,p)*cross(a,b,q)<0&&cross(p,q,a)*cross(p,q,b)<0)return false;
  if(segmentDistance(p,a,b)<=r||segmentDistance(q,a,b)<=r||
     segmentDistance(a,p,q)<=r||segmentDistance(b,p,q)<=r)return false;
 }
 return true;
}

export function terrainMove04(s:Run,body:Vec,dx:number,dy:number,r:number,rocks:Rock[],observe?:(x:number,y:number)=>void){
 if(!s.chapterTerrain04){move(body,dx,dy,r,rocks,observe);return;}
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
 const count=Math.min(512,Math.max(1,Math.ceil(Math.hypot(dx,dy)/8)));
 for(let i=0;i<count;i++){
  const tryMove=(x:number,y:number)=>{
   const p={x:body.x,y:body.y};
   move(p,x,y,r,rocks);
   if(!terrainBoundaryPath04(s,body,p,r))return false;
   Object.assign(body,p);observe?.(p.x,p.y);return true;
  };
  if(!tryMove(dx/count,dy/count)){
   // Slide along the perimeter if one component of the original input fits.
   if(!(dx&&tryMove(dx/count,0))&&!(dy&&tryMove(0,dy/count)))break;
  }
 }
}

// Ordinary props, crystals, and legacy maps do not inherit a new wall rule.
const structuresByRocks04=new WeakMap<Run["rocks"],readonly Rock[]>();
export function terrainStructureBlocks04(s:Run,a:Vec,b:Vec,r:number):boolean{
 if(!s.chapterTerrain04||s.environment?.mapId==="forest")return false;
 let walls=structuresByRocks04.get(s.rocks);
 if(!walls){walls=s.rocks.filter(x=>x.terrainStructure04===true);structuresByRocks04.set(s.rocks,walls);}
 const x0=Math.min(a.x,b.x)-r,x1=Math.max(a.x,b.x)+r,y0=Math.min(a.y,b.y)-r,y1=Math.max(a.y,b.y)+r;
 return walls.some(w=>w.x+w.r>=x0&&w.x-w.r<=x1&&w.y+w.r>=y0&&w.y-w.r<=y1&&segmentDistance(w,a,b)<=r+w.r);
}
