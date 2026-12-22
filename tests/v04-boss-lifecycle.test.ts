import {expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {noteBossMotion04} from "../src/core/chapterBossMotion04";
import {stepVisualEvents04,visualEvents04} from "../src/core/chapterVisualEvents04";
import {arrivalBodyProgress04,rememberBossPose04,retiredBossBodies04,washBossRgba04} from "../src/render/v04BossLifecycle";
function fixture(){
 const s=createRun("standard","ranger",71),w=new World(s);s.chapterTerrain04="chapter-terrain-04-v1";s.rocks=[];
 const e=spawn(w,"witch",{x:1700,y:1800})!;
 return {s,w,e};
}
it("starts only at actual spawn and yields to the actual release without waiting",()=>{
 const {s,e}=fixture();
 expect(arrivalBodyProgress04(s,e)).toBe(0);
 s.time+=.15;expect(arrivalBodyProgress04(s,e)).toBeCloseTo(.5);
 noteBossMotion04(s,e,"release",1);expect(arrivalBodyProgress04(s,e)).toBe(1);
 s.time+=.3;expect(arrivalBodyProgress04(s,e)).toBe(1);
 expect(arrivalBodyProgress04(structuredClone(s),e)).toBe(1);
});
it("uses the last actually painted ID, no body owner, actual death coordinate, separate render clock",()=>{
 const {s,w,e}=fixture(),pose={id:"witch.valid",size:80,flip:true,frame:3,foot:{aspect:1.5,originY:.94},yOffset:8};
 rememberBossPose04(s,e,pose);
 e.x+=18;expect([...retiredBossBodies04(s)]).toHaveLength(0);
 w.damage(e,1e8,"bow",false,{x:1650,y:1800});w["settleDeaths"]();
 expect(s.enemies.some(x=>x===e)).toBe(false);
 expect([...retiredBossBodies04(s)]).toMatchObject([{owner:e.id,pose,p:{x:e.x,y:e.y+8},alpha:.72}]);
 expect([...retiredBossBodies04(structuredClone(s))]).toHaveLength(0);
 for(let i=0;i<7;i++)stepVisualEvents04(s,.1);
 expect([...retiredBossBodies04(s)]).toHaveLength(0);
 expect(visualEvents04(s).filter(x=>x.kind==="defeat")).toHaveLength(1);
});
it("retains source alpha and removes saturation without coloring transparent borders",()=>{
 const bytes=new Uint8ClampedArray([240,40,80,200,255,0,0,0]);
 washBossRgba04(bytes);
 expect(bytes[0]-bytes[1]).toBeLessThan(50);
 expect(Array.from(bytes.slice(3))).toEqual([200,255,0,0,0]);
});
