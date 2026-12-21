import { expect,it } from "vitest";
import { chapterEdgeDanger,makeChapterEdgeDanger,projectChapterEdgeDanger,type BattleView } from "../src/render/chapterEdgeDanger";
import { newWave } from "../src/core/waves";
import { World } from "../src/core/world";
import { spawn } from "../src/core/director";
import { createChapterRun, readChapterProgress, type ChapterResult } from "../src/core/chapterProgress";
import { createCavernBoss } from "../src/core/cavernBoss";
import { newMia,captureMia } from "../src/core/castleMia";
const view:BattleView={center:{x:1800,y:1800},width:328,height:203};
const point=(x:number,y:number)=>({x:1800+x,y:1800+y});
const id=(n:number)=>n.toString(16).padStart(32,"0");

it("requires a real shape intersection, clipping, and a touched edge (not AABB overlap alone)",()=>{
 expect(projectChapterEdgeDanger({kind:"charge",at:point(-40,0),end:point(260,0),radius:50},view)?.edge).toBe("right");
 expect(projectChapterEdgeDanger({kind:"beam",at:point(120,0),end:point(-380,0),radius:18},view)?.edge).toBe("left");
 expect(projectChapterEdgeDanger({kind:"beam",at:point(210,0),end:point(340,0),radius:18},view)).toBeUndefined();
 expect(projectChapterEdgeDanger({kind:"charge",at:point(180,136),end:point(239,199),radius:34},view)).toBeUndefined();
 expect(projectChapterEdgeDanger({kind:"beam",at:point(100,-180),end:point(260,-65),radius:2},view)).toBeUndefined();
 expect(projectChapterEdgeDanger({kind:"beam",at:point(-110,20),end:point(110,20),radius:18},view)).toBeUndefined();
 expect(projectChapterEdgeDanger({kind:"beam",at:point(4,5),end:point(4,5),radius:18},view)).toBeUndefined();
});
it("keeps flat beam ends distinct from round charge caps",()=>{
 const a=point(173,-4),b=point(235,-4);
 expect(projectChapterEdgeDanger({kind:"beam",at:a,end:b,radius:18},view)).toBeUndefined();
 expect(projectChapterEdgeDanger({kind:"charge",at:a,end:b,radius:18},view)?.edge).toBe("right");
});
const eligible=()=>{
 const rows=["forest","cavern","garden"].map((chapter,i)=>({
  id:id(90+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
 } as ChapterResult));
 return readChapterProgress({version:1,results:rows});
};
it("restricts the label to living formal wave-five Titan charge tell and positive clock",()=>{
 const w=new World(createChapterRun(eligible(),"cavern","ranger","standard",2346,id(8)));
 const s=w.s;
 s.wave=newWave(5,0);
 const e=spawn(w,"titan",point(-55,0))!;
 e.bossOrdinal=1;
 e.cavernBoss={...createCavernBoss("titan",e,e.maxHp),mode:"tell",skill:"charge",clock:.52,locked:{x:1,y:0}};
 expect(chapterEdgeDanger(s,view)).toMatchObject({edge:"right",kind:"charge"});
 e.cavernBoss.clock=0;
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 e.cavernBoss.clock=.52;e.cavernBoss.skill="smash";
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 e.cavernBoss.skill="charge";e.cavernBoss.mode="strike";
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 e.cavernBoss.mode="tell";e.bossOrdinal=8;
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 e.bossOrdinal=1;s.wave=newWave(40,0);
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
});
it("accepts only Mia's own pending beam and no visible/expired/wrong-owner or non-playing hint",()=>{
 const w=new World(createChapterRun(eligible(),"castle","ranger","standard",2346,id(9)));
 const s=w.s;s.wave=newWave(15,0);
 const e=spawn(w,"mia",point(110,0))!;
 e.bossOrdinal=3;
 const z=e.castleLate=newMia(e.id,captureMia(s));
 z.armed=[{form:"beam",p:point(110,0),dir:{x:-1,y:0},due:.7,factor:1,source:0,echo:false}];
 expect(chapterEdgeDanger(s,view)).toMatchObject({edge:"left",kind:"beam"});
 expect(chapterEdgeDanger(s,{...view,width:900})).toBeUndefined();
 for(const phase of ["upgrade","dead","dying","revive","reviving"] as const){
  s.phase=phase;
  expect(chapterEdgeDanger(s,view)).toBeUndefined();
 }
 s.phase="playing";z.owner++;
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 z.owner=e.id;z.armed[0].form="arrow";
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 z.armed[0].form="beam";z.t=.71;
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
 z.t=0;e.hp=0;
 expect(chapterEdgeDanger(s,view)).toBeUndefined();
});


it("keeps the passive overlay pointer-transparent and hides it on all UI and media masks",()=>{
 const w=new World(createChapterRun(eligible(),"castle","ranger","standard",2346,id(10)));
 const s=w.s;s.wave=newWave(15,0);
 const e=spawn(w,"mia",point(110,0))!;
 e.bossOrdinal=3;
 const z=e.castleLate=newMia(e.id,captureMia(s));
 z.armed=[{form:"beam",p:point(110,0),dir:{x:-1,y:0},due:.7,factor:1,source:0,echo:false}];
 const shop={hidden:true},choice={childElementCount:0},media={matches:true,addEventListener:()=>{},removeEventListener:()=>{}};
 let touch=true,removed=false;
 const badge={className:"",hidden:false,dataset:{edge:""},style:{pointerEvents:""},textContent:"",setAttribute:()=>{},remove:()=>{removed=true;}};
 let reads=0,invalid:()=>void=()=>{};
 const makeRect=(x:number,y:number,width:number,height:number)=>({left:x,top:y,right:x+width,bottom:y+height,width,height});
 let fieldHeight=203,block=makeRect(0,44,160,110);
 const rect=()=>{reads++;return makeRect(0,0,328,fieldHeight);};
 const control={hidden:true,getBoundingClientRect:()=>{reads++;return block;}};
 class Resizer{
  constructor(cb:()=>void){invalid=cb;}
  observe(){}unobserve(){}disconnect(){}
 }
 const play={hidden:false,querySelector:(q:string)=>q==="#chapter-shop"?shop:q==="#chapter-choice"?choice:null,querySelectorAll:()=>[control]};
 const field={id:"chapter-field",closest:()=>play,append:()=>{},getBoundingClientRect:rect,clientLeft:0,clientTop:0};
 const doc={hidden:false,createElement:()=>badge,
  defaultView:{matchMedia:()=>media,ResizeObserver:Resizer,innerWidth:568,innerHeight:600,
   addEventListener:()=>{},removeEventListener:()=>{},getComputedStyle:()=>({display:"block",visibility:"visible",opacity:"1"})},
  addEventListener:()=>{},removeEventListener:()=>{},documentElement:{classList:{contains:()=>touch}}};
 const canvas={closest:()=>({parentElement:field}),ownerDocument:doc,getBoundingClientRect:rect} as unknown as HTMLCanvasElement;
 const ui=makeChapterEdgeDanger(canvas)!;
 ui.refresh(s,false,view);
 expect(badge.hidden).toBe(false);
 expect(badge.style.pointerEvents).toBe("none");
 expect(badge.textContent).toBe("◀ 屏外·光束");
 const once=reads;
 for(let f=0;f<90;f++)ui.refresh(s,false,view);
 expect(reads).toBe(once);
 control.hidden=false;fieldHeight=203;block=makeRect(0,0,130,203);
 invalid();ui.refresh(s,false,view);
 expect(reads).toBeGreaterThan(once);
 expect(badge.hidden).toBe(true); // no empty place on the actually crossed edge
 control.hidden=true;
 invalid();ui.refresh(s,false,view);
 expect(badge.hidden).toBe(false);
 ui.refresh(s,true,view);expect(badge.hidden).toBe(true);
 shop.hidden=false;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);shop.hidden=true;
 choice.childElementCount=1;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);choice.childElementCount=0;
 doc.hidden=true;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);doc.hidden=false;
 play.hidden=true;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);play.hidden=false;
 touch=false;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);touch=true;
 media.matches=false;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);media.matches=true;
 ui.refresh(s,false,view);expect(badge.hidden).toBe(false);
 z.t=.8;ui.refresh(s,false,view);expect(badge.hidden).toBe(true);
 ui.destroy();expect(removed).toBe(true);
});


