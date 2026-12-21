import {existsSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {expect,it} from "vitest";
import {createCastleBossQaRun} from "../src/core/castleBossQaFixture";
import {worldCastleNotices} from "../src/core/castleBossWorld";
import {World} from "../src/core/world";
import {projectCastleMark} from "../src/render/castleMarkReadability";
import {decodeCastleBossQa} from "../src/services/castleBossQaStorage";
import type {Input,Vec} from "../src/core/types";

const dt=1/60, idle:Input={x:0,y:0,aim:{x:1800,y:1800}};
function fixture(name:string,value:unknown){
 const path=process.env.CASTLE_K11_FIXTURE_DIR;
 if(path&&existsSync(path))writeFileSync(resolve(path,name+".json"),JSON.stringify(value),{flag:"wx"});
}
const sq=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
function encounter(wave:number,reduce:number){
 const s=createCastleBossQaRun(wave,4027);
 const w=new World(s);
 let e=s.enemies.find(x=>x.bossOrdinal===wave/5);
 for(let i=0;i<390&&!e;i++){w.step(dt,idle);e=s.enemies.find(x=>x.bossOrdinal===wave/5);}
 if(!e)throw Error("expected natural ordered encounter");
 w.damage(e,e.maxHp*reduce,"bow",false,s.player);
 return {s,w,e};
}
it("naturally wounded painter publishes all real colored patches with an unblocked way out",()=>{
 const {s,w,e}=encounter(5,.64), b=e.castleBoss;
 if(b?.kind!=="eina")throw Error("wrong encounter");
 const walk:Input={x:0,y:-1,aim:idle.aim};
 for(let i=0;i<1500&&b.aim?.kind!=="flood";i++)w.step(dt,i%160<34?walk:idle);
 const warnings=worldCastleNotices(s).filter(x=>x.keys.startsWith("flood:"));
 expect(b.phase).toBe(1);expect(warnings.length).toBeGreaterThanOrEqual(6);
 expect([...new Set(warnings.map(x=>x.keys))].sort()).toEqual(["flood:blue","flood:red","flood:yellow"]);
 const p={x:s.player.x,y:s.player.y},floor=s.rocks;
 let escape=-1;
 for(let d=0;d<8;d++){
  const a=d*Math.PI/4;
  if([32,64,96,128,160].every(r=>{
   const q={x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r};
   return q.x>16&&q.y>16&&q.x<3584&&q.y<3584&&floor.every(o=>sq(q,o)>o.r+16)&&
    warnings.every(o=>sq(q,o.p)>o.r+16);
  })){escape=d;break;}
 }
 expect(escape).toBeGreaterThanOrEqual(0);
 fixture("eina-flood",{run:decodeCastleBossQa(JSON.parse(JSON.stringify(s))),escape});
 const existing=new Set(b.pigment.map(x=>x.id));
 const input={...idle,x:Math.cos(escape*Math.PI/4),y:Math.sin(escape*Math.PI/4)};
 for(let i=0;i<65&&b.aim?.kind==="flood";i++)w.step(dt,input);
 const landed=b.pigment.filter(x=>!existing.has(x.id));
 expect(landed).toHaveLength(warnings.length);
 for(const x of landed)expect(warnings.some(z=>z.keys==="flood:"+x.color&&sq(x.p,z.p)<.001&&z.r===x.r)).toBe(true);
 expect(sq(s.player,p)).toBeGreaterThan(40);
});
it("same real safe-side cast survives save/reload, reachable wrong side takes an actual hit",()=>{
 const {s,w,e}=encounter(20,.37), b=e.castleLate;
 if(b?.kind!=="selena")throw Error("wrong encounter");
 for(let i=0;i<1100&&b.pending?.kind!=="mark";i++){
  const p=s.player,d=sq(p,e);
  w.step(dt,d>94?{...idle,x:(e.x-p.x)/d,y:(e.y-p.y)/d}:idle);
 }
 expect(b.phase).toBe(1);
 const z=b.pending!;
 expect(z.kind).toBe("mark");
 const tell=worldCastleNotices(s).find(x=>x.keys==="selena-mark")!;
 expect(tell.center).toEqual(z.p);
 const before=JSON.stringify(b);
 expect(tell.center).toEqual({x:e.x,y:e.y});
 const view={center:{x:s.player.x,y:s.player.y},width:360,height:220};
 const marks=projectCastleMark(z.p,z.dir,view)!;
 expect(marks).toBeDefined();
 for(const [q,sign] of [[marks.sun,1],[marks.moon,-1]] as const){
  expect(Math.abs(q.x-s.player.x)).toBeLessThan(166);
  expect(Math.abs(q.y-s.player.y)).toBeLessThan(96);
  expect(((q.x-z.p.x)*z.dir.x+(q.y-z.p.y)*z.dir.y)*sign).toBeCloseTo(44);
 }
 expect(projectCastleMark(z.p,z.dir,{...view,center:{x:z.p.x+z.dir.x*800,y:z.p.y+z.dir.y*800}})).toBeUndefined();
 expect(JSON.stringify(b)).toBe(before);
 // Controlled hazard receipt removes unrelated mobs after the genuine warning already exists.
 // The same frozen map/capsule/clock/aim/owner are shared by both player-input arms.
 const sandbox=JSON.parse(JSON.stringify(s));
 sandbox.enemies=sandbox.enemies.filter((x:{id:number})=>x.id===e.id);
 sandbox.bullets=sandbox.bullets.filter((x:{motion?:{owner:number}})=>x.motion?.owner===e.id);
 sandbox.zones=sandbox.zones.filter((x:{shape?:{owner:number}})=>x.shape?.owner===e.id);
 const save=JSON.stringify(decodeCastleBossQa(sandbox));
 fixture("selena-mark",{run:JSON.parse(save),center:tell.center,heading:tell.heading,mark:z.mark});
 const run=(wrong:boolean)=>{
  const a=decodeCastleBossQa(JSON.parse(save)),player=a.player;
  const f=new World(a), n=z.mark==="moon"?1:-1;
  const harms:number[]=[];
  const apply=f.hurt.bind(f);
  f.hurt=(amount:number)=>{
   const before=player.hp+player.shield;apply(amount);
   if(amount===29)harms.push(before-player.hp-player.shield);
  };
  for(let i=0;i<120;i++){
   const delta=(player.x-z.p.x)*z.dir.x+(player.y-z.p.y)*z.dir.y;
   const move=wrong&&n*delta<35;
   f.step(dt,move?{...idle,x:z.dir.x*n,y:z.dir.y*n}:idle);
   const actor=a.enemies.find(x=>x.id===e.id)?.castleLate;
   if(actor?.kind==="selena"&&actor.pending?.fired) break;
  }
  const delta=(player.x-z.p.x)*z.dir.x+(player.y-z.p.y)*z.dir.y;
  expect(Math.sign(delta)).toBe(wrong?n:-n);
  return {harms,speed:a.environment?.buffs.some(x=>x.kind==="speed")};
 };
 const keep=run(false),cross=run(true);
 expect(keep.speed).toBe(true);expect(keep.harms).toHaveLength(0);
 expect(cross.speed).toBe(false);expect(cross.harms).toHaveLength(1);expect(cross.harms[0]).toBeGreaterThan(27);
});
