import {expect,it} from "vitest";
import {aliceDamage} from "../src/core/cavernPhysics";
import {createCavernBoss,cavernStep,cavernTell,type Arena} from "../src/core/cavernBoss";
const arena: Arena={player:{id:1,x:300,y:30,r:16},mobs:[{id:2,x:155,y:0,r:13}],obstacles:[
 {id:5,x:110,y:0,r:12,type:"crystal"},{id:6,x:250,y:0,r:25,type:"rock"},
]};
it("Titan destroys crystal before hitting solid rock, hits mob once, then stops and opens vulnerability",()=>{
 const s=createCavernBoss("titan",{x:0,y:0},2000);s.mode="strike";s.skill="charge";s.clock=510;
 const a=cavernStep(s,arena,.08),b=cavernStep(s,arena,.22);
 expect([...a,...b].filter(e=>e.type==="crystal")).toHaveLength(1);
 expect([...a,...b].filter(e=>e.type==="hit"&&e.target===2)).toHaveLength(1);
 expect(s.pos.x).toBeCloseTo(175);expect(s.mode).toBe("stun");expect(s.weak).toBeGreaterThan(s.clock);
});
it("Titan throws real temporary obstacle event, respects cap and breaks temporary obstacle on collision",()=>{
 const s=createCavernBoss("titan",{x:0,y:0},2000);s.mode="strike";s.skill="throw";s.target={x:120,y:0};
 expect(cavernStep(s,{...arena,obstacles:[]},.02).some(e=>e.type==="temporaryRock")).toBe(true);
 s.mode="strike";s.skill="throw";
 expect(cavernStep(s,{...arena,obstacles:Array.from({length:4},(_,id)=>({id,x:120,y:0,r:10,type:"temporary"}))},.02).some(e=>e.type==="temporaryRock")).toBe(false);
 s.mode="strike";s.skill="charge";s.clock=510;
 expect(cavernStep(s,{...arena,obstacles:[{id:7,x:110,y:0,r:18,type:"temporary"}]},.15)).toContainEqual({type:"temporaryBreak",id:7});
});
it("Alice blocks front; side bypasses, rear bonus and DoT are not redirected; does not restore broken shield",()=>{
 const s=createCavernBoss("alice",{x:0,y:0},100);
 expect(aliceDamage(s.shield!,s.pos,0,{x:90,y:0},20,"direct",true).body).toBeCloseTo(4.4);
 expect(aliceDamage(s.shield!,s.pos,0,{x:0,y:90},20,"direct",true).body).toBe(20);
 expect(aliceDamage(s.shield!,s.pos,0,{x:-90,y:0},20,"direct",true).body).toBe(25);
 expect(aliceDamage(s.shield!,s.pos,0,{x:90,y:0},20,"dot",true).body).toBe(20);
 expect(aliceDamage(s.shield!,s.pos,0,{x:90,y:0},200,"direct",true).brokenNow).toBe(true);
 expect(cavernStep(s,arena,.016)).toEqual([{type:"shieldBreak"}]);
 for(let i=0;i<480;i++)cavernStep(s,{...arena,obstacles:[]},1/60);
 expect(s.shield?.durability).toBe(0);
 expect(["combo","dance","flash"]).toContain(s.skill);
});
it("Alice's flash leaves a separate timed tell and only then emits the trail strike",()=>{
 const s=createCavernBoss("alice",{x:0,y:0},100);
 s.shield!.broken=true;s.overload=true;s.mode="strike";s.skill="flash";s.clock=350;
 const p={...arena.player,x:108,y:0};
 cavernStep(s,{player:p,mobs:[],obstacles:[]},.55);
 expect(cavernTell(s).some(z=>z.kind==="circle")).toBe(true);
 expect(cavernStep(s,{player:p,mobs:[],obstacles:[]},.44)).toEqual([]);
 cavernStep(s,{player:p,mobs:[],obstacles:[]},.15);
 expect(cavernStep(s,{player:p,mobs:[],obstacles:[]},.01).some(e=>e.type==="hit")).toBe(true);
});
