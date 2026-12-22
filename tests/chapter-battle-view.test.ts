import {describe,expect,it} from "vitest";
import { chapterBattleView,chapterClientToWorld,chapterWorldToClient,chapterCastCenters } from "../src/input/chapterBattleView";

describe("chapter camera/view use one CSS-to-world authority",()=>{
 for(const [w,h,touch] of [[1920,1080,false],[1366,768,false],[1280,720,false],[1024,768,false],
  [844,390,true],[667,375,true],[390,844,true]] as const)
  it("keeps the whole pixel canvas and exactly round-trips "+w+"×"+h,()=>{
   const v=chapterBattleView(w,h,touch)!;
   expect([v.width,v.height]).toEqual([w,h]);
   expect(v.worldWidth*v.zoom).toBeCloseTo(w,8);expect(v.worldHeight*v.zoom).toBeCloseTo(h,8);
   if(touch){expect(v.worldWidth).toBeGreaterThan(490);expect(v.worldHeight).toBeGreaterThan(484);}
   const rect={width:w/1.3,height:h/1.3,left:23,top:38};
   const projection={center:{x:1532,y:1017},width:v.worldWidth,height:v.worldHeight};
   for(const p of [{x:23,y:38},{x:23+rect.width,y:38+rect.height},{x:87,y:185}]){
    const out=chapterWorldToClient(chapterClientToWorld(p,rect,projection)!,rect,projection);
    expect(out.x).toBeCloseTo(p.x,8);expect(out.y).toBeCloseTo(p.y,8);
   }
   expect(chapterClientToWorld({x:23+rect.width/2,y:38+rect.height/2},rect,projection))
     .toEqual(projection.center);
  });
 it("ignores a legitimately hidden canvas rather than replacing its projection with zero",()=>{
  expect(chapterBattleView(0,390,true)).toBeUndefined();
  expect(chapterClientToWorld({x:1,y:2},{width:0,height:2,left:0,top:0},{width:10,height:10,center:{x:4,y:8}})).toBeUndefined();
 });
 it("keeps both gesture overlays inside asymmetric CSS-safe viewport on either side",()=>{
   const b={left:20,top:18,width:667,height:375,safeLeft:50,safeRight:46,safeTop:16,safeBottom:22};
   for(const [x,y] of [[50,36],[640,344],[625,8]]){
    const {wheel,cancel}=chapterCastCenters(x,y,b);
    for(const [center,r] of [[wheel,50],[cancel,36]] as const){
      expect(center.x-r).toBeGreaterThanOrEqual(70);
      expect(center.y-r).toBeGreaterThanOrEqual(34);
      expect(center.x+r).toBeLessThanOrEqual(641);
      expect(center.y+r).toBeLessThanOrEqual(371);
    }
   }
 });
});

import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {FOREST_RULESET} from "../src/core/forestCombatState";
import {CHAPTER_FIXED_STEP,CHAPTER_MAX_FRAME,CHAPTER_STEP_EPSILON} from "../src/input/chapterBattleView";
import {begin} from "../src/core/market";
import {DEFAULT_PROFILE} from "../src/services/storage";
import type {Input} from "../src/core/types";

describe("fullscreen does not alter authoritative battle time",()=>{
 const replay=(hz:number)=>{
  const s=createRun("standard","ranger",3318,undefined,"ward","forest",FOREST_RULESET);
  begin(s,structuredClone(DEFAULT_PROFILE));
  const w=new World(s);
  let accum=0,ticks=0;
  for(let frame=0;frame<hz*12;frame++){
   // Same production chapter limits and a real World; this deliberately is
   // presentation-independent and not a claimed display-refresh measurement.
   if(frame===2*hz)accum=0;
   if(frame>=2*hz&&frame<3*hz)continue;
   accum+=Math.min(1/hz,CHAPTER_MAX_FRAME);
   let count=0;
   while(accum+CHAPTER_STEP_EPSILON>=CHAPTER_FIXED_STEP&&count++<6&&s.phase==="playing"){
    const aim={x:s.player.x+530,y:s.player.y+170};
    const input:Input={
      x:Number(ticks<62)-Number(ticks>=180&&ticks<224),y:Number(ticks>=62&&ticks<102),aim,
      skills:[ticks===96,false,false],skillAims:[aim],dash:ticks===146,dashAim:{x:1,y:0},
    };
    w.step(CHAPTER_FIXED_STEP,input);ticks++;
    accum=Math.max(0,accum-CHAPTER_FIXED_STEP);
   }
  }
  return {time:s.time,phase:s.phase,xy:[s.player.x,s.player.y],cd:s.player.cooldowns, dash:s.player.dashCd,
    wave:s.wave?.number,kills:s.stats.kills,rng:s.rng,bullet:s.bullets.map(b=>[b.id,b.x,b.y,b.life]),ticks};
 };
 it("gives identical real motion, cooldowns, bullets, kills and wave at 60/120/165Hz",()=>{
  const reference=replay(60);
  expect(reference.ticks).toBe(660);
  expect(reference.time).toBeCloseTo(11,9);
  expect(replay(120)).toEqual(reference);
  expect(replay(165)).toEqual(reference);
 });
});
