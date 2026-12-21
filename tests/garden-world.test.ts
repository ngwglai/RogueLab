import { expect,it } from "vitest";
import {createGardenQaRun,gardenWorldTick,gardenPlayerTick} from "../src/core/gardenWorld";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {spawn} from "../src/core/director";
import {saveRun,validateRun} from "../src/services/storage";
import type {Mimi,Pudding} from "../src/core/gardenEncounters";
function start(i:number,qa=true){
 const s=qa?createGardenQaRun(43):createRun("endless","ranger",43,undefined,"ward","garden");
 s.wave=newWave(i*5-1,0);s.time=s.wave.duration-.01;s.bossIndex=i-1;
 const w=new World(s);w.step(.03,{x:0,y:0,aim:{x:2100,y:1800}});
 return {s,w,e:s.enemies.find(x=>x.bossOrdinal===i)!};
}
it("isolates the two new authoritative wave spawns and normal save boundary",()=>{
 expect(start(1,false).e.kind).toBe("witch");
 expect(start(1).e.kind).toBe("mimi");
 const {s,e}=start(2);
 expect(e.kind).toBe("pudding");
 expect(validateRun(structuredClone(s),"garden").enemies.find(x=>x.id===e.id)?.gardenBoss?.kind).toBe("pudding");
 expect(()=>saveRun(s)).toThrow();
});
it("picking up actual Mimi poison and bomb queues timed real player damage",()=>{
 const {s,w,e}=start(1),m=e.gardenBoss as Mimi,p=s.player;
 m.drops=[{id:m.serial++,p:{x:p.x,y:p.y},kind:"poison",ttl:7},{id:m.serial++,p:{x:p.x,y:p.y},kind:"bomb",ttl:7}];
 gardenWorldTick(w,e,.025,spawn);
 expect(s.gardenPlayer?.poison).toBe(3);expect(s.gardenPlayer?.bomb).toBe(.72);
 const hp=p.hp;p.invincible=0;
 gardenPlayerTick(w,.45);expect(p.hp).toBe(hp-6);
 p.invincible=0;gardenPlayerTick(w,.3);expect(p.hp).toBe(hp-30);
});
it("Pudding consumes and settles the real monster once instead of double death loot",()=>{
 const {s,w,e}=start(2),q=e.gardenBoss as Pudding;
 e.x=400;e.y=400;q.fullness=94;q.move="vacuum";q.stage="active";q.timer=1;q.dir={x:1,y:0};
 const ordinary=spawn(w,"crawler",{x:450,y:400})!;
 const from=s.player.xp;
 gardenWorldTick(w,e,.025,spawn);
 expect(ordinary.hp).toBe(0);expect(q.move).toBe("stuffed");
 const purse=q.purse.xp;expect(purse).toBeGreaterThan(0);
 w["settleDeaths"]();expect(s.player.xp).toBe(from);
 q.timer=.02;gardenWorldTick(w,e,.025,spawn);expect(s.player.xp).toBe(from+purse);
 w["settleDeaths"]();expect(s.player.xp).toBe(from+purse);
});
it("cream inertia is only applied after touching the active fan or residue",()=>{
 const {s,w,e}=start(2),q=e.gardenBoss as Pudding;
 e.x=200;e.y=200;q.fullness=60;q.move="cream";q.stage="active";q.timer=1;q.dir={x:1,y:0};
 s.player.x=155;s.player.y=220;gardenWorldTick(w,e,.025,spawn);expect(s.gardenPlayer?.inertia).toBe(undefined);
 s.player.x=280;s.player.y=200;gardenWorldTick(w,e,.025,spawn);expect(s.gardenPlayer?.inertia).toBeGreaterThan(0);
});

it("late real garden waves stage distinct live actors, while ordinary garden is unchanged",()=>{
 expect(start(3).e.kind).toBe("nicole");expect(start(4).e.kind).toBe("aili");
 expect(start(3,false).e.kind).toBe("mirrorMaiden");
});
it("a Nicole box is a real target and destroying it prevents its later hit",()=>{
 const {s,w,e}=start(3);
 const n=e.gardenNicole!;
 n.boxes=[{id:n.next++,kind:"red",p:{x:s.player.x,y:s.player.y},vx:0,vy:0,
   fuse:.48,chain:0,hp:21,armed:true,kickUntil:0} as typeof n.boxes[number]];
 gardenWorldTick(w,e,.025,spawn);
 const target=s.enemies.find(x=>x.gardenProp?.type==="box")!;
 expect(target).toBeDefined();
 w.damage(target,10000,"bow",false,{x:target.x-50,y:target.y});
 expect(target.hp).toBeLessThanOrEqual(0);
 const hp=s.player.hp;
 for(let i=0;i<30;i++)gardenWorldTick(w,e,.025,spawn);
 expect(n.boxes).toHaveLength(0);expect(s.player.hp).toBe(hp);
});
it("Aili's possessed puppet is real damage authority and cannot refresh original boss HP",()=>{
 const {s,w,e}=start(4),a=e.gardenAili!;
 e.hp=e.maxHp*.43;a.phase=1;
 const id=a.serial++;a.puppets=[{id,role:"bear",p:{x:420,y:420},hp:60,max:135,timer:5,severed:false,fuse:0}];
 a.possess=id;gardenWorldTick(w,e,.025,spawn);
 const puppet=s.enemies.find(x=>x.gardenProp?.type==="puppet")!;
 const hp=e.hp;
 w.damage(e,28,"bow",false,{x:e.x-50,y:e.y});expect(e.hp).toBe(hp);
 w.damage(puppet,17,"bow",false,{x:puppet.x-50,y:puppet.y});expect(e.hp).toBeLessThan(hp);
 expect(validateRun(structuredClone(s),"garden").enemies.find(x=>x.id===e.id)?.gardenAili?.possess).toBe(id);
});

