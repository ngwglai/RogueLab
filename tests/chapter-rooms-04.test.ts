import {expect,it} from "vitest";
import {CHAPTER_PERIMETER_04,CHAPTER_TERRAIN_04,terrainRocks04} from "../src/data/chapterTerrain04";
import {createRun} from "../src/core/create";
import {initializeTerrain04,terrainBoundaryFits04,terrainBoundaryPath04,terrainSegmentClear04,terrainStructureBlocks04,terrainMove04} from "../src/core/chapterTerrain04";
import {ai,spawn} from "../src/core/director";
import {CASTLE_RULESET} from "../src/data/castleMap";
import {distance} from "../src/core/math";
import {World} from "../src/core/world";
import type {Vec} from "../src/core/types";
const rooms={
 cavern:{pair:[{x:780,y:680},{x:1445,y:755}],gate:[{x:860,y:1040},{x:1330,y:1040}],extra:[{x:760,y:2840},{x:2750,y:2900}]},
 garden:{pair:[{x:800,y:760},{x:1300,y:760}],gate:[{x:540,y:880},{x:540,y:1240}],extra:[{x:2980,y:2800},{x:620,y:2800}]},
 castle:{pair:[{x:780,y:750},{x:1250,y:750}],gate:[{x:740,y:1160},{x:1400,y:1160}],extra:[{x:2900,y:2040},{x:700,y:2040}]},
} as const;
for(const map of ["cavern","garden","castle"] as const){
 const mapTest=rooms[map],layout=CHAPTER_TERRAIN_04[map];
 const make=(seed=4031)=>{
  const s=createRun("standard","ranger",seed,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
  const rng=s.rng;initializeTerrain04(s,map);expect(s.rng).toBe(rng);return s;
 };
 it(map+" keeps authored arena and clears all reachable production mouth-to-rooms routes across seeds",()=>{
  for(const seed of [183,901,4031,18952,60122]){
   const s=make(seed);
   expect(s.rocks.filter(r=>r.terrainStructure04).every(r=>distance(r,layout.arena.center)>layout.arena.radius+r.r)).toBe(true);
   expect(s.rocks.filter(r=>r.terrainStructure04).length).toBeLessThan(50);
   const radius=40, size=44,step=80;
   const at=(i:number)=>({x:step*(1+i%size),y:step*(1+Math.floor(i/size))});
   const fits=(a:Vec,b:Vec,r=radius)=>terrainBoundaryPath04(s,a,b,r)&&terrainSegmentClear04(a,b,r,s.rocks);
   const near=(p:Vec)=>Array.from({length:size*size},(_,i)=>i).filter(i=>distance(p,at(i))<160&&fits(p,at(i)));
   const q=near(layout.spawn),seen=new Set(q);
   for(let k=0;k<q.length;k++){
    const i=q[k];for(const j of [i%size?i-1:-1,i%size+1<size?i+1:-1,i-size,i+size])
     if(j>=0&&j<size*size&&!seen.has(j)&&fits(at(i),at(j))){seen.add(j);q.push(j);}
   }
   for(const p of [layout.arena.center,...layout.mouths,...mapTest.pair,...mapTest.gate,...mapTest.extra])
    expect(near(p).some(id=>seen.has(id)),JSON.stringify({map,seed,p})).toBe(true);
   expect(fits(...mapTest.gate,40)).toBe(true);
  }
 });
 it(map+" blocks ground and both projectile owners at the same real structure, but allows travel through a door",()=>{
  const s=make(),w=new World(s),[p,q]=mapTest.pair,[g,h]=mapTest.gate;
  const body={...p};
  terrainMove04(s,body,q.x-p.x,q.y-p.y,16,s.rocks);
  expect(distance(body,q)).toBeGreaterThan(75);
  expect(terrainStructureBlocks04(s,p,q,4)).toBe(true);
  const open={...g};
  terrainMove04(s,open,h.x-g.x,h.y-g.y,16,s.rocks);
  expect(distance(open,h)).toBeLessThan(1);
  Object.assign(s.player,q);
  for(const enemy of [true,false]){
   expect(w.shoot(p,{x:1,y:0},30,enemy?"enemy":"player","archer",enemy,{r:4,life:3})).toBe(true);
   const b=s.bullets.at(-1)!;b.vx=(q.x-p.x)*60;b.vy=(q.y-p.y)*60;
   const hp=s.player.hp;w.projectiles(1/60);
   expect(b.life).toBe(0);expect(s.player.hp).toBe(hp);
  }
 });
 it(map+" routes a normal wave around rather than through its divider",()=>{
  const s=make(183),w=new World(s),[p,q]=mapTest.pair;
  Object.assign(s.player,{...q,invincible:99});
  const units=Array.from({length:4},(_,i)=>spawn(w,"crawler",{x:p.x+i*11,y:p.y+i*11})!);
  const first=units.map(e=>distance(e,q));
  for(let k=0;k<1600;k++)ai(w,1/60);
  for(let i=0;i<units.length;i++){
   expect(distance(units[i],q)).toBeLessThan(Math.min(150,first[i]));
   expect(terrainSegmentClear04(units[i],units[i],units[i].r,s.rocks)).toBe(true);
  }
 });
}

it("keeps randomized initial crystals out of all four old cavern spawn mouths without reseeding",()=>{
 const map="cavern",layout=CHAPTER_TERRAIN_04.cavern;
 for(let seed=1;seed<=64;seed++){
  const s=createRun("standard","ranger",seed*9481,undefined,undefined,map),rng=s.rng;
  initializeTerrain04(s,map);
  expect(s.rng).toBe(rng);
  expect(s.environment?.crystals.every(c=>layout.mouths.every(m=>distance(c,m)>125))).toBe(true);
  expect(s.rocks.filter(r=>r.terrainStructure04)).toHaveLength(terrainRocks04(map).filter(r=>r.terrainStructure04).length);
 }
});

it("proves each optimized core rectangle is wholly inside the real authored perimeter",()=>{
 // If a later art revision cuts this rectangle, the fast path may no longer bypass a geometric sweep.
 const box={left:650,right:2800,top:700,bottom:2800};
 for(const map of ["cavern","garden","castle"] as const){
  expect(terrainBoundaryFits04(map,{x:1700,y:1700},0)).toBe(true);
  const p=CHAPTER_PERIMETER_04[map];
  for(const [i,a] of p.entries()){
   const b=p[(i+1)%p.length];
   expect(
    Math.max(a.x,b.x)<box.left||Math.min(a.x,b.x)>box.right||
    Math.max(a.y,b.y)<box.top||Math.min(a.y,b.y)>box.bottom,
    map+" perimeter edge "+i+" has its AABB entirely outside the convex fast-path core"
   ).toBe(true);
  }
 }
});
