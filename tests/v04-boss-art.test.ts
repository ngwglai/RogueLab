import {expect,it,vi} from "vitest";
import {appendV04BossKeys,v04BossNeutral,v04OrdinaryEnemy,V04_BOSS_VISUALS} from "../src/render/v04BossArt";
import type {Enemy} from "../src/core/types";
const run={chapterTerrain04:"chapter-terrain-04-v1" as const};
it("admits only the selected real art family and live base pose",()=>{
 for(const [asset] of Object.entries(V04_BOSS_VISUALS)){
   if(!asset.endsWith(".v04-neutral")||asset.startsWith("enemy.")||asset.split(".").length!==4)continue;
   const id=asset.replace(".v04-neutral",""), role=id.split(".").at(-1) as Enemy["kind"];
   const e={kind:role,hp:120};
   expect(v04BossNeutral(run,e,id,true,()=>true)?.id).toBe(asset);
   expect(v04BossNeutral(run,e,id+".broken",true,()=>true)).toBeUndefined();
   expect(v04BossNeutral(run,e,id,true,()=>false)).toBeUndefined();
   expect(v04BossNeutral(run,{...e,hp:0},id,true,()=>true)).toBeUndefined();
 }
 const alice={kind:"alice",hp:120,cavernBoss:{shield:{broken:true}}} as Enemy;
 const queen={kind:"crystalQueen",hp:120,cavernQueen:{phase:1}} as Enemy;
 expect(v04BossNeutral(run,alice,"cavern.enemy.alice",true,()=>true)).toBeUndefined();
 expect(v04BossNeutral(run,alice,"cavern.enemy.alice.broken",true,()=>true)?.id).toBe("cavern.enemy.alice.broken.v04-neutral");
 expect(v04BossNeutral(run,queen,"cavern.enemy.crystalQueen.kaleidoscope",true,()=>true)?.id).toBe("cavern.enemy.crystalQueen.kaleidoscope.v04-neutral");
 expect(v04BossNeutral(run,queen,"cavern.enemy.crystalQueen",true,()=>true)).toBeUndefined();
});
it("prepares home/cross resources without querying the ordinary catalog for a new ID",async()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_BOSS_ART","1");
 try {
  const {artTasks}=await import("../src/render/prepareArt");
  const required=new Set(["garden.enemy.pudding"]);
  appendV04BossKeys(required,"forest");
  expect([...required].filter(x=>!x.endsWith(".v04-release")&&!x.endsWith(".v04-prepare"))).toEqual(["garden.enemy.pudding","enemy.archer.v04-neutral","enemy.seer.v04-neutral","enemy.shaman.v04-neutral","enemy.guard.v04-neutral","enemy.bomber.v04-neutral","enemy.butterfly.v04-neutral","enemy.fairy.v04-neutral","forest.enemy.warden.v04-neutral","forest.enemy.wolfKing.v04-neutral","forest.enemy.witch.v04-neutral","forest.enemy.flora.v04-neutral","garden.enemy.pudding.v04-neutral"]);
  const tm={exists:()=>false} as never;
  const selected=artTasks(tm,false,false,false,required).map(a=>a.name);
  expect(selected).toContain("v04-bosses/witch.webp");
  expect(selected).toContain("v04-bosses/pudding.webp");
  expect(selected).toContain("v04-bosses/pudding-release.webp");
  expect(selected).toContain("v04-bosses/pudding-prepare.webp");
  expect(selected).toContain("v04-bosses/witch-prepare.webp");
  expect(selected).not.toContain("v04-bosses/flora-prepare.webp");
  expect(selected).not.toContain("v04-bosses/mimi-prepare.webp");
  expect(selected).toContain("v04-bosses/flora-release.webp");
  expect(selected).not.toContain("v04-bosses/mimi-release.webp");
 } finally {vi.unstubAllEnvs();}
});

it("uses live ordinary forest actors but never dead, missing or mismatched environments",()=>{
 const forest={...run,environment:{mapId:"forest"}} as Parameters<typeof v04OrdinaryEnemy>[0];
 expect(v04OrdinaryEnemy(forest,{kind:"guard",hp:4},true,()=>true)?.id).toBe("enemy.guard.v04-neutral");
 expect(v04OrdinaryEnemy(forest,{kind:"guard",hp:0},true,()=>true)).toBeUndefined();
 expect(v04OrdinaryEnemy(forest,{kind:"guard",hp:4},true,()=>false)).toBeUndefined();
 expect(v04OrdinaryEnemy({...forest,environment:undefined},{kind:"guard",hp:4},true,()=>true)).toBeUndefined();
});

