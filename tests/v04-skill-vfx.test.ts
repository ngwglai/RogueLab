import {expect,it} from "vitest";
import {Combat} from "../src/core/combat";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {spawn} from "../src/core/director";
import {FOREST_RULESET} from "../src/core/forestCombatState";
import {initializeTerrain04} from "../src/core/chapterTerrain04";
import {cavernTwinTick,pairTwins} from "../src/core/cavernTwins";
import {authoredCue04,hostilePrism04,paintAuthoredSkillVfx04} from "../src/render/v04SkillVfx";

it("draws the actual released Luna beam, without manufacturing a hit or persisting after expiry",()=>{
 const s=createRun("standard","forest-luna",907,undefined,"ward","forest",FOREST_RULESET);
 const c=new Combat(s);
 const hit=spawn(c,"crawler",{x:1910,y:1800})!,other=spawn(c,"crawler",{x:2210,y:1800})!;
 s.rocks=[{x:2170,y:1800,r:12}];c.grid.rebuild(s.enemies);
 const health=[hit.hp,other.hp];
 c.auto(1/60,{x:2400,y:1800});
 const token=c.effects.find(x=>x.kind==="lunaBeam")!;
 expect(token).toBeTruthy();
 expect(authoredCue04(token)).toMatchObject({kind:"crystal-beam",shape:{radius:358,width:36}});
 expect(hit.hp).toBeLessThan(health[0]);expect(other.hp).toBe(health[1]);
 const before=JSON.stringify(s);
 const trace:string[]=[];const g=new Proxy({}, {get(_,p){return (..._a:unknown[])=>{trace.push(String(p));return g;}}});
 expect(paintAuthoredSkillVfx04(g as never,{chapterTerrain04:"chapter-terrain-04-v1"},[token],p=>({x:p.x-1450,y:p.y-1480}),{width:1000,height:700})).toBe(1);
 expect(trace).toContain("fillPath");expect(JSON.stringify(s)).toBe(before);
 expect(authoredCue04({...token,life:0})).toBeUndefined();
 expect(authoredCue04({...token,kind:"lunaAimMarker"})).toBeUndefined();
});

it("facets real Narlie bullets inside real projectile radius and ignores unrelated/expired ones",()=>{
 const s=createRun("standard","ranger",183,undefined,undefined,"cavern");
 initializeTerrain04(s,"cavern");const w=new World(s);
 Object.assign(s.player,{x:1800,y:1800});
 const a=spawn(w,"narlie",{x:1690,y:1800})!,b=spawn(w,"noya",{x:2030,y:1800})!;
 pairTwins(a,b);a.cavernTwin!.cool=0;
 cavernTwinTick(w,a,.1);expect(s.bullets).toHaveLength(0);
 cavernTwinTick(w,a,.7);expect(s.bullets).toHaveLength(5);
 for(const shot of s.bullets){
  expect(hostilePrism04(shot)?.radius).toBe(shot.r);
  expect(hostilePrism04({...shot,source:"noya"})).toBeUndefined();
  expect(hostilePrism04({...shot,enemy:false})).toBeUndefined();
  expect(hostilePrism04({...shot,life:0})).toBeUndefined();
 }
});

import {castForest,stepForestAttack} from "../src/core/forestCombatActions";
import {hostileMaterial04,paintHostilePrisms04,zoneBody04} from "../src/render/v04SkillVfx";

const stage={chapterTerrain04:"chapter-terrain-04-v1"} as const;
const screen={width:420,height:360};
const proj=(p:{x:number;y:number})=>({x:p.x-1590,y:p.y-1620});

it.each([
 ["ranger",0,"arrow-release"],["ranger",1,"gust"],["ranger",2,"focus-chord"],
 ["warrior",0,"sword-ready"],["warrior",1,"ward"],["warrior",2,"blade-storm"],["forest-luna",1,"magic-amp"],
 ["forest-feiye",0,"ember-birth"],["forest-feiye",1,"dread"],["forest-feiye",2,"ember-crown"],
 ["forest-meilu",0,"ward"],["forest-meilu",1,"petal-heal"],["forest-meilu",2,"ward"],
] as const)("takes %s slot %s's %s from a real successful cast", (role,slot,kind)=>{
 const s=createRun("standard",role,77,undefined,"ward","forest",FOREST_RULESET);
 const c=new Combat(s);s.rocks=[];
 expect(castForest(c,slot,{x:s.player.x+80,y:s.player.y})).toBe(true);
 const event=c.effects.find(x=>authoredCue04(x)?.kind===kind);
 expect(event).toBeDefined();
 expect(authoredCue04({...event!,life:0})).toBeUndefined();
});

