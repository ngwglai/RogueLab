import type {Vec} from "../core/types";

type Chapter = "forest"|"cavern"|"garden"|"castle";
type Landmark = Readonly<{id:string; center:Vec; radius:number; art:string; solid:boolean; structural?:true}>;
const point=(x:number,y:number):Vec=>({x,y});
const landmark=(id:string,x:number,y:number,radius:number,art:string,solid=true):Landmark=>
 ({id,center:point(x,y),radius,art,solid});
const group=(prefix:string,art:string,items:readonly (readonly [number,number,number])[])=>
 items.map(([x,y,r],i)=>landmark(prefix+"-"+(i+1),x,y,r,art));
// Each adjacent pair overlaps in physical collision (at least 18%); intentional doors are separate chains.
const chain=(prefix:string,art:string,a:Vec,b:Vec,r:number)=>
  Array.from({length:Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/(r*1.58)))+1},(_,i)=>i)
  .map((_,i,steps)=>({...landmark(prefix+"-"+i,a.x+(b.x-a.x)*i/(steps.length-1),a.y+(b.y-a.y)*i/(steps.length-1),r,art),structural:true as const}));
const plan=(spawn:Vec,mouths:readonly Vec[],features:readonly Landmark[])=>({
 spawn,mouths,structureOrder:features.filter(p=>p.structural),features:features.filter((p,i)=>features.findIndex(q=>p.center.x===q.center.x&&p.center.y===q.center.y&&p.radius===q.radius&&p.solid===q.solid)===i),arena:{center:point(1800,1800),radius:510},
});
/** Candidate authoring coordinates in world units, independent of viewport and asset availability. */
export const CHAPTER_TERRAIN_04={
 forest:plan(point(1800,2180),[point(450,1050),point(3180,1030),point(1020,3040),point(3010,2820)],[
  ...group("grove","forest.grove",[[610,540,190],[900,470,135],[2720,550,220],[3060,650,155],[590,1960,180],[2880,2070,220],[2650,2370,105],[1440,3050,175],[1830,3140,158]]),
  ...group("water","forest.water",[[610,2580,212],[650,2850,180],[2640,985,128]]),
  landmark("west-bridge",830,2630,90,"forest.bridge",false),
 ]),
 cavern:plan(point(1800,2230),[point(530,760),point(3040,670),point(730,3040),point(3040,2930)],[
  ...chain("west-dome-n","cavern.ridge",point(1110,332),point(1110,790),108),
  ...chain("west-dome-s","cavern.ridge",point(1110,1240),point(960,1780),108),
  ...chain("east-dome-n","cavern.ridge",point(2490,340),point(2490,800),108),
  ...chain("east-dome-s","cavern.ridge",point(2490,1260),point(2650,1770),108),
  ...chain("west-return","cavern.ridge",point(970,2180),point(1130,2680),108),
  ...chain("east-return","cavern.ridge",point(2640,2150),point(2480,2650),108),
  ...group("ridge","cavern.ridge",[[1630,590,176],[2040,3030,196]]),
  ...group("pool","cavern.pool",[[580,1980,240],[3010,1650,220]]),
 ]),
 garden:plan(point(1800,2280),[point(580,680),point(3020,680),point(580,2860),point(3020,2860)],[
  landmark("fountain",1800,1170,115,"garden.fountain"),
  ...chain("northwest-hedge-east","garden.hedge",point(1050,490),point(1050,1050),96),
  ...chain("northwest-hedge-south","garden.hedge",point(1050,1050),point(730,1050),96),
  ...chain("northeast-hedge-west","garden.hedge",point(2550,490),point(2550,1050),96),
  ...chain("northeast-hedge-south","garden.hedge",point(2550,1050),point(2870,1050),96),
  ...chain("southwest-hedge-east","garden.hedge",point(1050,2550),point(1050,3100),96),
  ...chain("southwest-hedge-north","garden.hedge",point(1050,2550),point(730,2550),96),
  ...chain("southeast-hedge-west","garden.hedge",point(2550,2550),point(2550,3100),96),
  ...chain("southeast-hedge-north","garden.hedge",point(2550,2550),point(2870,2550),96),
  ...group("tea","garden.tea",[[790,1830,110],[2810,1830,110],[1800,3090,145]]),
 ]),
 castle:plan(point(1800,2490),[point(580,880),point(3020,880),point(580,2820),point(3020,2820)],[
  ...group("pillar","castle.pillar",[[1160,1000,94],[2440,1000,94],[1160,1490,94],[2440,1490,94],[1160,2090,94],[2440,2090,94],[1160,2600,94],[2440,2600,94]]),
  ...chain("west-side-north","castle.wall-pier",point(998,500),point(998,910),84),
  ...chain("west-side-jamb","castle.wall-pier",point(998,1330),point(998,1780),84),
  ...chain("west-side-south","castle.wall-pier",point(998,2460),point(998,3120),84),
  ...chain("west-gallery-return","castle.wall-pier",point(550,1610),point(998,1610),84),
  ...chain("east-side-north","castle.wall-pier",point(2602,500),point(2602,910),84),
  ...chain("east-side-jamb","castle.wall-pier",point(2602,1330),point(2602,1780),84),
  ...chain("east-side-south","castle.wall-pier",point(2602,2460),point(2602,3120),84),
  ...chain("east-gallery-return","castle.wall-pier",point(3050,1610),point(2602,1610),84),
  ...group("wall-pier","castle.wall-pier",[[1450,635,169],[2150,635,169]]),
  landmark("east-window",3300,1800,125,"castle.stained-window",false),
 ]),
} as const satisfies Record<Chapter,ReturnType<typeof plan>>;

