import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {bossMotionFor04,bossMotionRetirees04,noteBossMotion04} from "../src/core/chapterBossMotion04";
import {v04BossAction,v04BossRetirees} from "../src/render/v04BossArt";
import {stepVisualEvents04} from "../src/core/chapterVisualEvents04";
import {createGardenQaRun,gardenWorldTick} from "../src/core/gardenWorld";
import {newWave} from "../src/core/waves";
import {forestBossAI} from "../src/core/forestBoss";
import type {Pudding} from "../src/core/gardenEncounters";

const aim={x:2000,y:1800};
const mark="chapter-terrain-04-v1" as const;
it("Tina waits for the existing delayed bullet's real movement, not allocation or duration guess",()=>{
 const s=createRun("standard","ranger",71),w=new World(s);
 s.chapterTerrain04=mark;s.rocks=[];s.player.x=2000;s.player.y=1800;
 const a=spawn(w,"witch",{x:1750,y:1800})!;
 expect(bossMotionFor04(s,a)?.stage).toBe("arrive");
 const direction={x:-1,y:0};
 expect(w.shoot({x:a.x,y:a.y},direction,15,"enemy","witch",true,
  {life:2,forestFlight:{points:[{x:a.x,y:a.y}]},motion:{owner:a.id,wait:.03,turn:0,track:0,bounces:0}})).toBe(true);
 expect(bossMotionFor04(s,a)?.stage).toBe("prepare");
 const b=s.bullets[0],x=b.x;w.projectiles(.04);expect(b.x).toBe(x);
 expect(bossMotionFor04(s,a)?.stage).not.toBe("release");
 w.projectiles(.04);
 expect(b.x).toBeLessThan(x);
 expect(bossMotionFor04(s,a)).toMatchObject({stage:"release",owner:a.id});
 const id="forest.enemy.witch.v04-release";
 expect(v04BossAction(s,a,"forest.enemy.witch",true,k=>k===id)).toMatchObject({id,flip:true});
 expect(v04BossAction(s,a,"garden.enemy.witch",true,()=>true)).toBeUndefined();
 expect(v04BossAction(s,a,"forest.enemy.witch",true,()=>false)).toBeUndefined();
 expect(v04BossAction(s,a,"forest.enemy.witch",false,()=>true)).toBeUndefined();
 s.time+=.29;expect(bossMotionFor04(s,a)).toBeUndefined();
});
it("Flora uses a real successful plant; actor damage settlement retires exactly once",()=>{
 const s=createRun("standard","ranger",71),w=new World(s);
 s.chapterTerrain04=mark;s.rocks=[];const a=spawn(w,"flora",{x:1750,y:1800})!;
 a.timer=10;forestBossAI(w,a,.033,spawn);
 expect(s.enemies.filter(x=>x.forestTarget?.owner===a.id)).toHaveLength(1);
 expect(bossMotionFor04(s,a)?.stage).toBe("release");
 w.damage(a,1e8,"bow",false,{x:1650,y:1800});w["settleDeaths"]();w["settleDeaths"]();
 expect(bossMotionFor04(s,a)).toBeUndefined();
 expect([...bossMotionRetirees04(s)]).toMatchObject([{role:"flora",owner:a.id,stage:"defeat"}]);
 expect([...v04BossRetirees(s,true,x=>x==="forest.enemy.flora.v04-defeat")]).toHaveLength(1);
 expect([...v04BossRetirees(s,true,()=>false)]).toHaveLength(0);
 expect([...bossMotionRetirees04(structuredClone(s))]).toHaveLength(0);
 for(let i=0;i<10;i++)stepVisualEvents04(s,.1);
 expect([...v04BossRetirees(s,true,()=>true)]).toHaveLength(0);
});
function garden(n:number){
 const s=createGardenQaRun(43);
 s.wave=newWave(n*5-1,0);s.time=s.wave.duration-.01;s.bossIndex=n-1;
 const w=new World(s);w.step(.03,{x:0,y:0,aim});s.chapterTerrain04=mark;
 return {s,w,e:s.enemies.find(x=>x.bossOrdinal===n)!};
}
it("Mimi's tell and actual sugar-roll execution select different poses",()=>{
 const {s,w,e}=garden(1),b=e.gardenBoss!;
 if(b.kind!=="mimi")throw Error("bad fixture");
 b.move="rain";b.timer=1;expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 b.move="roll";b.timer=1;b.dir={x:1,y:0};b.rolls=[];
 expect(bossMotionFor04(s,e)?.stage).toBe("prepare");
 gardenWorldTick(w,e,.033,spawn);expect(b.rolls).toHaveLength(0);
 b.timer=.01;gardenWorldTick(w,e,.033,spawn);
 expect(b.rolls).toHaveLength(1);expect(bossMotionFor04(s,e)?.stage).toBe("release");
});
it("Pudding uses the one intended live siphon pose and no cream or other release stand-in",()=>{
 const {s,e}=garden(2),b=e.gardenBoss as Pudding;
 b.move="vacuum";b.timer=1;b.stage="tell";
 expect(bossMotionFor04(s,e)?.stage).toBe("prepare");
 b.stage="active";expect(bossMotionFor04(s,e)?.stage).toBe("release");
 b.move="cream";b.stage="tell";expect(bossMotionFor04(s,e)).toBeUndefined();
});
it("rejects fake defeat, unmarked runs and incompatible prior-stage art family",()=>{
 const s=createRun("standard","ranger",71),w=new World(s),m=spawn(w,"mia",{x:1900,y:1800})!;
 noteBossMotion04(s,m,"release");
 expect(v04BossAction(s,m,"castle.enemy.mia",true,()=>true)).toBeUndefined();
 s.chapterTerrain04=mark;
 noteBossMotion04(s,m,"defeat");expect([...bossMotionRetirees04(s)]).toHaveLength(0);
 noteBossMotion04(s,m,"release");
 expect(v04BossAction(s,m,"castle.enemy.mia.mirror",true,()=>true)).toBeUndefined();
 expect(v04BossAction(s,m,"castle.enemy.mia",true,()=>true)?.stage).toBe("release");
});

