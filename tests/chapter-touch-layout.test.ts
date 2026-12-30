import {afterEach,expect,it,vi} from "vitest";
import {TouchControls} from "../src/input/touchControls";
import {CHAPTER_TOUCH_LAYOUT_KEY,chapterTouchSlotOrder,defaultChapterTouchLayout,placeChapterJoystick,
  readChapterTouchLayout,writeChapterTouchLayout} from "../src/input/chapterTouchLayout";
import {nextChapterSlot,emptyChapterSlot} from "../src/services/expeditionStorage";
import {World} from "../src/core/world";
afterEach(()=>vi.unstubAllGlobals());
it("settings only save their own key; swapped slots stay unique and malformed data restores defaults",()=>{
  const rows=new Map([["run","untouched"]]), store={getItem:(k:string)=>rows.get(k)??null,setItem:(k:string,v:string)=>rows.set(k,v)};
  const layout=chapterTouchSlotOrder({...defaultChapterTouchLayout(),size:"large",stick:"right"},"q",3);
  expect(layout.order).toEqual(["dash","e","r","q"]);
  expect(writeChapterTouchLayout(store,layout)).toBe(true);
  expect(readChapterTouchLayout(store)).toEqual(layout);expect(rows.get("run")).toBe("untouched");
  rows.set(CHAPTER_TOUCH_LAYOUT_KEY,JSON.stringify({...layout,order:["q","q","r","e"]}));
  expect(readChapterTouchLayout(store)).toEqual(defaultChapterTouchLayout());
});
type Rect={left:number;top:number;width:number;height:number};
const sizes=[
  {vw:390,vh:844,width:375,height:571,left:7,top:180,slot:{left:196,top:797,width:185,height:44}},
  {vw:568,vh:240,width:328,height:203,left:7,top:17,slot:{left:450,top:171,width:108,height:50}},
];
it.each(sizes)("dual pointers are independent with relocated controls at $vw × $vh",({vw,vh,width,height,left,top,slot})=>{
  const layout=chapterTouchSlotOrder({...defaultChapterTouchLayout(),size:"large",stick:"right"},"q",3);
  const geom=placeChapterJoystick(width,height,layout)!;
  const joyRect={left:left+geom.left,top:top+height-geom.bottom-geom.size,width:geom.size,height:geom.size};
  expect(joyRect.top).toBeGreaterThan(top+34);expect(joyRect.left+geom.size).toBeLessThan(left+width);
  expect(joyRect.left+geom.size<=slot.left||joyRect.top+geom.size<=slot.top).toBe(true);
  const calls=new Map<string,Function>();
  let cancel:ReturnType<typeof node>|undefined;
  function node(kind="",rect?:Rect){
    const caps=new Set<number>();
    const el={style:{cssText:"",setProperty(){}},classList:{add(){},remove(){},toggle(){}},
      dataset:kind==="q"?{skillSlot:"0"}:{},hasAttribute:()=>false,append(){},remove(){},
      setAttribute:(x:string)=>{if(x==="data-touch-cancel")cancel=el;},
      closest:(x:string)=>kind==="joy"&&x==="[data-joystick]"||kind==="q"&&x.includes("data-skill-slot")?el:null,
      hasPointerCapture:(id:number)=>caps.has(id),setPointerCapture:(id:number)=>caps.add(id),releasePointerCapture:(id:number)=>caps.delete(id),
      getBoundingClientRect:()=>{
        const value=(p:string)=>+(new RegExp("(?:^|;)"+p+":(-?[0-9.]+)px").exec(el.style.cssText)?.[1]??0);
        return rect??{left:value("left"),top:value("top"),width:value("width"),height:value("height")};
      }};
    return el;
  }
  vi.stubGlobal("document",{addEventListener:(k:string,v:Function)=>calls.set(k,v),createElement:()=>node(),
    querySelector:()=>null,documentElement:node(),body:node()});
  vi.stubGlobal("window",{innerWidth:vw,innerHeight:vh,addEventListener(){},matchMedia:()=>({matches:true,addEventListener(){}})});
  vi.stubGlobal("navigator",{maxTouchPoints:2});
  const j=node("joy",joyRect),q=node("q",slot),other=node();
  const inside=(r:Rect,x:number,y:number)=>r.left<=x&&r.left+r.width>=x&&r.top<=y&&r.top+r.height>=y;
  const emit=(type:string,pointerId:number,x:number,y:number)=>calls.get(type)!({type,target:inside(joyRect,x,y)?j:inside(slot,x,y)?q:other,
    pointerType:"touch",pointerId,button:0,clientX:x,clientY:y,preventDefault(){},stopPropagation(){}});
  const run=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:27,id:"2".repeat(32)},"chapters-v2").current!;
  run.rocks=[];const world=new World(run);
  const touch=new TouchControls(()=>run,()=>undefined,()=>({x:width,y:height}),()=>{});
  touch.configure();touch.setActive(true);
  const jx=joyRect.left+geom.size/2,jy=joyRect.top+geom.size/2,qx=slot.left+slot.width/2,qy=slot.top+slot.height/2;
  emit("pointerdown",11,jx,jy);emit("pointermove",11,jx-28,jy);
  emit("pointerdown",21,qx,qy);const c=cancel!.getBoundingClientRect();
  emit("pointermove",21,c.left+36,c.top+36);emit("pointerup",21,c.left+36,c.top+36);
  expect(touch.consume(run).skills[0]).toBe(false);expect(touch.state.pointer).toBe(11);expect(touch.state.vector.x).toBeLessThan(0);
  emit("pointerdown",22,qx,qy);emit("pointermove",22,qx-25,qy+10);emit("pointerup",22,qx-25,qy+10);
  const input=touch.consume(run),x=run.player.x;expect(input.skills[0]).toBe(true);
  world.step(1/60,input);expect(run.player.x).toBeLessThan(x);expect(run.player.cooldowns[0]).toBeGreaterThan(0);
  emit("pointercancel",11,jx,jy);expect(touch.state.pointer).toBeNull();
});