it("Lief's actual timed release differs from charging",()=>{
 const s=createRun("standard","ranger",182,undefined,"ward","forest",FOREST_RULESET);
 const c=new Combat(s);
 expect(castForest(c,2,{x:1900,y:1800})).toBe(true);
 expect(c.effects.some(e=>e.kind==="liefVolley")).toBe(false);
 s.time+=.8;stepForestAttack(c,.1);
 const shot=c.effects.find(e=>e.kind==="liefVolley");
 expect(shot&&authoredCue04(shot)?.kind).toBe("arrow-volley");
});

function recorder(){
 const points:number[][]=[];
 let g:unknown;
 g=new Proxy({}, {get(_,prop){return (...a:number[])=>{
   if(prop==="moveTo"||prop==="lineTo")points.push(a);
   return g;
 };}});
 return {g:g as never,points};
}
it.each([
 ["warden","thorn"],["eina","gear"],["aili","silk"],["pudding","candy"],
 ["witch","moon"],["wolfKing","claw"],["archer","blade"],["hexer","hex"],["bomber","ember"],["narlie","crystal"],
] as const)("encodes %s as %s within the real core", (source,material)=>{
 const s=createRun("standard","ranger",77);
 const c=new Combat(s);
 expect(c.shoot({x:1800,y:1800},{x:.6,y:.8},12,"enemy",source,true)).toBe(true);
 const b=s.bullets.at(-1)!;
 expect(hostileMaterial04(b)?.material).toBe(material);
 const before=JSON.stringify(b),{g,points}=recorder();
 expect(paintHostilePrisms04(g,[b],proj,screen)).toBe(1);
 expect(points.length).toBeGreaterThan(3);
 expect(points.every(([x,y])=>Math.hypot(x-210,y-180)<=b.r+.000001)).toBe(true);
 expect(JSON.stringify(b)).toBe(before);
 expect(paintHostilePrisms04(g,[{...b,life:0}],proj,screen)).toBe(0);
 expect(paintHostilePrisms04(g,[b],()=>({x:-1000,y:0}),screen)).toBe(0);
});

it("draws launched hostile areas, never delayed forecasts, dead owner or wolf dash predictions",()=>{
 const s=createRun("standard","ranger",77);
 const c=new Combat(s);
 const boss=spawn(c,"warden",{x:1800,y:1800})!;
 const z=c.zone(boss,70,16,"forestSlam",true,.5,.21,"warden")!;
 z.forestOwner=boss.id;
 expect(zoneBody04(z)).toBeUndefined();
 z.delay=0;
 expect(zoneBody04(z)).toMatchObject({owner:boss.id,material:"thorn"});
 expect(zoneBody04({...z,kind:"forestBite"})).toBeUndefined();
 const {g,points}=recorder();
 paintHostedCombatVfx04(g,{...stage,zones:[z],enemies:[boss]},[],proj,screen);
 expect(points.length).toBeGreaterThan(8);
 expect(points.every(([x,y])=>Math.hypot(x-210,y-180)<=z.r)).toBe(true);
 const initial=points.length;
 boss.hp=0;
 paintHostedCombatVfx04(g,{...stage,zones:[z],enemies:[boss]},[],proj,screen);
 expect(points).toHaveLength(initial);
});

import {activeHostBodies04,paintHostedCombatVfx04} from "../src/render/v04SkillVfx";
import {emitVisualEvent04,visualEvents04,stepVisualEvents04} from "../src/core/chapterVisualEvents04";
import {createGardenQaRun,gardenWorldTick} from "../src/core/gardenWorld";
import {newWave} from "../src/core/waves";
import {newSelena,stepSelena,selenaLinks} from "../src/core/castleSelena";
import type {Pudding} from "../src/core/gardenEncounters";

