import {expect,it} from "vitest";
import {damageGardenFood,gardenNotices,newGardenBoss,puddingSize,stepGarden,type GardenArena,type Mimi,type Pudding} from "../src/core/gardenEncounters";
const a:GardenArena={player:{id:1,x:400,y:180,r:15,hp:100,maxHp:100},normal:[],rocks:[],size:900};
const mimi=()=>newGardenBoss("mimi",{x:180,y:180},1000) as Mimi;
const pudding=()=>newGardenBoss("pudding",{x:180,y:180},1000) as Pudding;
it("real candy inversion changes only marked unclaimed sweets and is not a round AoE",()=>{
 const m=mimi();m.turn=3;m.cool=0;m.drops=[{id:9,p:{x:315,y:180},kind:"green",ttl:8}];
 stepGarden(m,a,.02);expect(gardenNotices(m)[0].shape).toBe("blink");
 for(let i=0;i<5;i++)stepGarden(m,a,.2);
 expect(m.drops[0].kind).toBe("purple");
});
it("feast is once, actual swallowed candy modifies finale, and player can intercept en route",()=>{
 const m=mimi();m.hp=399;
 m.drops=[{id:8,p:{x:221,y:180},kind:"pink",ttl:8},{id:9,p:{x:400,y:180},kind:"blue",ttl:8}];
 const event=stepGarden(m,a,.025);
 expect(event.some(e=>e.kind==="phase")).toBe(true);
 expect(event.some(e=>e.kind==="sweet"&&e.sweet==="blue")).toBe(true);
 for(let i=0;i<12;i++)stepGarden(m,a,.2);
 expect(m.consumed).toBe(1);expect(m.hp).toBeGreaterThan(399);
 m.hp=280;expect(stepGarden(m,a,.2).some(e=>e.kind==="phase")).toBe(false);
});
it("rolling candy physically rebounds, speeds up, and does not hit repeatedly in its lifetime",()=>{
 const m=mimi();m.rolls=[{p:{x:40,y:80},v:{x:-170,y:0},ttl:4,bounces:0,hit:[]}];
 const cell={...a,player:{...a.player,x:28,y:80}};
 const first=stepGarden(m,cell,.2);
 expect(m.rolls[0].v.x).toBeGreaterThan(170);
 expect(first.filter(e=>e.kind==="damage")).toHaveLength(1);
 expect(stepGarden(m,cell,.2).filter(e=>e.kind==="damage")).toHaveLength(0);
});
it("vacuum eats a normal monster exactly once, bypasses elite and other bosses, and pays only once after stuffed",()=>{
 const p=pudding();p.fullness=94;p.move="vacuum";p.stage="active";p.timer=1;
 const live={id:11,x:230,y:180,r:16,hp:40,maxHp:40,coins:7,xp:12};
 const world={...a,normal:[live,{...live,id:12,elite:true},{...live,id:13,boss:true}]};
 const effects=stepGarden(p,world,.025);
 expect(effects.filter(x=>x.kind==="consume")).toEqual([{kind:"consume",target:11}]);
 expect(p.move).toBe("stuffed");expect(p.purse.coins).toBe(7);
 let paid=[];
 for(let i=0;i<11;i++)paid.push(...stepGarden(p,world,.225).filter(x=>x.kind==="reward"));
 expect(paid).toEqual([{kind:"reward",coins:7,xp:12}]);
 p.hp=0;expect(stepGarden(p,world,.1)).toEqual([]);
});
it("destroyed split unit cannot return, and five fullness bands change radius",()=>{
 const p=pudding();p.fullness=61;
 p.food=[{id:5,p:{x:184,y:180},type:"split",hp:7,max:7,ttl:5,returnAt:0}];
 expect(damageGardenFood(p,5,12)).toBe(true);
 stepGarden(p,a,.025);expect(p.fullness).toBe(61);
 expect([0,25,50,75,100].map(n=>puddingSize(n).r)).toEqual([34,43,55,66,72]);
});

it("mid-feast serialization retains route and phase, rejects a forged duplicate ledger",async()=>{
 const {validGardenBoss}=await import("../src/core/gardenEncounters");
 const m=mimi();m.hp=390;stepGarden(m,a,.03);
 expect(validGardenBoss(JSON.parse(JSON.stringify(m)),a.size)).toBe(true);
 const bad=pudding();bad.swallowed=[4,4];expect(validGardenBoss(bad,a.size)).toBe(false);
});
