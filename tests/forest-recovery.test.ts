import { expect,it } from "vitest";
import { createRun } from "../src/core/create";
import { World } from "../src/core/world";
import { ai,director } from "../src/core/director";
import { forestBossAI } from "../src/core/forestBoss";
import { paintForestBossReadability } from "../src/render/forestBossReadability";
import { forestBossForOrdinal,newWave } from "../src/core/waves";
import { activeForestSolids,forestAbsorptionLinks,forestRewind,startForestRewind,validateForestBossState } from "../src/core/forestGeometry";
function fixture(i:number){
 const w=new World(createRun("endless","ranger",4027));const s=w.s;
 s.ruleset="forest-sample-v1";s.wave=newWave(i*5-1,0);s.time=s.wave.duration;
 s.bossIndex=i-1;s.player.x=s.player.y=1800;s.nextEvent=1e9;
 director(w,0);
 return {w,s,e:s.enemies.find(x=>x.bossOrdinal===i)!};
}
it("actual director and initial AI: four real wave boundaries",()=>{
 for(const [i,k] of ["warden","wolfKing","witch","flora"].entries()){
  const {w,s,e}=fixture(i+1);
  expect(s.wave!.number).toBe((i+1)*5);expect(e.kind).toBe(k);
  ai(w,.016);expect(e.forestBoss?.initialized).toBe(true);
 }
 const sample=(seed:number)=>Array.from({length:40},(_,i)=>forestBossForOrdinal(i+5,"endless",seed));
 expect(sample(42)).toEqual(sample(42));expect(sample(43)).not.toEqual(sample(42));
});
it("true bramble identity, height-clock gate, destroys obstruction with damage",()=>{
 const {w,s,e}=fixture(1);e.phase=2;e.timer=0;
 ai(w,.01);expect(activeForestSolids(s)).toHaveLength(0);
 s.time+=.91;
 const [first]=activeForestSolids(s);expect(first).toBe(s.enemies.find(x=>x.id===first.id));
 first.hp=0;expect(activeForestSolids(s)).not.toContain(first);
});
it("rewind brakes, pauses, and returns through the actual corner",()=>{
 const f={points:[{x:0,y:0},{x:20,y:0},{x:20,y:25}]},p={x:20,y:25};
 startForestRewind(f);
 forestRewind(f,p,.36,150);forestRewind(f,p,.32,150);
 expect(p).toEqual({x:20,y:25});
 forestRewind(f,p,1,150);expect(p).toEqual({x:20,y:0});
 forestRewind(f,p,1,150);expect(p).toEqual({x:0,y:0});
});
it("wolf warning and charge share the actual obstacle hit and no lateral slide",()=>{
 const {w,s,e}=fixture(2);const p=s.player;
 e.x=p.x-96;e.y=p.y;e.timer=0;e.phase=0;
 s.rocks=[{x:e.x+e.r+46,y:p.y+5,r:20}];
 ai(w,.01);const z=s.zones.find(z=>z.kind==="forestBite")!;
 expect(z.r).toBe(e.r+16);expect(z.shape!.length).toBeLessThan(30);expect(z.shape!.halfAngle).toBeGreaterThan(0);
 ai(w,.58);ai(w,.22);expect(e.x).toBeCloseTo(z.x+z.shape!.length/2,5);expect(e.y).toBe(p.y);
 expect(validateForestBossState(JSON.parse(JSON.stringify(s)))).toBe(true);
 e.forestBoss!.dash!.length=-2;expect(validateForestBossState(JSON.parse(JSON.stringify(s)))).toBe(false);
});
it("only new live guards cancel a pending same-wolf roar",()=>{
 const {w,s,e}=fixture(2);ai(w,.01);
 expect(w.effects.some(fx=>fx.kind==="forestPackCall")).toBe(false);
 for(const g of s.enemies)if(g.behavior?.summonOwner===e.id)g.hp=0;
 e.phase=2;e.timer=0;ai(w,.01);
 const roar=s.zones.find(z=>z.kind==="forestLoneRoar")!;expect(roar.delay).toBeGreaterThan(0);
 expect(w.effects.some(fx=>fx.kind==="forestSummonCall")).toBe(true);
 expect(w.effects.some(fx=>fx.kind==="forestPackCall")).toBe(false);
 let color=0, warningLines=0, packDots=0;
 const ink={
   lineStyle(_size:number,rgb:number){color=rgb;return this;},
   lineBetween(){return this;},
   strokeCircle(){throw Error("unexpected summon ring");},
   strokeRect(){return this;},
   fillStyle(rgb:number){color=rgb;return this;},
   fillTriangle(){if(color===0xa8d8ff)warningLines++;if(color===0xb6e6ff)packDots++;return this;},
 } as unknown as Parameters<typeof paintForestBossReadability>[0];
 const paint=()=>paintForestBossReadability(ink,s,n=>n,n=>n,3600,3600,w.effects);
 paint();expect(warningLines).toBe(4);expect(packDots).toBe(0);
 s.time+=.64;w.tickEffects(.64);ai(w,.01);expect(roar.life).toBe(0);
 const alive=s.enemies.filter(g=>g.hp>0&&g.behavior?.summonOwner===e.id);
 expect(w.effects.find(fx=>fx.kind==="forestPackCall")?.r).toBe(alive.length);
 expect(alive.length).toBe(3);paint();expect(packDots).toBe(alive.length);
});
it("a capacity-refused wolf summon never depicts imaginary new guards",()=>{
 const {w,s,e}=fixture(2);ai(w,.01);
 for(const g of s.enemies)if(g.behavior?.summonOwner===e.id)g.hp=0;
 e.phase=2;e.timer=0;ai(w,.01);
 s.time+=.64;forestBossAI(w,e,.01,()=>undefined);
 expect(w.effects.some(fx=>fx.kind==="forestPackCall")).toBe(false);
 expect(s.enemies.some(g=>g.hp>0&&g.behavior?.summonOwner===e.id)).toBe(false);
});
it("absorption does not survive destruction of the linked plant",()=>{
 const {w,s,e}=fixture(4);ai(w,.01);
 const plant=s.enemies.find(x=>x.forestTarget?.owner===e.id)!;
 plant.forestTarget!.ready=s.time;e.phase=2;e.timer=0;ai(w,.01);
 expect(forestAbsorptionLinks(s)[0].to).toBe(plant);
 plant.hp=0;expect(forestAbsorptionLinks(s)).toHaveLength(0);
});