import {createCastleBossQaRun} from "../src/core/castleBossQaFixture";
import {newCastleBoss} from "../src/core/castleBosses";
import {stepCastleWorldBoss} from "../src/core/castleBossWorld";
it("Eina's own brush emits a true new pigment; Shion's real beat produces a release",()=>{
 const s=createCastleBossQaRun(5,73),w=new World(s);s.chapterTerrain04=mark;s.rocks=[];
 const e=spawn(w,"eina",{x:1700,y:1800})!,b=e.castleBoss=newCastleBoss("eina",e.id,e,e.hp);
 if(b.kind!=="eina")throw Error("fixture");
 b.aim={kind:"gallery",due:.3,step:0,strokes:[{p:{x:1830,y:1800},color:"red"}]};
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 b.aim.kind="stroke";
 expect(bossMotionFor04(s,e)?.stage).toBe("prepare");
 b.time=.3;stepCastleWorldBoss(w,e,.033,spawn);
 expect(b.pigment.length).toBeGreaterThan(0);
 expect(bossMotionFor04(s,e)?.stage).toBe("release");
 const m=spawn(w,"shion",{x:1640,y:1840})!,mood=m.castleBoss=newCastleBoss("shion",m.id,m,m.hp);
 if(mood.kind!=="shion")throw Error("fixture");
 mood.tobBeat=.001;
 expect(bossMotionFor04(s,m)?.stage).not.toBe("prepare");
 mood.zones.push({p:{x:1820,y:1800},r:30,beat:1});
 expect(bossMotionFor04(s,m)?.stage).toBe("prepare");
 stepCastleWorldBoss(w,m,.033,spawn);
 expect(mood.beat).toBeGreaterThan(0);
 expect(bossMotionFor04(s,m)?.stage).toBe("release");
});

import {appendV04BossKeys,V04_BOSS_VISUALS} from "../src/render/v04BossArt";
import {bossPoseId04,BOSS_POSE_APPROVED_04} from "../src/data/v04BossPoseAssets";
import {BOSS_MOTION_BASE_04} from "../src/core/chapterBossMotion04";
import {readFileSync} from "node:fs";
it("registered poses have a lossless image; preload stays on the exact encounter family",()=>{
 const table=BOSS_POSE_APPROVED_04;
 expect(table.length).toBeGreaterThanOrEqual(3);
 for(const {role,stage} of table){
  const id=bossPoseId04(role,stage),base=BOSS_MOTION_BASE_04[role];
  const keys=new Set([base]);appendV04BossKeys(keys,undefined);
  expect(keys.has(id)).toBe(true);
  const other=new Set<string>();appendV04BossKeys(other,undefined);
  expect(other.has(id)).toBe(false);
  const data=readFileSync("qa/assets/"+V04_BOSS_VISUALS[id]);
  expect(data.toString("ascii",0,4)).toBe("RIFF");
  expect(data.toString("ascii",12,16)).toBe("VP8L");
  const bits=data.readUInt32LE(21);
  expect([1+(bits&0x3fff),1+(bits>>>14&0x3fff),bits>>>28&1]).toEqual([384,256,1]);
 }
});

