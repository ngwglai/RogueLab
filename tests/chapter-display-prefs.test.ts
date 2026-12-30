import {expect,it} from "vitest";
import {CHAPTER_DISPLAY_PREFS_KEY,defaultChapterDisplayPrefs,readChapterDisplayPrefs,writeChapterDisplayPrefs,shouldPauseChapterOnBlur} from "../src/input/chapterDisplayPrefs";
it("same-version visual settings do not touch saves and are safely reset",()=>{
  const rows=new Map([["save","unchanged"]]);
  const store={getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>rows.set(key,value)};
  expect(readChapterDisplayPrefs(store)).toEqual(defaultChapterDisplayPrefs());
  expect(writeChapterDisplayPrefs(store,{...defaultChapterDisplayPrefs(),shake:false,autoPause:true})).toBe(true);
  expect(readChapterDisplayPrefs(store)).toEqual({...defaultChapterDisplayPrefs(),shake:false,autoPause:true});
  expect(rows.get("save")).toBe("unchanged");
  rows.set(CHAPTER_DISPLAY_PREFS_KEY,'{"shake":"off","autoPause":5}');
  expect(readChapterDisplayPrefs(store)).toEqual(defaultChapterDisplayPrefs());
});
it("only pauses eligible live gameplay once, never advances clock, resumes, or interrupts a prompt",()=>{
  const prefs={...defaultChapterDisplayPrefs(),shake:false,autoPause:true};
  expect(shouldPauseChapterOnBlur(prefs,"playing",false,false,false)).toBe(true);
  expect(shouldPauseChapterOnBlur(prefs,"playing",true,false,false)).toBe(false);
  expect(shouldPauseChapterOnBlur(prefs,"playing",false,true,false)).toBe(false);
  expect(shouldPauseChapterOnBlur(prefs,"playing",false,false,true)).toBe(false);
  for(const phase of [undefined,"upgrade","dying","reviving","dead","victory"])
    expect(shouldPauseChapterOnBlur(prefs,phase,false,false,false)).toBe(false);
  expect(shouldPauseChapterOnBlur(defaultChapterDisplayPrefs(),"playing",false,false,false)).toBe(false);
});

it("optional decorations do not suppress actual hostile warning art or modify the world",async()=>{
  const {chapterDamageNumber,chapterPlayerAlpha}=await import("../src/input/chapterDisplayPrefs");
  const {paintBattleEffects}=await import("../src/render/battleEffects");
  const {emptyChapterSlot,nextChapterSlot}=await import("../src/services/expeditionStorage");
  const {World}=await import("../src/core/world");
  const run=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:27,id:"2".repeat(32)},"chapters-v2").current!;
  const w=new World(run),own={x:700,y:800},hostile={x:900,y:800};
  w.zone(own,90,10,"storm",false,.4,.3);
  w.zone(hostile,90,10,"storm",true,.4,.3);
  const pulse=[{kind:"hit",x:500,y:500,age:.1,duration:.3,size:40},
    {kind:"phase",x:510,y:500,age:.1,duration:.3,size:40}];
  const before=structuredClone(run);
  const renders=(settings?:{ownOpacity:number;particles:boolean})=>{
    const rows:{id:string;x:number;alpha?:number}[]=[];
    paintBattleEffects(run,w.effects,pulse,(id,{x},_w,_h,_angle,alpha)=>rows.push({id,x,alpha}),0,settings);
    return rows;
  };
  const normal=renders(), reduced=renders({ownOpacity:0,particles:false});
  expect(renders({ownOpacity:1,particles:true})).toEqual(normal);
  const showWarning=normal.filter(x=>x.x===hostile.x);
  expect(showWarning.length).toBeGreaterThan(0);
  expect(reduced.filter(x=>x.x===hostile.x)).toEqual(showWarning);
  expect(reduced.filter(x=>x.x===own.x).every(x=>x.alpha===0)).toBe(true);
  expect(normal.some(x=>x.x===500)).toBe(true);expect(reduced.some(x=>x.x===500)).toBe(false);
  expect(reduced.some(x=>x.x===510)).toBe(true);
  expect(chapterDamageNumber("critical")).toBe(true);
  expect(chapterDamageNumber("castleGold")).toBe(false);
  expect(chapterPlayerAlpha(true,.051,false)).toBe(chapterPlayerAlpha(true,.10,false));
  expect(chapterPlayerAlpha(true,.051,true)).toBe(.55);
  expect(run).toEqual(before);
});

it("contrast cores and a centre dot do not outline or change swept contacts",async()=>{
  const {paintChapterProjectileHitPoint,paintChapterHostileCore,chapterHostileCoreRadius,
    CHAPTER_PROJECTILE_PLAYER_RADIUS}=await import("../src/render/chapterProjectileGuides");
  const {emptyChapterSlot,nextChapterSlot}=await import("../src/services/expeditionStorage");
  const {World}=await import("../src/core/world");
  const calls:number[]=[],fills:number[]=[];
  const guide={lineStyle(){},strokeCircle(_x:number,_y:number,r:number){calls.push(r);},fillStyle(){},fillCircle(_x:number,_y:number,r:number){fills.push(r)}};
  paintChapterProjectileHitPoint(guide,12,34);
  expect(calls).toEqual([]);expect(fills).toEqual([3,2]);fills.length=0;
  function shot(offset:number){
    const run=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:27,id:"2".repeat(32)},"chapters-v2").current!;
    const w=new World(run),p=run.player;
    p.invincible=0;run.rocks=[];
    const d=CHAPTER_PROJECTILE_PLAYER_RADIUS+7+offset;
    expect(w.shoot({x:p.x-2,y:p.y+d},{x:1,y:0},20,"hostile","fixture",true)).toBe(true);
    return w;
  }
  const inner=shot(-.1),outer=shot(.1);
  const b=inner.s.bullets[0],before=structuredClone(inner.s);
  paintChapterHostileCore(guide,b,b.x,b.y);
  expect(calls).toEqual([]);expect(fills).toEqual([b.r*.55]);
  expect(chapterHostileCoreRadius({...b,enemy:false})).toBeUndefined();
  expect(chapterHostileCoreRadius({...b,motion:{...b.motion,wait:1} as NonNullable<typeof b.motion>})).toBeUndefined();
  expect(inner.s).toEqual(before);
  inner.projectiles(1/60);outer.projectiles(1/60);
  expect(inner.s.player.hp).toBeLessThan(before.player.hp);
  expect(outer.s.player.hp).toBe(before.player.hp);
});
