import {expect,it} from "vitest";
import {ChapterDesktopKeys,CHAPTER_DEFAULT_KEYS,CHAPTER_KEY_STORAGE,chapterNativeSkillCode,
  readChapterKeyBindings,writeChapterKeyBindings,plainChapterKeyboard} from "../src/input/chapterDesktopKeys";
import {DesktopSmartCast,desktopDashAim} from "../src/input/smartCast";
import {World} from "../src/core/world";
import {emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {chapterShopCanToggle} from "../src/ui/chapterShopInput";

it("settings only write one versioned key; duplicate/corrupt layouts fall back, reset makes defaults resumable",()=>{
  const data=new Map<string,string>([["unrelated-legacy-setting","yes"],["never-overwrite-run","seed"]]);
  const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)};
  const c=new ChapterDesktopKeys(readChapterKeyBindings(store));
  expect(c.bindings).toEqual(CHAPTER_DEFAULT_KEYS);
  expect(c.assign("q","KeyE")).toBe(false);
  expect(c.assign("q","KeyJ")).toBe(true);
  expect(c.assign("shop","KeyM")).toBe(true);
  expect(c.assign("left","ArrowLeft")).toBe(true);
  expect(writeChapterKeyBindings(store,c.bindings)).toBe(true);
  expect(readChapterKeyBindings(store)).toEqual(c.bindings);
  expect([...data.keys()]).toEqual(["unrelated-legacy-setting","never-overwrite-run",CHAPTER_KEY_STORAGE]);
  data.set(CHAPTER_KEY_STORAGE,JSON.stringify({...c.bindings,shop:"KeyJ"}));
  expect(readChapterKeyBindings(store)).toEqual(CHAPTER_DEFAULT_KEYS);
  c.down("ArrowLeft");expect(c.movement().x).toBe(-1);
  c.reset();expect(c.movement().x).toBe(0);
  expect(c.bindings).toEqual(CHAPTER_DEFAULT_KEYS);
  expect(writeChapterKeyBindings(undefined,c.bindings)).toBe(false);
});

it("remapped movement, Q and dash actuate real World once; cancel preserves cooldown and old B no longer opens shop",()=>{
  const c=new ChapterDesktopKeys(readChapterKeyBindings());
  expect(c.assign("right","ArrowRight")).toBe(true);
  expect(c.assign("q","KeyJ")).toBe(true);
  expect(c.assign("dash","KeyV")).toBe(true);
  expect(c.assign("shop","KeyM")).toBe(true);
  expect(c.assign("pause","KeyP")).toBe(true);
  const run=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",
    seed:27,id:"3".repeat(32)},"chapters-v2").current!;
  run.rocks=[];
  const w=new World(run),start=run.player.x,aim={x:start+300,y:run.player.y};
  expect(c.action("KeyB")).toBeUndefined();
  expect(c.action("Escape")).toBeUndefined();
  expect(c.action("KeyP")).toBe("pause");
  expect(c.action("KeyM")).toBe("shop");
  expect(chapterShopCanToggle(run,false,false,false,false)).toBe(true);
  expect(chapterShopCanToggle(run,false,true,false,false)).toBe(false);
  c.down("KeyD");expect(c.movement().x).toBe(0);
  c.down("ArrowRight");
  for(let i=0;i<12;i++)w.step(1/60,c.movement());
  expect(run.player.x).toBeGreaterThan(start);
  c.up("ArrowRight");expect(c.movement().x).toBe(0);
  const cast=new DesktopSmartCast();cast.configure("indicator");
  const ready=(i:number)=>run.player.cooldowns[i]===0, mapped=chapterNativeSkillCode(c.down("KeyJ")!);
  expect(c.action("KeyQ")).toBeUndefined();
  expect(mapped).toBe("KeyQ");
  cast.down(mapped!,false,aim,ready);
  expect(cast.preview(run,aim)?.slot).toBe(0);
  expect(cast.cancel()).toBe(true);
  cast.up(chapterNativeSkillCode(c.up("KeyJ")!)!,aim,ready);
  w.step(1/60,{...c.movement(),aim,...cast.consume()});
  expect(run.player.cooldowns[0]).toBe(0);
  cast.down(mapped!,false,aim,ready);
  cast.up(chapterNativeSkillCode(c.up("KeyJ")!)!,aim,ready);
  w.step(1/60,{...c.movement(),aim,...cast.consume()});
  expect(run.player.cooldowns[0]).toBeGreaterThan(0);
  const beforeDash=run.player.x;
  w.step(1/60,{...c.movement(),aim,dash:c.down("KeyV")==="dash",dashAim:desktopDashAim(run,c.movement(),aim)});
  expect(run.player.x-beforeDash).toBeGreaterThan(10);
});

it("does not map editable/dialog, IME, or shortcut chord events",()=>{
  const base={isComposing:false,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false,defaultPrevented:false,target:null};
  expect(plainChapterKeyboard(base)).toBe(true);
  for(const attr of ["isComposing","altKey","ctrlKey","shiftKey","metaKey","defaultPrevented"] as const)
    expect(plainChapterKeyboard({...base,[attr]:true})).toBe(false);
  expect(plainChapterKeyboard({...base,target:{closest:()=>({})} as unknown as EventTarget})).toBe(false);
  const button={closest:(selector:string)=>selector.startsWith("button")?{}:null} as unknown as EventTarget;
  expect(plainChapterKeyboard({...base,code:"Space",target:button})).toBe(false);
  expect(plainChapterKeyboard({...base,code:"ArrowLeft",target:button})).toBe(false);
  expect(plainChapterKeyboard({...base,code:"KeyM",target:button})).toBe(true);
});