it("real lethal host hit returns Aili to her original body with a vulnerability window",()=>{
 const {s,w,e}=start(4), a=e.gardenAili!;
 e.hp=e.maxHp*.48;a.phase=1;
 const id=a.serial++;a.puppets=[{id,role:"bear",p:{x:420,y:420},hp:2,max:135,timer:7,severed:false,fuse:0}];
 a.possess=id;gardenWorldTick(w,e,.025,spawn);
 const puppet=s.enemies.find(x=>x.gardenProp?.type==="puppet")!;
 const before=e.hp;
 w.damage(puppet,15,"bow",false,{x:puppet.x-50,y:puppet.y});
 expect(puppet.hp).toBeLessThanOrEqual(0);expect(e.hp).toBeLessThan(before);
 gardenWorldTick(w,e,.025,spawn);w["settleDeaths"]();
 expect(a.possess).toBeUndefined();expect(a.weak).toBeGreaterThan(2);
 expect(validateRun(structuredClone(s),"garden").enemies.find(x=>x.id===e.id)?.gardenAili?.possess).toBeUndefined();
});
it("only dedicated garden codec accepts a garden snapshot; ordinary slot blocks it",async()=>{
 const {decodeGardenQa}=await import("../src/services/gardenQaStorage");
 expect(decodeGardenQa(createGardenQaRun(44)).gardenQa).toBe(1);
 expect(()=>decodeGardenQa(createRun("endless","ranger",44,undefined,"ward","garden"))).toThrow();
});

it("serializes Nicole immediately after ordinary wave admission and across her first overt telltale without recursive enemy state",async()=>{
 const {decodeGardenQa}=await import("../src/services/gardenQaStorage");
 const {s,w,e}=start(3);
 expect(e.gardenNicole?.mode).toBe("hunt");
 expect(Object.keys(e.gardenNicole!.aim).sort()).toEqual(["x","y"]);
 expect(Object.keys(e.gardenNicole!)).not.toContain("kind");
 const initial=decodeGardenQa(JSON.parse(JSON.stringify(s)));
 expect(initial.enemies.find(x=>x.id===e.id)?.gardenNicole?.aim).toEqual(e.gardenNicole!.aim);
 const cyclic=structuredClone(s), actor=cyclic.enemies.find(x=>x.id===e.id)!;
 actor.gardenNicole!.aim=actor;
 expect(()=>decodeGardenQa(cyclic)).toThrow();
 for(let i=0;i<140&&e.gardenNicole?.mode==="hunt";i++) w.step(.01,{x:0,y:0});
 expect(e.gardenNicole?.mode).toBe("telltale");
 expect(decodeGardenQa(JSON.parse(JSON.stringify(s))).enemies.find(x=>x.id===e.id)?.gardenNicole?.mode).toBe("telltale");
});

it("Aili detached state retains only coordinates on the first real spawn",async()=>{
 const {decodeGardenQa}=await import("../src/services/gardenQaStorage");
 const {s,e}=start(4);
 expect(Object.keys(e.gardenAili!.aim).sort()).toEqual(["x","y"]);
 expect(Object.keys(e.gardenAili!)).not.toContain("kind");
 expect(decodeGardenQa(JSON.parse(JSON.stringify(s))).enemies.find(x=>x.id===e.id)?.gardenAili?.aim).toEqual(e.gardenAili!.aim);
});

it("preserves Mimi's one actual roller hit across JSON save and refuses a nonplayer sentinel",async()=>{
 const {decodeGardenQa}=await import("../src/services/gardenQaStorage");
 const {s,w,e}=start(1),m=e.gardenBoss as Mimi;
 m.rolls=[{id:m.serial++,p:{x:s.player.x,y:s.player.y},v:{x:100,y:0},ttl:4.8,bounces:0,hit:[]}];
 const hp=s.player.hp;s.player.invincible=0;s.player.shield=0;w.step(.01,{x:0,y:0});expect(s.player.hp).toBe(hp-18);
 expect(m.rolls[0].hit).toEqual([0]);expect(m.rolls[0].ttl).toBeGreaterThan(4);
 const restored=decodeGardenQa(JSON.parse(JSON.stringify(s)));
 const player=restored.player;player.invincible=0;player.regen=0;
 new World(restored).step(.01,{x:0,y:0});
 expect(player.hp).toBe(hp-18);
 const wrong=structuredClone(restored);(wrong.enemies.find(x=>x.id===e.id)!.gardenBoss as Mimi).rolls[0].hit=[1];
 expect(()=>decodeGardenQa(wrong)).toThrow();
});

