import {expect,test} from "vitest";
import {createRun} from "../src/core/create";
import {captureMia,crossingMiaMirror,damageMiaProp,newMia,stepMia} from "../src/core/castleMia";
import {newSelena,stepSelena} from "../src/core/castleSelena";
import {validMia,validSelena} from "../src/core/castleLateSave";
import {CASTLE_PILLARS} from "../src/data/castleMap";
const arena={player:{x:2050,y:1940,r:16},solids:CASTLE_PILLARS,width:3600,height:3600,speed:215};
const origin={x:1800,y:1800}, zero={x:0,y:0};
const json=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
test("Mia snapshots only real loadout, disjoint signature vs universal ranks, and bounds a restored mirror",()=>{
 const run=createRun("endless","ranger",51);
 run.player.weapons={bow:2,orbit:1,ember:3};
 run.player.skills=["lance","ward","storm"];
 const im=captureMia(run);
 expect(im).toEqual({character:"ranger",signature:{id:"bow",rank:2},universals:[{id:"ember",rank:3},{id:"orbit",rank:1}],buttons:["lance","ward","storm"]});
 run.player.attack=1e9;run.player.hp=2;run.player.crit=1;
 expect(captureMia(run)).toEqual(im);
 const s=newMia(51,im);
 expect(validMia(json(s),51,3600)).toBe(true);
 for(let i=0;i<90;i++)stepMia(s,2000,2000,origin,arena,.02);
 const mirror=s.props.find(x=>x.role==="mirror")!;
 const from={x:mirror.p.x-34,y:mirror.p.y},to={x:mirror.p.x+34,y:mirror.p.y};
 expect(crossingMiaMirror(s,from,to,false)?.id).toBe(mirror.id);
 expect(crossingMiaMirror(s,from,to,true)).toBeUndefined();
 s.switch={id:mirror.id,due:s.t+.7};damageMiaProp(s,mirror.id,10000);
 expect(s.switch).toBeUndefined();
 expect(crossingMiaMirror(s,from,to,false)).toBeUndefined();
 for(let i=0;i<60;i++)stepMia(s,999,2000,origin,arena,.02);
 expect(s.props.filter(x=>x.role!=="mirror").map(x=>x.role)).toEqual(["signature","skill"]);
 const target=s.props.find(x=>x.role==="signature")!;damageMiaProp(s,target.id,10000);
 for(let i=0;i<450;i++)stepMia(s,820,2000,origin,arena,.02);
 expect(s.props.some(x=>x.role==="signature")).toBe(false);
 expect(validMia(json(s),51,3600)).toBe(true);
 const wrong=json(s);wrong.imprint.universals.push({id:"bow",rank:2});expect(validMia(wrong,51,3600)).toBe(false);
});
test("Selena triggers 70/35/strict 10 independently, persists actual attack and interrupts finale on death",()=>{
 const s=newSelena(52);
 const tick=(hp:number,dt=.02)=>stepSelena(s,hp,1000,origin,arena,zero,dt);
 for(let i=0;i<60;i++)tick(701);
 expect(s.phase).toBe(0);expect(s.pending?.kind).toBe("star");
 expect(validSelena(json(s),52,3600)).toBe(true);
 tick(700);expect(s.phase).toBe(1);expect(s.pending).toBeUndefined();
 tick(350);expect(s.phase).toBe(2);
 tick(100);expect(s.finale).toBe("unused");tick(99);
 expect(s.finale).toBe("chant");expect(s.wave?.plan.rings).toHaveLength(4);
 const roundtrip=json(s);expect(validSelena(roundtrip,52,3600)).toBe(true);
 for(let i=0;i<72;i++){
  expect(tick(99)).toEqual(stepSelena(roundtrip,99,1000,origin,arena,zero,.02));
 }
 expect(tick(0)).toEqual([]);expect(s.finale).toBe("spent");
 expect(s.wave).toBeUndefined();expect(s.pending).toBeUndefined();
});

test("day and night use opposite valid halves: the same wall geometry both rewards and punishes moon based on actual crossing",()=>{
 const q=newSelena(56);q.phase=1;q.index=5;q.cool=0;
 stepSelena(q,620,1000,origin,arena,zero,.01);
 expect(q.pending?.mark).toBe("moon");
 expect(validSelena(json(q),56,3600)).toBe(true);
 const passes=json(q),fails=json(q);
 const mirror={...arena,player:{x:1550,y:1660,r:16}};
 let yes:ReturnType<typeof stepSelena>=[],no:ReturnType<typeof stepSelena>=[];
 for(let i=0;i<76;i++){
  yes.push(...stepSelena(passes,620,1000,origin,arena,zero,.02));
  no.push(...stepSelena(fails,620,1000,origin,mirror,zero,.02));
 }
 expect(yes.some(e=>e.type==="blessing")).toBe(true);
 expect(no).toContainEqual({type:"damage",damage:29});
});