function vfxGarden(n:number){
 const s=createGardenQaRun(43);
 s.wave=newWave(n*5-1,0);s.time=s.wave.duration-.01;s.bossIndex=n-1;
 const w=new World(s);
 w.step(.03,{x:0,y:0,aim:{x:2100,y:1800}});
 Object.assign(s,stage);
 return {s,w,e:s.enemies.find(x=>x.bossOrdinal===n)!};
}
it("siphon body belongs only to active Pudding and consumed loot gets one transient receipt",()=>{
 const {s,w,e}=vfxGarden(2),q=e.gardenBoss as Pudding;
 e.x=400;e.y=400;q.p={x:400,y:400};q.fullness=94;q.move="vacuum";q.timer=1;q.dir={x:1,y:0};
 q.stage="tell";expect(activeHostBodies04(s)).toEqual([]);
 q.stage="active";expect(activeHostBodies04(s)).toMatchObject([{kind:"vacuum",r:260+q.r,id:e.id}]);
 const enemy=spawn(w,"crawler",{x:450,y:400})!;Object.assign(enemy,{x:450,y:400,elite:false});
 gardenWorldTick(w,e,.025,spawn);
 expect(enemy.hp).toBe(0);
 expect(visualEvents04(s)).toMatchObject([{kind:"consume",source:"pudding",id:enemy.id,p:{x:450,y:400},end:{x:400,y:400}}]);
 expect(visualEvents04(structuredClone(s))).toHaveLength(0);
 for(let i=0;i<5;i++)stepVisualEvents04(s,.1);
 expect(visualEvents04(s)).toHaveLength(0);
});
it("Nicole destruction versus live explosion have distinct real effect IDs and no double receipt",()=>{
 const {s,w,e}=vfxGarden(3),n=e.gardenNicole!;
 const box=(fuse:number)=>({id:n.next++,kind:"red" as const,p:{x:s.player.x,y:s.player.y},vx:0,vy:0,fuse,chain:0,hp:21,armed:true,kickUntil:0});
 const broken=box(.9),explode=box(.32);
 n.boxes=[broken,explode];gardenWorldTick(w,e,.025,spawn);
 const actor=s.enemies.find(x=>x.gardenProp?.local===broken.id)!;
 w.damage(actor,10000,"bow",false,{x:actor.x-50,y:actor.y});
 w.damage(actor,10000,"bow",false,{x:actor.x-50,y:actor.y});
 expect(visualEvents04(s).filter(x=>x.kind==="box-break").map(x=>x.id)).toEqual([actor.id]);
 for(let i=0;i<22;i++)gardenWorldTick(w,e,.025,spawn);
 expect(visualEvents04(s).filter(x=>x.kind==="clock-blast").map(x=>[x.owner,x.id])).toEqual([[e.id,explode.id]]);
});
it("Aili real pull becomes an anchored braid and its dead puppet removes it",()=>{
 const {s,w,e}=vfxGarden(4),a=e.gardenAili!;
 e.hp=e.maxHp*.5;a.phase=1;a.clock=99;
 const id=a.serial++;
 a.puppets=[{id,role:"bear",p:{x:1360,y:1700},hp:60,max:135,timer:50,severed:false,fuse:0}];
 a.link={to:id,ttl:1};s.player.x=1800;s.player.y=1700;
 const previous=s.player.x;
 gardenWorldTick(w,e,.025,spawn);
 expect(s.player.x).toBeLessThan(previous);
 expect(activeHostBodies04(s)[0]).toMatchObject({kind:"thread",end:{x:s.player.x,y:s.player.y}});
 a.puppets[0].hp=0;
 expect(activeHostBodies04(s)).toEqual([]);
});
it("Selena geometry enters at sustained gameplay timing; real pull and link paths are exact",()=>{
 const s=createRun("standard","ranger",77),w=new World(s),b=spawn(w,"selena",{x:1820,y:1800})!;
 const clock=b.castleLate=newSelena(b.id);
 const tick=(dt:number)=>stepSelena(clock,b.hp,b.maxHp,b,{player:{...s.player,r:16},speed:200,width:3600,height:3600,solids:[]},{x:0,y:0},dt);
 clock.pending={kind:"gravity",at:.08,until:.35,p:{x:1850,y:1800},dir:{x:1,y:0},index:1,fired:false};
 expect(activeHostBodies04(s)).toEqual([]);
 const pull=tick(.095).find(x=>x.type==="pull")!;
 expect(pull).toBeTruthy();
 expect(activeHostBodies04(s)).toMatchObject([{kind:"gravity",p:pull.at,r:pull.r}]);
 clock.pending={kind:"links",at:clock.t,until:clock.t+.5,p:{x:1850,y:1800},dir:{x:1,y:0},index:1,fired:false};
 const links=selenaLinks(clock.pending,clock.t);
 expect(activeHostBodies04(s).map(x=>["end" in x&&x.p,"end" in x&&x.end])).toEqual(links);
 b.hp=0;expect(activeHostBodies04(s)).toEqual([]);
});
it("settlement pays once and emits a finale only for the actual defeated boss",()=>{
 const {s,w,e}=vfxGarden(1);
 const before=s.stats.kills;
 w.damage(e,1e8,"bow",false,{x:e.x-50,y:e.y});
 w["settleDeaths"]();w["settleDeaths"]();
 expect(s.stats.kills).toBe(before+1);
 expect(visualEvents04(s)).toMatchObject([{kind:"defeat",id:e.id,source:e.kind}]);
 const {g,points}=recorder();paintHostedCombatVfx04(g,s,[],p=>({x:p.x-e.x+210,y:p.y-e.y+180}),screen);
 expect(points.length).toBeGreaterThan(0);
});