it("repositions a 96×26 outer box after the 375×571 to 375×531 reflow, or skips if every free rail is covered",()=>{
 // Recorded Mia warning at 546.75, with the 375×531 reflow and previous
 // badge [5,415.875,96,26]. The joystick starts at ~440px; keep full padding.
 const center={x:1873.2240811896045,y:3304.6948166734796};
 const beam={kind:"beam" as const,at:{x:1964.8689244698712,y:3526.0991339133298},
   end:{x:1465.7966102731884,y:3495.655329907136},radius:18};
 const joy={l:7,r:93,t:435,b:527},hud={l:0,r:118,t:1,b:41};
 const before=projectChapterEdgeDanger(beam,{center,width:375,height:571,controls:{scaleX:1,scaleY:1,exclude:[{...joy,t:475,b:567},hud]}});
 const after=projectChapterEdgeDanger(beam,{center,width:375,height:531,controls:{scaleX:1,scaleY:1,exclude:[joy,hud]}});
 expect(before?.edge).toBe("left");
 expect(after?.edge).toBe("left");
 expect(after!.box.b).toBeLessThan(joy.t);
 expect(after!.box.t).toBeGreaterThan(hud.b);
 expect(after!.box.b-after!.box.t).toBe(26);
 expect(projectChapterEdgeDanger(beam,{center,width:375,height:531,controls:{scaleX:1,scaleY:1,exclude:[{l:0,r:110,t:0,b:531}]}})).toBeUndefined();
});
it("scales the whole padded box into a non-1x short canvas and preserves the control rectangle",()=>{
 const short={center:point(0,0),width:328,height:203,controls:{scaleX:1.1,scaleY:1.2,exclude:[{l:0,r:123,t:134,b:202},{l:0,r:100,t:0,b:43}]}};
 const b=projectChapterEdgeDanger({kind:"beam",at:point(102,43),end:point(-270,43),radius:12},short);
 expect(b?.edge).toBe("left");
 expect(b!.box.t).toBeGreaterThan(43);
 expect(b!.box.b).toBeLessThan(134);
 expect(b!.box.b-b!.box.t).toBeCloseTo(26*1.2);
});