import {newNicole} from "../src/core/gardenClockwork";
it("Nicole watches the live owned fuse rather than her box placement tell",()=>{
 const {s,w,e}=garden(3),n=e.gardenNicole??=newNicole(e.id,e,e.maxHp);
 n.mode="telltale";n.clock=.4;
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 n.boxes.push({id:7,p:{x:e.x-40,y:e.y},kind:"red",vx:0,vy:0,hp:20,fuse:1.2,chain:0,armed:true,kickUntil:0});
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 n.boxes[0].fuse=.01;expect(bossMotionFor04(s,e)).toMatchObject({stage:"prepare",directionX:-40});
 gardenWorldTick(w,e,.03,spawn);
 expect(bossMotionFor04(s,e)?.stage).toBe("release");
});
it("real Warden slam and Wolf dash holds prepare, without adding windup to other skills",()=>{
 const s=createRun("standard","ranger",71),w=new World(s);s.chapterTerrain04=mark;s.rocks=[];
 s.player.x=1840;s.player.y=1800;
 const a=spawn(w,"warden",{x:1750,y:1800})!,b=spawn(w,"wolfKing",{x:1750,y:1770})!;
 a.timer=0;forestBossAI(w,a,.03,spawn);
 expect(s.zones.some(z=>z.kind==="forestSlam"&&z.delay>0)).toBe(true);
 expect(bossMotionFor04(s,a)?.stage).toBe("prepare");
 s.zones.find(z=>z.kind==="forestSlam")!.delay=0;
 expect(bossMotionFor04(s,a)?.stage).not.toBe("prepare");
 b.timer=0;forestBossAI(w,b,.03,spawn);
 expect(b.dashPattern?.wait).toBeGreaterThan(0);
 expect(bossMotionFor04(s,b)?.stage).toBe("prepare");
});

import {newAili} from "../src/core/gardenPuppeteer";
import {admitLateCastleBoss,tickLateCastle} from "../src/core/castleLateWorld";
it("Aili's .78 second cast only prepares the eligible pull and releases on actual displacement",()=>{
 const {s,w,e}=garden(4),a=e.gardenAili??=newAili(e.id,e,e.hp);
 s.rocks=[];s.player.x=e.x+95;s.player.y=e.y;
 a.mode="tell";a.turn=2;a.clock=.01;a.aim={...s.player};
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 const puppet={id:14,p:{x:e.x+320,y:e.y},hp:90,max:90,role:"knight" as const,timer:100,fuse:0,severed:false};
 a.puppets=[puppet];a.turn=3;a.soul={to:14,progress:.2};
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 delete a.soul;a.turn=2;
 expect(bossMotionFor04(s,e)?.stage).toBe("prepare");
 gardenWorldTick(w,e,.03,spawn);
 expect(a.link?.to).toBe(14);
 const x=s.player.x;gardenWorldTick(w,e,.03,spawn);
 expect(s.player.x).toBeGreaterThan(x);
 expect(bossMotionFor04(s,e)?.stage).toBe("release");
});
it("Mia commits only her own queued attack and not echo or restorative actions",()=>{
 const s=createCastleBossQaRun(5,73),w=new World(s);s.chapterTerrain04=mark;s.rocks=[];
 const e=spawn(w,"mia",{x:1700,y:1800})!;admitLateCastleBoss(s,e);
 const n=e.castleLate!;if(n.kind!=="mia")throw Error("fixture");
 const cue={form:"beam" as const,p:{x:e.x,y:e.y},due:.04,factor:1,source:0,echo:false,dir:{x:1,y:0}};
 n.armed=[{...cue,echo:true},{...cue,form:"ward"},{...cue,form:"heal"}];
 expect(bossMotionFor04(s,e)?.stage).not.toBe("prepare");
 n.armed=[cue];expect(bossMotionFor04(s,e)?.stage).toBe("prepare");
 tickLateCastle(w,e,.05,spawn);
 expect(bossMotionFor04(s,e)?.stage).toBe("release");
});
