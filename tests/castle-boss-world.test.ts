import {expect,it} from "vitest";
import * as maps from "../src/data/maps";
import type {MapId} from "../src/data/maps";
import {createRun} from "../src/core/create";
import type {RunRuleset} from "../src/core/rulesets";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {decodeCastleBossQa} from "../src/services/castleBossQaStorage";
import {saveRun,validateRun} from "../src/services/storage";
import type {Painter,Musician} from "../src/core/castleBosses";
const hasMap=(maps as {mapDefinition?:(id:MapId)=>{id:string}|undefined}).mapDefinition?.("castle" as MapId)?.id==="castle";
const integrated=it.skipIf(!hasMap);
const input={x:0,y:0,aim:{x:2180,y:1810}};
function encounter(i:number){
 const s=createRun("endless","ranger",614,undefined,undefined,"castle" as MapId,"castle-bells-v1" as RunRuleset);
 expect(String(s.environment?.mapId)).toBe("castle");
 s.castleBossQa=1;s.wave=newWave(i*5-1,0);s.wave.processed=s.wave.budget;s.wave.spawned=s.wave.budget;
 s.wave.announced=true;s.wave.status="active";s.time=s.wave.duration-.12;s.bossIndex=i-1;
 const w=new World(s);
 for(let x=0;x<380&&!s.enemies.some(e=>e.bossOrdinal===i);x++)w.step(1/60,input);
 return {s,w,e:s.enemies.find(e=>e.bossOrdinal===i)!};
}
integrated("real castle World reaches Eina and saves active painting; real frame damage releases movement",()=>{
 const {s,w,e}=encounter(1);expect(e.kind).toBe("eina");
 const b=e.castleBoss as Painter;b.cool=0;b.cycle=3;
 for(let i=0;i<190&&!s.castleTrap;i++)w.step(1/60,input);
 const t=s.castleTrap!;
 expect(t?.owner).toBe(e.id);
 expect(decodeCastleBossQa(structuredClone(s)).castleTrap?.id).toBe(t.id);
 const object=s.enemies.find(x=>x.castleProp?.local===t.id&&x.castleProp.owner===e.id)!;
 expect(object).toBeDefined();
 w.damage(object,2000,"bow",false,{x:object.x-48,y:object.y});
 expect(s.castleTrap).toBeUndefined();
 w.step(1/60,input);
 expect(s.enemies.some(x=>x.id===object.id)).toBe(false);
 expect(()=>saveRun(s)).toThrow();
});
integrated("real castle World reaches Shion, emits silent-visible beat and restores remaining live instrument identity",()=>{
 const {s,w,e}=encounter(2);expect(e.kind).toBe("shion");
 const b=e.castleBoss as Musician;
 for(let i=0;i<140&&b.beat===0;i++)w.step(1/60,input);
 expect(b.beat).toBeGreaterThan(0);
 const p=s.enemies.find(x=>x.castleProp?.owner===e.id)!;
 expect(p).toBeDefined();
 expect(decodeCastleBossQa(structuredClone(s)).enemies.find(x=>x.id===p.id)?.castleProp?.local).toBe(p.castleProp?.local);
 const old=p.castleProp?.local;
 w.damage(p,2000,"bow",false,{x:p.x-48,y:p.y});for(let i=0;i<20;i++)w.step(1/60,input);
 expect(s.enemies.some(x=>x.castleProp?.local===old&&x.castleProp?.owner===e.id)).toBe(false);
});
it("legacy Eclipse or garden cannot use a castle boss validation marker",()=>{
 for(const id of ["eclipse","garden"] as const){
  const s=createRun("endless","ranger",61,undefined,undefined,id);s.castleBossQa=1;
  expect(()=>validateRun(structuredClone(s))).toThrow();
 }
});

integrated("castle Wave 15 naturally admits Mia, captures locked actual loadout and never restores a destroyed live mirror",()=>{
 const {s,w,e}=encounter(3);
 expect(e.kind).toBe("mia");
 const state=e.castleLate!;
 if(state.kind!=="mia")throw Error("Mia admission missing");
 expect(state.imprint.signature?.id).toBe("bow");
 const snapshot=structuredClone(state.imprint);s.player.weapons.ember=2;s.player.attack=999;
 for(let i=0;i<90;i++)w.step(1/60,input);
 expect(state.imprint).toEqual(snapshot);
 const mirror=state.props.find(x=>x.role==="mirror")!;
 const proxy=s.enemies.find(x=>x.castleProp?.owner===e.id&&x.castleProp.local===mirror.id)!;
 expect(proxy).toBeDefined();
 expect(decodeCastleBossQa(JSON.parse(JSON.stringify(s))).enemies.find(x=>x.id===e.id)?.castleLate?.kind).toBe("mia");
 w.damage(proxy,10000,"bow",false,input.aim);w.step(1/60,input);
 expect(state.props.some(x=>x.id===mirror.id)).toBe(false);
 expect(s.enemies.some(x=>x.id===proxy.id)).toBe(false);
});
integrated("castle Wave 20 naturally admits Selena; real hit triggers live finale, save restores it, real defeat cancels owner only",()=>{
 const {s,w,e}=encounter(4);
 expect(e.kind).toBe("selena");
 const state=e.castleLate!;
 if(state.kind!=="selena")throw Error("Selena admission missing");
 // Keep this independent fixture in the real hall interior; the scheduler, hit and all transitions remain World-owned.
 e.x=1800;e.y=1800;s.player.x=2050;s.player.y=1940;
 e.hp=e.maxHp*.1002;
 w.damage(e,20,"bow",false,input.aim);w.step(1/60,input);
 expect(e.hp).toBeGreaterThan(0);expect(e.hp/e.maxHp).toBeLessThan(.1);
 expect(state.phase).toBe(2);expect(state.finale).toBe("chant");expect(state.wave?.plan.rings.length).toBe(4);
 const saved=decodeCastleBossQa(JSON.parse(JSON.stringify(s)));
 const decoded=saved.enemies.find(x=>x.id===e.id)?.castleLate;
 expect(decoded).toEqual(state);
 const invalid=structuredClone(s);
 const doomed=invalid.enemies.find(x=>x.id===e.id)!.castleLate;
 if(doomed?.kind!=="selena")throw Error("missing copied Queen");
 doomed.wave!.plan.rings[0].gap=50;
 expect(()=>decodeCastleBossQa(invalid)).toThrow();
 const bell=structuredClone(s.environment!.castleBell);
 w.damage(e,1e8,"bow",false,input.aim);w.step(1/60,input);
 expect(s.enemies.some(x=>x.id===e.id)).toBe(false);
 expect(state.finale).toBe("spent");expect(state.wave).toBeUndefined();
 expect(s.environment!.castleBell?.ordinal).toBe(bell?.ordinal);
});
