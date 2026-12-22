import {FOREST_RULESET} from "../src/core/forestCombatState";
import {it,expect} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {initializeTerrain04} from "../src/core/chapterTerrain04";
import {RangerGait04,V04_RANGER_PHASES,V04_RANGER_STRIDE} from "../src/render/v04RangerGait";
it("samples exact 60Hz World player displacement in straight, diagonal, turned and stopped sections",()=>{
 const s=createRun("standard","ranger",4027,undefined,undefined,"forest");
 initializeTerrain04(s,"forest"); const w=new World(s), g=new RangerGait04();
 const steps=(x:number,y:number,count:number)=>Array.from({length:count},()=>{
  const p={x:s.player.x,y:s.player.y};
  w.step(1/60,{x,y});
  const dx=s.player.x-p.x,dy=s.player.y-p.y;
  const state=JSON.stringify(w.s); g.observe(dx,dy);expect(JSON.stringify(w.s)).toBe(state);
  return {frame:g.frame,eligible:g.eligible,dx,dy};
 });
 const straight=steps(1,0,40);
 expect(new Set(straight.map(p=>p.frame)).size).toBeGreaterThan(7);
 expect(straight.every(p=>p.eligible&&Math.abs(p.dy)<1e-6)).toBe(true);
 let sum=0;
 for(const [i,p] of straight.entries()){
  if(i)sum+=p.dx;
  const pInCycle=((sum%V04_RANGER_STRIDE)+V04_RANGER_STRIDE)%V04_RANGER_STRIDE;
  const rounded=p.frame*V04_RANGER_STRIDE/V04_RANGER_PHASES;
  const err=Math.min(Math.abs(pInCycle-rounded),V04_RANGER_STRIDE-Math.abs(pInCycle-rounded));
  expect(err).toBeLessThan(V04_RANGER_STRIDE/V04_RANGER_PHASES/2+1e-6);
 }
 expect(steps(-1,0,1)[0].frame%8).toBe(0);
 expect(steps(1,1,12).every(p=>!p.eligible)).toBe(true);
 expect(steps(0,0,6).every(p=>p.dx===0&&p.dy===0&&!p.eligible)).toBe(true);
});

it.each(["warrior","forest-meilu","forest-luna","forest-feiye"] as const)(
 "%s obeys actual World side movement and never selects side gait for other turns",role=>{
  const s=createRun("standard",role,4027,undefined,undefined,"forest",FOREST_RULESET);
  initializeTerrain04(s,"forest");const w=new World(s),g=new RangerGait04();
  const step=(x:number,y:number)=>{
   const px=s.player.x,py=s.player.y;
   w.step(1/60,{x,y});
   g.observe(s.player.x-px,s.player.y-py);
   return g.frame;
  };
  const frames=Array.from({length:40},()=>step(1,0));
  expect(new Set(frames).size).toBeGreaterThan(7);
  expect(step(-1,0)%8).toBe(0);
  step(0,-1);expect(g.eligible).toBe(false);
  step(1,1);expect(g.eligible).toBe(false);
  step(0,0);expect(g.moving).toBe(false);
 });

it("advances independently articulated visual rhythm on vertical and diagonal World observations without promising a planted shoe",()=>{
 const s=createRun("standard","ranger",4029,undefined,undefined,"forest");
 initializeTerrain04(s,"forest");const w=new World(s),g=new RangerGait04();
 for(const input of [{x:0,y:1},{x:-1,y:1}]){
  const frames=new Set<number>();
  for(let i=0;i<32;i++){
   const px=s.player.x,py=s.player.y;
   w.step(1/60,input);g.observe(s.player.x-px,s.player.y-py);frames.add(g.frame);
   expect(g.gaitMode).toBe("rhythm");expect(g.eligible).toBe(false);
  }
  expect(frames.size).toBeGreaterThan(7);
 }
 g.observe(0,0);expect(g.gaitMode).toBe("none");
});