it("never guesses a mimic state: both files preload and only current behavior selects",()=>{
 const garden={...run,environment:{mapId:"garden"}} as Parameters<typeof v04OrdinaryEnemy>[0];
 const mimic={kind:"mimic",hp:5} as const, keys=new Set<string>();
 appendV04BossKeys(keys,"garden");
 expect(keys.has("enemy.mimicDormant.v04-neutral")&&keys.has("enemy.mimic.v04-neutral")).toBe(true);
 expect(v04OrdinaryEnemy(garden,mimic,true,()=>true)?.id).toBe("enemy.mimicDormant.v04-neutral");
 const awakened={...mimic,behavior:{awakened:true}} as Enemy;
 expect(v04OrdinaryEnemy(garden,awakened,true,()=>true)?.id).toBe("enemy.mimic.v04-neutral");
 expect(v04OrdinaryEnemy(garden,awakened,true,id=>id.includes("Dormant"))).toBeUndefined();
});

import {createRun} from "../src/core/create";
import {initializeTerrain04} from "../src/core/chapterTerrain04";
import {spawn} from "../src/core/director";
import {World} from "../src/core/world";
import {PRIVATE_CHAPTERS} from "../src/core/chapterRules";
import {mapDefinition} from "../src/data/maps";
import {CASTLE_RULESET} from "../src/data/castleMap";
import {campaignAtlasEntries} from "../src/ui/campaignAtlasData";
import {v04LibraryBossImage} from "../src/data/v04LibraryArt";
import {VISUALS} from "../src/data/visuals";
it("resolves each of the 17 actual chapter-pool identities, including actual elite spawns and Atlas",()=>{
 const atlas=campaignAtlasEntries(undefined,(...ids)=>ids.map(id=>VISUALS[id]).find(Boolean),{
  enemy:id=>v04LibraryBossImage(id,true,true),resolve:path=>"assets/"+path,
 });
 const ordinary=new Set<string>();
 for(const map of PRIVATE_CHAPTERS){
  const s=createRun("standard","ranger",183,undefined,undefined,map,map==="castle"?CASTLE_RULESET:undefined);
  initializeTerrain04(s,map);
  const world=new World(s), keys=new Set<string>();
  appendV04BossKeys(keys,map);
  const pool=mapDefinition(map);
  for(const [kind,elite] of [
   ...pool.spawns.map(row=>[row.kind,false] as const),
   ...pool.elite.map(kind=>[kind,true] as const),
  ]){
   ordinary.add(kind);
   const actor=spawn(world,kind,s.player,elite)!;
   expect(actor).toMatchObject({kind,elite});
   const snapshot=JSON.stringify(actor);
   const mapped=v04OrdinaryEnemy(s,actor,true,id=>keys.has(id));
   const entry=atlas.find(row=>row.id==="enemy:"+kind);
   if(kind==="crawler"||kind==="runner"){
    expect(mapped).toBeUndefined();
    expect(entry?.image).toBeTruthy();
   }else{
    const id="enemy."+(kind==="mimic"?"mimicDormant":kind)+".v04-neutral";
    expect(mapped?.id).toBe(id);
    expect(entry?.image).toBe("assets/v04-bosses/"+(kind==="mimic"?"mimic-awake":kind)+".webp");
   }
   expect(JSON.stringify(actor)).toBe(snapshot);
  }
 }
 expect(ordinary.size).toBe(17);
 for(const [kind,file] of Object.entries({warden:"warden",wolfKing:"wolfKing",titan:"titan"}))
  expect(atlas.find(row=>row.id==="enemy:"+kind)?.image).toBe("assets/v04-bosses/"+file+".webp");
});

it("keeps Selena pursuit and chant distinct, requires selected context and falls back when texture is absent",()=>{
 const boss=(phase:number,finale:string)=>({kind:"selena",hp:12,castleLate:{kind:"selena",phase,finale}} as Enemy);
 const image=(e:Enemy,id:string,available=true)=>v04BossNeutral(run,e,"castle.enemy.selena"+id,true,()=>available)?.id;
 expect(image(boss(1,"idle"),".pursuit")).toBeUndefined();
 expect(image(boss(2,"idle"),".pursuit")).toBe("castle.enemy.selena.pursuit.v04-neutral");
 expect(image(boss(2,"idle"),".finale")).toBeUndefined();
 expect(image(boss(2,"chant"),".pursuit")).toBeUndefined();
 expect(image(boss(2,"chant"),".finale")).toBe("castle.enemy.selena.finale.v04-neutral");
 expect(image(boss(2,"chant"),".finale",false)).toBeUndefined();
 const expected=["cavern.enemy.alice.broken","cavern.enemy.crystalQueen.kaleidoscope","castle.enemy.selena.pursuit","castle.enemy.selena.finale"];
 const preload=new Set(expected);
 appendV04BossKeys(preload,"garden");
 for(const key of expected)expect(preload.has(key+".v04-neutral")).toBe(true);
});
