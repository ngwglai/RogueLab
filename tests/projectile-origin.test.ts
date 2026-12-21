import { expect,it } from "vitest";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { advancedAI } from "../src/core/creatureAI";
import { World } from "../src/core/world";

it("keeps real hexer origin ID, status, trajectory, hit and reused object without actor payload",()=>{
  const w=new World(createRun("endless","ranger",2346));
  const p=w.s.player,e=spawn(w,"hexer",{x:p.x-90,y:p.y})!;
  const nextId=w.s.nextId;
  e.timer=0;
  advancedAI(w,e,1/60,0);
  const b=w.s.bullets[0]!;
  expect(w.s.nextId).toBe(nextId+1);
  expect(b).toMatchObject({id:e.id,x:e.x,y:e.y,vx:190,vy:0,status:"slow",life:6,damage:e.damage});
  expect(b).not.toHaveProperty("behavior"); expect(b).not.toHaveProperty("hp");
  p.invincible=0; // isolated hit fixture: normal startup grace unrelated to this trajectory.
  const hp=p.hp;
  w.projectiles(1/60);
  expect(b.x).toBeGreaterThan(e.x); expect(b.life).toBeCloseTo(6-1/60);
  for(let i=0;i<45&&p.hp===hp;i++)w.projectiles(1/60);
  expect(p.hp).toBeLessThan(hp);
  expect(w.bulletPool).toContain(b);
  const allocated=w.s.nextId;
  w.shoot({x:p.x,y:p.y},{x:0,y:1},18,"arrow","ranger");
  expect(w.s.bullets[0]).toBe(b);
  expect(b).toMatchObject({id:allocated,vx:0,vy:490,life:1.5,damage:18,enemy:false});
  expect(b).not.toHaveProperty("status"); expect(b).not.toHaveProperty("behavior");
});

it("does not replace supplied delayed/rewind fields, and explicit options retain final ID precedence",()=>{
  const w=new World(createRun("endless","ranger",2346)),p=w.s.player;
  const e=spawn(w,"hexer",{x:p.x-90,y:p.y})!;
  const motion={wait:0.25,turn:0.15,track:0.1,bounces:1,owner:e.id};
  const forestFlight={points:[{x:e.x,y:e.y}]};
  const nextId=w.s.nextId;
  w.shoot(e,{x:0,y:1},13,"enemy","test",true,{id:904,motion,forestFlight,status:"curseCooldown"});
  const b=w.s.bullets[0]!;
  expect(b.id).toBe(904); expect(w.s.nextId).toBe(nextId+1);
  expect(b.motion).toBe(motion); expect(b.forestFlight).toBe(forestFlight);
  w.projectiles(1/60);
  expect({x:b.x,y:b.y}).toEqual({x:e.x,y:e.y});
  expect(b.motion!.wait).toBeCloseTo(.25-1/60);
});
