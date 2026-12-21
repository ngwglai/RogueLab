import {expect,it} from "vitest";
import {createCavernQaRun} from "../src/core/cavernWorld";
import {prismPath} from "../src/core/cavernQueen";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {validateRun} from "../src/services/storage";

it("keeps preview and damage path live across destroyed prism and limits splits",()=>{
 const s=createCavernQaRun(42);
 s.rocks=[{x:120,y:90,r:20,cavernObstacle:{id:55,owner:8,kind:"violet",hp:100,until:8}}];
 const rays=prismPath(s,{x:30,y:90},{x:1,y:0});
 expect(rays).toHaveLength(3);expect(rays[0].b.x).toBeCloseTo(100);
 s.rocks=[];
 expect(prismPath(s,{x:30,y:90},{x:1,y:0})).toHaveLength(1);
});
it("Queen uses real fourth wave and one-way threshold in strict World snapshot",()=>{
 const s=createCavernQaRun(62);s.wave=newWave(19,0);s.time=s.wave.duration-.01;s.bossIndex=3;
 const w=new World(s),input={x:0,y:0,aim:{x:2000,y:1800}};
 w.step(.03,input);
 const e=s.enemies.find(e=>e.bossOrdinal===4)!;
 expect(e.kind).toBe("crystalQueen");expect(e.cavernQueen?.phase).toBe(0);
 e.hp=e.maxHp*.34;w.step(.03,input);expect(e.cavernQueen?.phase).toBe(1);
 e.hp=e.maxHp*.64;w.step(.03,input);expect(e.cavernQueen?.phase).toBe(1);
 expect(validateRun(structuredClone(s), "cavern").enemies.find(x=>x.id===e.id)?.cavernQueen?.phase).toBe(1);
});

it("moving orbit emitter is a real timed rock, restores phase and loses its ray after authoritative damage",async()=>{
 const {queenOrbit}=await import("../src/core/cavernQueen");
 const {World}=await import("../src/core/world");
 const s=createCavernQaRun(62);s.wave=newWave(19,0);s.time=s.wave.duration-.01;s.bossIndex=3;
 const w=new World(s), input={x:0,y:0,aim:{x:2000,y:1800}};
 w.step(.03,input);
 const e=s.enemies.find(e=>e.cavernQueen)!;
 s.rocks=s.rocks.filter(r=>r.crystalId!==undefined);e.x=855;e.y=945;
 e.cavernQueen!.cycle=3;e.cavernQueen!.wait=0;
 w.step(.03,input);
 const first=s.rocks.find(r=>r.cavernObstacle?.kind==="orbit")!;
 expect(first).toBeDefined();
 const snapshot=validateRun(structuredClone(s), "cavern");
 const active=snapshot.rocks.find(r=>r.cavernObstacle?.id===first.cavernObstacle!.id)!;
 expect(active.cavernObstacle?.orbit).toEqual(first.cavernObstacle?.orbit);
 const prior={x:first.x,y:first.y};e.cavernQueen!.tell=0;e.cavernQueen!.active=1;
 w.step(.03,input);expect(first.x).not.toBe(prior.x);
 expect(queenOrbit(s,e,e.cavernQueen!).some(ray=>ray.a.x===first.x&&ray.a.y===first.y)).toBe(true);
 w.area(first,1,10000,"slash","bow");
 expect(s.rocks.some(x=>x.cavernObstacle?.id===first.cavernObstacle!.id)).toBe(false);
 expect(queenOrbit(s,e,e.cavernQueen!).some(ray=>ray.a.x===first.x&&ray.a.y===first.y)).toBe(false);
});
