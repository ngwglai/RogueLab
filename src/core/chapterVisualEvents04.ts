import type {EnemyId,Run,Vec} from "./types";

export type ImpactRole04="lief"|"eirin"|"luna"|"feiye"|"meilu";
export type VisualEvent04={
 kind:"defeat"|"consume"|"clock-blast"|"box-break"|"puppet-break"|"mirror-break"|"clock-open"|"clock-rewind"|"soul-shift"|"role-contact";
 p:Vec;end?:Vec;radius:number;source:EnemyId|ImpactRole04;id:number;owner?:number;left:number;duration:number;
};
const events=new WeakMap<Pick<Run,"chapterTerrain04">,VisualEvent04[]>();
const empty:readonly VisualEvent04[]=[];
/** Presentation only: does not spend gameplay FX capacity, serialize, pay or set actor state. */
export function emitVisualEvent04(s:Run,e:Omit<VisualEvent04,"left"|"duration">){
 if(!s.chapterTerrain04)return;
 const store=events.get(s)??[];
 if(!events.has(s))events.set(s,store);
 const duration=e.kind==="defeat"?.95:e.kind==="consume"?.48:e.kind==="role-contact"?.24:.52;
 if(e.kind==="role-contact"&&store.filter(x=>x.kind==="role-contact").length>=5)return;
 if(store.some(el=>el.kind===e.kind&&el.id===e.id&&el.owner===e.owner&&el.source===e.source))return;
 if(store.length>=24){
  const contact=store.findIndex(el=>el.kind==="role-contact");
  if(contact>=0)store.splice(contact,1);
  else if(e.kind==="role-contact")return;
  else store.splice(Math.max(0,store.findIndex(el=>el.kind!=="defeat")),1);
 }
 store.push({...e,p:{x:e.p.x,y:e.p.y},...(e.end?{end:{x:e.end.x,y:e.end.y}}:{}),left:duration,duration});
}
export function stepVisualEvents04(s:Run,dt:number){
 const store=events.get(s);if(!store||!Number.isFinite(dt)||dt<=0)return;
 for(let i=store.length-1;i>=0;i--)if((store[i].left-=Math.min(dt,.1))<=0)store.splice(i,1);
}
export function visualEvents04(s:Pick<Run,"chapterTerrain04">){return events.get(s)??empty;}

/** Only known direct weapon/skill credit; copied, triggered-card and ambient damage do not acquire a false owner. */
export function impactRole04(credit:string):ImpactRole04|undefined{
 const split=credit.indexOf(":");if(split<1)return;
 const value=credit.slice(0,split);
 return value==="lief"||value==="eirin"||value==="luna"||value==="feiye"||value==="meilu"?value:undefined;
}