it("the same timed Nicole box explodes naturally without input, but an actual World frost cast kills it permanently",()=>{
 const arms=(strike:boolean)=>{
  const {s,w,e}=start(3),n=e.gardenNicole!;
  s.player.invincible=0;s.player.shield=0;s.player.regen=0;
  s.player.weapons={};s.player.cooldowns=[0,0,0];s.player.skills=["ice","ward","storm"];
  n.clock=8;e.x=350;e.y=350;
  const id=n.next++;
  n.boxes=[{id,kind:"red",p:{x:s.player.x+15,y:s.player.y},vx:0,vy:0,fuse:.43,chain:0,hp:8,armed:true,kickUntil:0}];
  const hp=s.player.hp;
  const step=(input=false)=>w.step(.02,{x:0,y:0,aim:{x:s.player.x+15,y:s.player.y},skills:[input,false,false]});
  step(strike);
  expect(n.boxes.find(x=>x.id===id)?.hp).toBe(strike?0:8);
  for(let i=0;i<31;i++)step();
  expect(n.boxes.some(x=>x.id===id)).toBe(false);
  expect(s.enemies.some(x=>x.gardenProp?.local===id)).toBe(false);
  return hp-s.player.hp;
 };
 expect(arms(false)).toBe(22);expect(arms(true)).toBe(0);
});

it("a real World cast cannot re-create Aili's lethal puppet; only actual puppet HP reaches the host",()=>{
 const {s,w,e}=start(4),a=e.gardenAili!;
 e.hp=e.maxHp*.42;a.phase=1;a.clock=9;
 s.player.weapons={};s.player.cooldowns=[0,0,0];s.player.skills=["ice","ward","storm"];
 const id=a.serial++;
 a.puppets=[{id,role:"bear",p:{x:s.player.x+25,y:s.player.y},hp:17,max:135,timer:5,severed:false,fuse:0}];a.possess=id;
 const before=e.hp;
 w.step(.02,{x:0,y:0,aim:{x:s.player.x+25,y:s.player.y},skills:[true,false,false]});
 expect(e.hp).toBe(before-17);expect(a.puppets[0].hp).toBe(0);
 w.step(.02,{x:0,y:0});w.step(.02,{x:0,y:0});
 expect(e.hp).toBe(before-17);expect(a.possess).toBeUndefined();expect(a.weak).toBeGreaterThan(2);
 expect(s.enemies.some(x=>x.gardenProp?.owner===e.id)).toBe(false);
});

it("Nicole boxes move only when the real voluntary World displacement contacts them, never facing or a stopped wall input",async()=>{
 const {decodeGardenQa}=await import("../src/services/gardenQaStorage");
 const {s,w,e}=start(3),n=e.gardenNicole!,p=s.player;
 e.x=350;e.y=350;n.clock=8;p.x=1850;p.y=1800;p.dx=1;p.dy=0;
 const id=n.next++;
 n.boxes=[{id,kind:"red",p:{x:p.x-24,y:p.y},vx:0,vy:0,fuse:2,chain:0,hp:34,armed:true,kickUntil:0}];
 const box=n.boxes[0],startX=box.p.x;
 w.step(.02,{x:0,y:0});expect(box.p.x).toBe(startX);expect(box.kickUntil).toBe(0);
 p.dx=1;p.dy=0;
 const oldX=p.x;w.step(.02,{x:-1,y:0});
 expect(p.x).toBeLessThan(oldX);expect(box.vx).toBeLessThan(0);
 const saved=decodeGardenQa(JSON.parse(JSON.stringify(s)));
 const reopened=saved.enemies.find(x=>x.id===e.id)!.gardenNicole!.boxes[0],lock=box.kickUntil,oldSpeed=Math.abs(reopened.vx);
 new World(saved).step(.02,{x:-1,y:0});
 expect(reopened.kickUntil).toBe(lock);expect(Math.abs(reopened.vx)).toBeLessThan(oldSpeed);

 p.x=16;p.y=1800;box.p={x:39,y:1800};box.vx=box.vy=box.kickUntil=0;
 w.step(.02,{x:-1,y:0});
 expect(p.x).toBe(16);expect(box.p.x).toBe(39);expect(box.kickUntil).toBe(0);
});

it("does not admit a garden-only enemy into release even without its QA state",()=>{
  const {s,e}=start(1);
  const ordinary=createRun("endless","ranger",43,undefined,"ward","garden");
  const plain=structuredClone(e);
  delete plain.gardenBoss;
  ordinary.nextId=s.nextId;
  ordinary.enemies.push(plain);
  expect(()=>validateRun(ordinary)).toThrow();
});
