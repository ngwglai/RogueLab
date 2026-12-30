import {it,expect,vi} from "vitest";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {terrainBoundaryFits04} from "../src/core/chapterTerrain04";
import {features06} from "../src/data/chapterTerrain04";
import {spawn} from "../src/core/director";
import {World} from "../src/core/world";
import {v04LibrarySkillImage} from "../src/data/v04LibraryArt";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {existsSync} from "node:fs";
import {motif06} from "../src/render/hazards06";
import type {Zone} from "../src/core/types";
function preview(){
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_PROGRESS_MODE","preview");vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");
}
for(const map of ["forest","cavern","garden","castle"] as const)it("resumes varied, separated "+map+" layouts with the same seed",()=>{
 preview();
 try{
  const patterns=new Set<string>();
  for(let i=0;i<64;i++){
   const seed=Math.imul(104729,i)>>>0;
   const run=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:map,hero:"ranger",mode:"standard",seed,id:"6".repeat(32)},"chapters-v2").current!;
   const props=features06(map,seed);
   patterns.add(JSON.stringify(props));
   expect(props.length).toBeGreaterThanOrEqual(12);
   expect(props.every(({center:p,radius:r},i)=>terrainBoundaryFits04(map,p,r)&&Math.hypot(p.x-run.player.x,p.y-run.player.y)>r+250&&
    props.slice(0,i).every(o=>Math.hypot(o.center.x-p.x,o.center.y-p.y)>=o.radius+r+158))).toBe(true);
   if(i<5)expect(decodeChapterRun(JSON.parse(JSON.stringify(run)),"chapters-v2").rocks).toEqual(run.rocks);
  }
  expect(patterns.size).toBe(64);
 }finally{vi.unstubAllEnvs();}
},30000);
it("changes only new campaign spawns, including the logarithmic increase",()=>{
 preview();
 try{
  for(const time of [0,60,600]){
   const factor=1+.12*Math.log1p(time/60);
   const fresh=createChapterRun(freshChapterProgress(),"forest","ranger","standard",31,"5".repeat(32),undefined,undefined,undefined,true);
   fresh.time=time;
   const old=structuredClone(fresh);delete old.layout06;
   for(const kind of ["crawler","witch"] as const){
    const pos={x:1800,y:1800};
    const a=spawn(new World(fresh),kind,pos)!,b=spawn(new World(old),kind,pos)!;
    expect(a.hp/b.hp).toBeCloseTo(factor*(kind==="witch"?1:3));
    expect(a.damage/b.damage).toBeCloseTo(3*factor);
    expect(a.speed).toBe(b.speed);
   }
  }
 }finally{vi.unstubAllEnvs();}
},30000);
it("maps all hero/slot pairs plus dash to different illustrated icons",()=>{
 preview();
 try{
  const paths=new Set(["v05/skill-dash.webp"]);
  for(const id of PRIVATE_CHAPTER_HEROES)for(const slot of [0,1,2] as const)paths.add(v04LibrarySkillImage(id,slot)!.path);
  expect(paths.size).toBe(16);
  for(const path of paths)expect(existsSync("qa/assets/"+path)).toBe(true);
 }finally{vi.unstubAllEnvs();}
},30000);
it("separates monster tells and omits a radial overlay from linear attacks",()=>{
 const z={kind:"meteor",source:"seer"} as Zone;
 expect(motif06(z)).toBe("meteor");z.source="bomber";expect(motif06(z)).toBe("fuse");
 expect(motif06({...z,shape:{kind:"bar"} as Zone["shape"]})).toBeUndefined();
},30000);

import {newWave,tickWaves} from "../src/core/waves";
it("applies the authored forest tuning once, after normal growth, only to admitted bosses",()=>{
 preview();
 try{
  const r=createChapterRun(freshChapterProgress(),"forest","ranger","standard",31,"5".repeat(32),undefined,undefined,undefined,true);
  expect(r.layout06).toBe(true);
  const w=new World(r);
  const kinds=["warden","wolfKing","witch","flora"] as const;
  // V1.16 regional weights × V1.17 per-boss encounter tuning, not a second pass on tick.
  const factors=[.75*1.12,.9*3.45,1.6*1.65,1.5*1.8];
  for(const [i,kind] of kinds.entries()){
    r.time=144+199*i;
    r.wave=newWave(5*(i+1),r.time);
    const control=spawn(new World(structuredClone(r)),kind)!;
    tickWaves(w,1/60,spawn);
    const e=r.enemies.find(x=>x.bossOrdinal===i+1)!;
    expect(e.kind).toBe(kind);
    expect(e.maxHp).toBeCloseTo(control.maxHp*factors[i]);
    expect(e.hp).toBe(e.maxHp);
    expect(e.damage).toBe(control.damage);
    expect(e.speed).toBe(control.speed);
    e.hp-=10;
    tickWaves(w,1/60,spawn);
    expect(e.hp).toBeCloseTo(e.maxHp-10);
  }
 }finally{vi.unstubAllEnvs();}
});
