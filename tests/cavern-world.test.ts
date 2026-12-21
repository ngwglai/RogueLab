import {expect,it} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {createCavernQaRun,cavernTelegraphs} from "../src/core/cavernWorld";
import {newWave} from "../src/core/waves";
import {validateRun,saveRun} from "../src/services/storage";
const input={x:0,y:0,aim:{x:2000,y:1800}};
function boss(ordinal:number,qa=true){
 const s=qa?createCavernQaRun(4027):createRun("endless","ranger",4027,undefined,"ward","cavern");
 const n=ordinal*5-1;
 s.wave=newWave(n,0);s.time=s.wave.duration-.01;s.bossIndex=ordinal-1;
 const w=new World(s);w.step(.03,input);
 const found=s.enemies.find(e=>e.bossOrdinal===ordinal)!;
 expect(found).toBeDefined();
 return {w,s,found};
}
it("accepts a legitimate clean test save but cannot overwrite ordinary slots",()=>{
 const s=createCavernQaRun(4027);
 expect(s.environment!.crystals.length).toBeGreaterThan(0);
 expect(validateRun(structuredClone(s), "cavern").cavernQa).toBe(1);
 expect(()=>saveRun(s)).toThrow();
 expect(()=>validateRun({...s,environment:{...s.environment,mapId:"forest"}}, "cavern")).toThrow();
});
it("existing cavern stays default, isolated cavern enters Titan first and Alice second",()=>{
 expect(boss(1,false).found.kind).toBe("warden");
 expect(boss(1).found.kind).toBe("titan");expect(boss(2).found.kind).toBe("alice");
});
it("real World enters and announces Titan's first smash; mid-telegraph snapshot round-trips",()=>{
 const {w,s,found}=boss(1);
 for(let i=0;i<240&&!cavernTelegraphs(s).length;i++)w.step(1/60,input);
 expect(found.cavernBoss?.skill).toBe("smash");
 expect(cavernTelegraphs(s).some(t=>t.kind==="circle"&&t.r===158)).toBe(true);
 expect(validateRun(structuredClone(s), "cavern").enemies.find(e=>e.id===found.id)?.cavernBoss?.mode).toBe("tell");
});
it("real damage gateway drains front shield and emits feedback",()=>{
 const {w,found}=boss(2),before=found.cavernBoss!.shield!.durability;
 w.damage(found,50,"bow",false,{x:found.x+70,y:found.y});
 expect(found.cavernBoss!.shield!.durability).toBeLessThan(before);
 expect(w.effects.some(x=>x.kind==="shield")).toBe(true);
});

it("isolated cavern decoder refuses an ordinary map snapshot",async()=>{
 const {decodeCavernQa}=await import("../src/services/cavernQaStorage");
 expect(decodeCavernQa(createCavernQaRun(387)).cavernQa).toBe(1);
 expect(()=>decodeCavernQa(createRun("endless","ranger",387,undefined,"ward","cavern"))).toThrow();
});
