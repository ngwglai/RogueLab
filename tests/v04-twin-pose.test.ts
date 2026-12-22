import {expect,test} from "vitest";
import {v04TwinPose} from "../src/render/v04TwinPose";
import type {Enemy} from "../src/core/types";
const e=(role:"narlie"|"noya"):Pick<Enemy,"id"|"kind"|"hp"|"hit"|"cavernTwin"> => ({
  id:61,kind:role,hp:300,hit:0,cavernTwin:{partner:62,leader:true,survived:false,index:0,cool:0,weakened:0,phase:"paired"},
});
const on={branch04:true,fallbackFlip:false};
const tell=(kind:"shot"|"lance")=>({kind,seconds:.3,point:{x:0,y:0},direction:{x:-1,y:0}});
test("the actual role-specific authoritative telegraph selects its own authored pose",()=>{
 const a=e("narlie"), b=e("noya");
 a.cavernTwin!.tell=tell("shot"); b.cavernTwin!.tell=tell("lance");
 expect(v04TwinPose("narlie",a,on)).toEqual({stage:"prepare",move:"shot",flip:true});
 expect(v04TwinPose("noya",b,on)).toEqual({stage:"prepare",move:"lance",flip:true});
 expect(v04TwinPose("noya",b,{...on,branch04:false})).toBeUndefined();
 expect(v04TwinPose("noya",a,on)).toBeUndefined();
});
test("a vanished tell does not imply true release; only a matching actor-executed transition can certify a melee release",()=>{
 const b=e("noya");
 expect(v04TwinPose("noya",b,on)?.stage).toBe("idle");
 expect(v04TwinPose("noya",b,{...on,executed:{owner:62,kind:"lance",remaining:.12,directionX:1}})?.stage).toBe("idle");
 expect(v04TwinPose("noya",b,{...on,executed:{owner:61,kind:"lance",remaining:.12,directionX:1}})?.source).toBe("executed");
 b.hit=.1;
 expect(v04TwinPose("noya",b,{...on,executed:{owner:61,kind:"lance",remaining:.12,directionX:1}})?.stage).toBe("hurt");
});
test("only a fresh real projectile from that specific live Narlie acts as release fallback",()=>{
 const a=e("narlie"), b={source:"narlie",kind:"narlie",enemy:true,vx:-200,life:2.8,motion:{owner:61,turn:0,wait:0,track:0,bounces:0}};
 expect(v04TwinPose("narlie",a,{...on,sourceBullet:b})).toEqual({stage:"release",move:"shot",source:"owner-bullet",flip:true});
 expect(v04TwinPose("narlie",a,{...on,sourceBullet:{...b,life:1}})?.stage).toBe("idle");
 expect(v04TwinPose("narlie",a,{...on,sourceBullet:{...b,motion:{...b.motion,owner:999}}})?.stage).toBe("idle");
});

test("draw genuinely different Narlie poses on game-time, with strict fallback for unproduced Noya actions",async()=>{
 const {v04TwinFrame,V04_TWIN_SHEETS}=await import("../src/render/v04TwinPose");
 expect(v04TwinFrame("narlie",{stage:"prepare",flip:true},0)).toBe(1);
 const release={stage:"release",flip:true,source:"executed"} as const;
 expect([0,.11,.16,.35,.37].map(t=>v04TwinFrame("narlie",release,t))).toEqual([2,2,3,3,0]);
 expect(v04TwinFrame("narlie",{stage:"hurt",flip:true},.01)).toBe(0);
 expect(v04TwinFrame("noya",release,0)).toBe(0);
 expect([0,.15,.36].map(t=>v04TwinFrame("noya",{...release,move:"lance"},t))).toEqual([2,3,0]);
 expect(v04TwinFrame("noya",{...release,move:"sweep"},.1)).toBe(0);
 expect(v04TwinFrame("noya",{stage:"prepare",move:"lance",flip:false},0)).toBe(1);
 expect(V04_TWIN_SHEETS["cavern.enemy.noya.v04"].frames).toBe(4);
 expect(V04_TWIN_SHEETS["cavern.enemy.narlie.v04"]).toEqual({frameWidth:384,frameHeight:256,frames:4});
});