export const terrainRocks04=(map:Chapter,seed?:number)=>(seed===undefined?CHAPTER_TERRAIN_04[map].features:features06(map,seed)).filter(x=>x.solid)
 .map(({center,radius,structural})=>({x:center.x,y:center.y,r:radius,...(structural?{terrainStructure04:true as const}:{})}));

// Concave physical perimeters. Interiors stay separate from prop/water collision.
export const CHAPTER_PERIMETER_04:Record<Chapter,readonly Vec[]>={
 forest:[[180,770],[490,430],[1080,260],[1580,450],[2200,270],[3090,510],[3440,930],[3270,1550],[3450,2290],[3190,3070],[2510,3370],[1920,3250],[1160,3400],[470,3170],[160,2470],[330,1890]].map(([x,y])=>point(x,y)),
 cavern:[[300,520],[910,380],[960,240],[2550,240],[2700,420],[3260,430],[3420,1040],[3180,1390],[3420,2120],[3380,3100],[2710,3350],[2200,3200],[1040,3350],[360,3180],[190,2590],[350,2030],[185,1390]].map(([x,y])=>point(x,y)),
 garden:[[400,400],[3200,400],[3200,1120],[3410,1120],[3410,2480],[3200,2480],[3200,3200],[400,3200],[400,2480],[190,2480],[190,1120],[400,1120]].map(([x,y])=>point(x,y)),
 castle:[[300,430],[3300,430],[3300,1210],[3100,1210],[3100,2390],[3300,2390],[3300,3190],[2540,3190],[2540,3350],[1060,3350],[1060,3190],[300,3190],[300,2390],[500,2390],[500,1210],[300,1210]].map(([x,y])=>point(x,y)),
};

// Recreate the layout from the immutable run seed, without advancing combat RNG.
// Keep one open cross through the arena. All prop edges have at least 158 units
// of clearance, enough for both the character and a large pursuing boss.
const layouts=new Map<string,readonly Landmark[]>();
export function features06(map:Chapter,seed:number):readonly Landmark[]{
 const key=map+":"+seed,hit=layouts.get(key);
 if(hit)return hit;
 let x=(seed^({forest:234,cavern:376,garden:559,castle:817}[map]))>>>0;
 const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
 const items:Landmark[]=[],spawn=CHAPTER_TERRAIN_04[map].spawn;
 const add=(cx:number,cy:number,r:number,art:string)=>{
   if(Math.abs(cx-1800)<r+108||Math.abs(cy-1800)<r+108||
      Math.hypot(cx-1800,cy-1800)<r+445||Math.hypot(cx-spawn.x,cy-spawn.y)<r+288||
      items.some(o=>Math.hypot(cx-o.center.x,cy-o.center.y)<r+o.radius+158))return false;
   const feature=landmark("island-"+items.length,cx,cy,r,art);
   const cover=art==="garden.hedge"||art==="cavern.ridge"||art.startsWith("castle.");
   items.push(cover?{...feature,structural:true}:feature);
   return true;
 };
 for(const dx of [-1,1])for(const dy of [-1,1]){
  const stop=items.length+({forest:6,cavern:4,garden:5,castle:5}[map]);
  if(map==="castle"){
   // Paired cloisters around the long north/south processional lane.
   const col=360+Math.round(rand()*140);
   for(const row of [410,810,1170])add(1800+col*dx,1800+row*dy,68,"castle.pillar");
  }
  if(map==="garden"){
   const side=rand()<.5;
   for(const step of [375,745,1115]){
    const h=665+Math.round(rand()*98);
    add(1800+(side?h:step)*dx,1800+(side?step:h)*dy,85,"garden.hedge");
   }
  }
  for(let n=0;items.length<stop&&n<140;n++){
   const a=285+Math.round(rand()*830), b=285+Math.round(rand()*835);
   const size=66+Math.floor(rand()*({forest:63,cavern:52,garden:28,castle:32}[map]));
   if(map==="forest"&&a+b>2020)continue;
   const art=map==="forest"?(rand()<.24?"forest.water":"forest.grove"):
    map==="cavern"?(items.length>0&&rand()<.24?"cavern.pool":"cavern.ridge"):
    map==="garden"?(rand()<.5?"garden.fountain":"garden.tea"):"castle.wall-pier";
   add(1800+dx*a,1800+dy*b,size,art);
  }
 }
 if(layouts.size>=32)layouts.delete(layouts.keys().next().value!);
 layouts.set(key,items);return items;
}