it("Nicole's opening and rewind are the actual vulnerable state transitions",()=>{
 const {s,w,e}=vfxGarden(3),n=e.gardenNicole!;
 n.mode="hunt";n.power=0;
 gardenWorldTick(w,e,.025,spawn);
 expect(n.mode).toBe("wind");
 expect(visualEvents04(s).map(x=>x.kind)).toContain("clock-open");
 n.clock=.01;gardenWorldTick(w,e,.025,spawn);
 expect(n.mode).toBe("hunt");
 expect(visualEvents04(s).filter(x=>x.kind==="clock-rewind")).toHaveLength(1);
});

it.each([
 ["ranger","lief","lief:q"],["warrior","eirin","eirin:q"],["forest-luna","luna","luna:q"],
 ["forest-feiye","feiye","feiye:q"],["forest-meilu","meilu","meilu:bloom"],
] as const)("emits %s ink only on accepted loss; duplicate hit, shield-only and card stay distinct",(role,label,credit)=>{
 const s=createRun("standard",role,77,undefined,"ward","forest",FOREST_RULESET);
 Object.assign(s,stage);s.rocks=[];
 const c=new Combat(s),origin={x:1720,y:1800},target=spawn(c,"crawler",{x:1800,y:1800})!;
 const type={kind:"hit",damageType:"skill",credit,attackId:101} as const;
 c.damage(target,6,"bow",false,origin,type);c.damage(target,6,"bow",false,origin,type);
 expect(visualEvents04(s)).toMatchObject([{kind:"role-contact",source:label,id:101,end:origin}]);
 target.behavior={...(target.behavior??{}),shield:500} as typeof target.behavior;
 c.damage(target,6,"bow",false,origin,{...type,attackId:102});
 target.behavior!.shield=0;
 c.damage(target,6,"bow",false,origin,{...type,attackId:103,damageType:"card"});
 expect(visualEvents04(s)).toHaveLength(1);
 const {g,points}=recorder();
 paintAuthoredSkillVfx04(g,s,[],p=>({x:p.x-target.x+210,y:p.y-target.y+180}),screen);
 expect(points.length).toBeGreaterThan(0);
 for(let i=0;i<3;i++)stepVisualEvents04(s,.1);
 expect(visualEvents04(s)).toHaveLength(0);
});

it("dense contact refresh cannot evict a boss settlement or a live mechanism receipt",()=>{
 const s=createRun("standard","ranger",19);Object.assign(s,stage);
 const p={x:1800,y:1800};
 emitVisualEvent04(s,{kind:"defeat",p,radius:60,source:"warden",id:700});
 for(let i=0;i<22;i++)emitVisualEvent04(s,{kind:"clock-blast",p,radius:24,source:"nicole",id:i});
 for(let i=0;i<800;i++)emitVisualEvent04(s,{kind:"role-contact",p,radius:15,source:"lief",id:i});
 expect(visualEvents04(s)).toHaveLength(24);
 expect(visualEvents04(s).filter(x=>x.kind==="role-contact")).toHaveLength(1);
 emitVisualEvent04(s,{kind:"clock-rewind",p,radius:42,source:"nicole",id:701});
 expect(visualEvents04(s).filter(x=>x.kind==="role-contact")).toHaveLength(0);
 expect(visualEvents04(s).filter(x=>x.kind==="clock-blast")).toHaveLength(22);
 expect(visualEvents04(s).some(x=>x.kind==="defeat")).toBe(true);
});
