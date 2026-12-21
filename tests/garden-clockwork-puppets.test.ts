import {expect,it} from "vitest";
import {newNicole,stepNicole} from "../src/core/gardenClockwork";
import {newAili,damageAili,stepAili} from "../src/core/gardenPuppeteer";
import type {GardenArena} from "../src/core/gardenEncounters";
const arena:GardenArena={player:{id:100,x:202,y:200,r:16,hp:100,maxHp:100,vx:160,vy:0},normal:[
 {id:101,x:280,y:205,r:14,hp:100,maxHp:100},
 {id:102,x:280,y:272,r:14,hp:100,maxHp:100},
],rocks:[],size:900};
it("moving player can redirect a box and cross pattern hits arms but not empty diagonals",()=>{
 const n=newNicole(103,{x:520,y:450},100);n.clock=8;
 n.boxes=[{id:1,kind:"blue",p:{x:210,y:200},vx:0,vy:0,fuse:.045,chain:0,hp:35,armed:true,kickUntil:0}];
 const res=stepNicole(n,arena,.06,{from:{x:192.4,y:200},to:{x:202,y:200},velocity:{x:160,y:0}}).find(x=>x.type==="blast");
 expect(res?.at.x).toBeGreaterThan(220);
 expect(res?.targets).toContain(101);expect(res?.targets).not.toContain(102);
});
it("fast-forward preserves reaction floor and windup suspends motion until power replenishes",()=>{
 const n=newNicole(103,{x:520,y:450},100);n.turn=2;n.mode="telltale";n.clock=.01;
 n.boxes=[{id:1,kind:"red",p:{x:500,y:500},vx:0,vy:0,fuse:.9,chain:0,hp:35,armed:true,kickUntil:0}];
 stepNicole(n,arena,.02);expect(n.boxes[0].fuse).toBeGreaterThanOrEqual(.62);
 n.power=0;const x=n.x;stepNicole(n,arena,.1);expect(n.mode).toBe("wind");
 expect(n.x).toBe(x);
 for(let i=0;i<29;i++)stepNicole(n,arena,.1);
 expect(n.power).toBeGreaterThan(0);
});
it("killing a possessed host conserves remaining Aili HP and forces vulnerable return",()=>{
 const s=newAili(12,{x:100,y:100},1000), puppet={id:1,role:"bear" as const,p:{x:155,y:150},hp:78,max:90,timer:5,severed:false,fuse:0};
 s.puppets=[puppet];s.hp=420;s.phase=1;s.possess=1;
 expect(damageAili(s,19)).toBe(false);
 expect(damageAili(s,85,1)).toBe(true);expect(s.hp).toBe(335);
 expect(stepAili(s,arena,.05)).toContainEqual({kind:"soul"});
 expect(s.possess).toBeUndefined();expect(s.weak).toBe(2.6);
});
it("severing tethered puppet releases pull; finale does not resummon",()=>{
 const s=newAili(12,{x:100,y:100},1000);
 s.puppets=[{id:1,role:"knight",p:{x:560,y:118},hp:70,max:90,timer:5,severed:false,fuse:0}];
 s.link={to:1,ttl:3};
 expect(stepAili(s,arena,.05).some(x=>x.kind==="pull")).toBe(true);
 damageAili(s,100,1);
 expect(stepAili(s,arena,.05).some(x=>x.kind==="pull")).toBe(false);
 s.hp=195;expect(stepAili(s,arena,.05)).toContainEqual({kind:"finale",ids:[]});
 expect(s.puppets).toHaveLength(0);
});

it("Aili finale attacks only surviving puppets; empty finale creates no workshop or replacement",()=>{
 const full=newAili(12,{x:120,y:120},1000),
   empty=newAili(13,{x:120,y:120},1000);
 full.hp=empty.hp=199;
 full.puppets=[
  {id:5,role:"archer",p:{x:155,y:155},hp:60,max:95,timer:5,severed:false,fuse:0},
  {id:6,role:"bear",p:{x:185,y:155},hp:60,max:135,timer:5,severed:false,fuse:0},
  {id:7,role:"knight",p:{x:185,y:200},hp:0,max:150,timer:5,severed:false,fuse:0},
 ];
 expect(stepAili(full,arena,.05)).toContainEqual({kind:"finale",ids:[5,6]});
 expect(stepAili(empty,arena,.05)).toContainEqual({kind:"finale",ids:[]});
 const attackIds=(s:typeof full)=>Array.from({length:12},()=>stepAili(s,arena,.1))
    .flat().flatMap(e=>e.kind==="puppetAttack"&&e.enhanced?[e.id]:[]);
 expect(attackIds(full)).toEqual([5,6]);
 expect(attackIds(empty)).toEqual([]);
 expect(empty.shops).toHaveLength(0);expect(empty.puppets).toHaveLength(0);
});
