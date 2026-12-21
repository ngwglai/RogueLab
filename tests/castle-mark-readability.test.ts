import {expect,it} from "vitest";
import {projectCastleMark} from "../src/render/castleMarkReadability";
import {newSelena,stepSelena} from "../src/core/castleSelena";

it("projections stay on their real 44-unit sides across camera sizes, off-screen cases use HUD only",()=>{
  const origin={x:1800,y:1700}, view={center:{x:1790,y:1701},width:360,height:220};
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,heading={x:Math.cos(a),y:Math.sin(a)};
    const signs=projectCastleMark(origin,heading,view)!;
    expect(signs).toBeDefined();
    expect((signs.sun.x-origin.x)*heading.x+(signs.sun.y-origin.y)*heading.y).toBeCloseTo(44,8);
    expect((signs.moon.x-origin.x)*heading.x+(signs.moon.y-origin.y)*heading.y).toBeCloseTo(-44,8);
    for(const x of [signs.sun,signs.moon]){
      expect(Math.abs(x.x-view.center.x)).toBeLessThanOrEqual(view.width/2-15);
      expect(Math.abs(x.y-view.center.y)).toBeLessThanOrEqual(view.height/2-15);
    }
  }
  expect(projectCastleMark(origin,{x:1,y:0},{...view,center:{x:2250,y:1760}})).toBeUndefined();
});

it("the seeded exact same encounter resolves identical harm with or without rendering at arbitrary view centers",()=>{
  const p={x:1800,y:1800},velocity={x:0,y:0};
  const arena={player:{x:1900,y:1800,r:16},solids:[],width:3600,height:3600,speed:210};
  for(const start of [2,5]){
    const q=newSelena(29);q.phase=1;q.cool=0;q.index=start;
    const plain=structuredClone(q),observed=structuredClone(q),events=[],observedEvents=[];
    for(let i=0;i<160;i++){
      const frame={...arena,player:{...arena.player,x:i>36?1720:1900}};
      if(observed.pending?.kind==="mark")projectCastleMark(observed.pending.p,observed.pending.dir,{center:{x:1770+i,y:1810},width:360,height:220});
      events.push(...stepSelena(plain,600,1000,p,frame,velocity,.012));
      observedEvents.push(...stepSelena(observed,600,1000,p,frame,velocity,.012));
    }
    expect(observed).toEqual(plain);expect(observedEvents).toEqual(events);
    expect(events).toContainEqual({type:"damage",damage:29});
  }
});
