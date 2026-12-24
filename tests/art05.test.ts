import {expect,it,vi} from "vitest";
import {existsSync,readFileSync} from "node:fs";
import {figure05,sheets05,sheetFrames05,terrain05,heroPose05} from "../src/data/art05";
import {FOREST_CARDS} from "../src/data/cards/starlight";
import {talents} from "../src/core/campaign";
import {icon05} from "../src/ui/icons05";
import type {Run} from "../src/core/types";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";

it("maps each progression item to its own illustrated cell",()=>{
 const icons=[...FOREST_CARDS.keys(),...Object.keys(talents).map(k=>"talent:"+k)].map(icon05);
 expect(icons).not.toContain(undefined);expect(new Set(icons).size).toBe(icons.length);
});
it("checks real canvas dimensions, frame bounds and the protected cast",()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 try{
  expect(Object.keys(sheets05)).toHaveLength(20);
  for(const [key,path] of Object.entries(sheets05)){
   const id=key.split(".").at(-2)!;
   for(const suffix of ["","-face"] as const)expect(existsSync("qa/assets/"+figure05(id,suffix))).toBe(true);
   const f=readFileSync("qa/assets/"+path);
   expect(f.toString("ascii",12,16)).toBe("VP8X");
   const width=f.readUIntLE(24,3)+1,height=f.readUIntLE(27,3)+1;
   expect(Math.max(width,height)).toBeLessThanOrEqual(2048);
   expect(width%384+height%256).toBe(0);
   expect(width*height/(384*256)).toBeGreaterThanOrEqual(sheetFrames05(key));
  }
  for(const path of Object.values(terrain05))expect(existsSync("qa/assets/"+path)).toBe(true);
  for(const id of ["noya","narlie","crawler","archer","fairy","guard"])expect(figure05(id)).toBeUndefined();
  for(const character of PRIVATE_CHAPTER_HEROES){
   const s={character,chapterTerrain04:"chapter-terrain-04-v1",time:1} as Run;
   for(const [action,phase] of [["run",""],["cast","prepare"],["idle","release"],["hurt",""],["defeat",""]]){
    const q=heroPose05(s,action,phase,()=>true)!;
    expect(q.frame).toBeLessThan(sheetFrames05(q.id));expect(sheets05[q.id]).toContain(character);
   }
  }
 }finally{vi.unstubAllEnvs();}
});

import {createCampaignSkillPreview} from "../src/ui/campaignSkillPreview";
it("casts all 15 preview skills with the development opening draw enabled",()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_PROGRESS_MODE","preview");vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");
 try{
  for(const hero of PRIVATE_CHAPTER_HEROES)for(const i of [0,1,2] as const){
   const sim=createCampaignSkillPreview(hero,i);
   expect(sim.run.phase).toBe("playing");
   for(let j=0;j<120;j++)sim.advance();
   expect(sim.run.player.cooldowns[i],hero+" "+i).toBeGreaterThan(0);
  }
 }finally{vi.unstubAllEnvs();}
});
