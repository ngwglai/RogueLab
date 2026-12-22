import {expect,it} from "vitest";
import {capsuleOutline04,twinLanceTrace04} from "../src/render/v04TwinReadability";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {cavernTwinTick,pairTwins,twinRelease04} from "../src/core/cavernTwins";
import {initializeTerrain04} from "../src/core/chapterTerrain04";

it("traces the genuine bounded Nora warning and executed contact footprint separately",()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,"cavern");
 initializeTerrain04(s,"cavern");const w=new World(s);
 Object.assign(s.player,{x:1800,y:1800});
 const ranged=spawn(w,"narlie",{x:1690,y:1800})!,melee=spawn(w,"noya",{x:2030,y:1800})!;
 pairTwins(ranged,melee);
 melee.cavernTwin!.cool=0;
 cavernTwinTick(w,melee,.016);
 const before=twinLanceTrace04(s,melee)!;
 expect(before).toMatchObject({stage:"warning",to:melee.cavernTwin!.tell!.point,radius:melee.r+16});
 expect(twinLanceTrace04(s,ranged)).toBeUndefined();
 cavernTwinTick(w,melee,.7);
 const hitTrace=twinLanceTrace04(s,melee)!;
 expect(hitTrace).toMatchObject({stage:"impact",from:twinRelease04(s,melee.id)!.origin,to:twinRelease04(s,melee.id)!.point});
 const old=s.time;s.time+=.2;expect(twinLanceTrace04(s,melee)).toBeUndefined();s.time=old;
});
it("does not invent a warning beyond the capsule's exact x/y bounds",()=>{
 const p=capsuleOutline04({x:0,y:21},{x:45,y:21},5);
 expect([Math.min(...p.map(p=>p.x)),Math.max(...p.map(p=>p.x)),Math.min(...p.map(p=>p.y)),Math.max(...p.map(p=>p.y))]).toEqual([-5,50,16,26]);
});
