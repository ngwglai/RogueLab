import {expect,it} from "vitest";
import {v04LibraryBossImage,v04LibrarySkillImage} from "../src/data/v04LibraryArt";
it("resolves identity without exposing unreleased assets, changing discovers or pretending atlas is one portrait",()=>{
 expect(v04LibraryBossImage("witch",true,true)).toEqual({path:"v04-bosses/witch.webp"});
 expect(v04LibraryBossImage("witch",false,true)).toBeUndefined();
 expect(v04LibraryBossImage("narlie",true,false)).toBeUndefined();
 expect(v04LibraryBossImage("narlie",false,true)?.crop).toEqual({x:0,y:0,width:384,height:256,imageWidth:1536,imageHeight:256});
 expect(v04LibraryBossImage("noya",false,true)?.path).toBe("v04-twins/noya.webp");
 expect(v04LibraryBossImage("crawler",true,true)).toBeUndefined();
});
it("keeps scoped class slot art without replacing a legacy common glyph used by another role",()=>{
 expect(v04LibrarySkillImage("forest-luna",0,true)?.path).toBe("v04-library/prism.svg");
 expect(v04LibrarySkillImage("forest-meilu",1,true)?.path).toBe("v04-library/bloom.svg");
 expect(v04LibrarySkillImage("forest-meilu",0,true)?.path).toBe("v04-library/ward.svg");
 expect(v04LibrarySkillImage("forest-meilu",0,false)).toBeUndefined();
 expect(v04LibrarySkillImage("warrior",0,true)).toBeUndefined();
});

import {vi} from "vitest";
import {loadConfigFromFile} from "vite";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {v04ChapterHeroPortrait} from "../src/data/v04LibraryArt";
import {V04_BOSS_VISUALS} from "../src/render/v04BossArt";
import {campaignImage} from "../src/ui/campaignChapterMenu";

it("resolves real chapter UI portraits without overwriting battle art or legacy fallbacks",()=>{
 const doc={baseURI:"https://example.test/RogueLab/chapters/chapters-qa.html"} as Document;
 vi.stubEnv("MODE","chapter-complete");
 vi.stubEnv("BASE_URL","./");
 vi.stubEnv("VITE_CHAPTER_PORTRAIT_ART","1");
 try{
  for(const hero of PRIVATE_CHAPTER_HEROES){
   const path="v04-portraits/"+hero+".webp";
   expect(v04ChapterHeroPortrait(hero)).toEqual({path});
   expect(new URL(campaignImage(doc,"forest.portrait."+hero)!).pathname).toBe("/RogueLab/chapters/assets/"+path);
  }
  vi.stubEnv("MODE","chapter-forest-v2");
  expect(v04ChapterHeroPortrait("ranger")).toBeUndefined();
  expect(new URL(campaignImage(doc,"forest.portrait.ranger")!).pathname).not.toContain("v04-portraits");
 }finally{vi.unstubAllEnvs();}
});

it("the actual Vite asset emitter ships all approved enemy, player and outcome art by default in both complete chapter states only",async()=>{
 const emit=async(mode:string)=>{
  const loaded=await loadConfigFromFile({command:"build",mode},resolve("vite.config.ts"));
  expect(loaded?.config.base).toBe("./");
  const assets=new Map<string,Buffer>();
  const plugins=(loaded?.config.plugins??[]).flat();
  for(const plugin of plugins){
   if(!plugin||typeof plugin!=="object"||!("generateBundle" in plugin))continue;
   Reflect.apply(plugin.generateBundle as (...args:never[])=>void,{emitFile:(item:{fileName:string; source:Buffer})=>assets.set(item.fileName,item.source)},[]);
  }
  return assets;
 };
 for(const flag of ["VITE_CHAPTER_PORTRAIT_ART","VITE_CHAPTER_BOSS_ART","VITE_CHAPTER_CHARACTER_ART","VITE_CHAPTER_TWIN_ART","VITE_RANGER_GAIT_04"])
  vi.stubEnv(flag,undefined);
 vi.stubEnv("VITE_PROGRESS_MODE","preview");
 try{
  const chapter=await emit("chapter-complete"), legacy=await emit("chapter-forest-v2");
  const boss=Object.values(V04_BOSS_VISUALS).map(v=>"assets/"+v);
  const portraits=PRIVATE_CHAPTER_HEROES.map(h=>"assets/v04-portraits/"+h+".webp");
  expect(new Set(boss).size).toBe(58);
  expect(Object.keys(V04_BOSS_VISUALS).filter(k=>!k.startsWith("enemy."))).toHaveLength(42);
  expect(Object.keys(V04_BOSS_VISUALS).filter(k=>k.startsWith("enemy."))).toHaveLength(16);
  const players=PRIVATE_CHAPTER_HEROES.map(h=>"assets/v04-players/"+h+".webp");
  const walks=PRIVATE_CHAPTER_HEROES.map(h=>"assets/v04-players/"+h+"-walk.webp");
  const outcomes=PRIVATE_CHAPTER_HEROES.flatMap(h=>["victory","defeat"].map(kind=>"assets/v04-portraits/result-"+kind+"/"+h+".webp"));
  for(const path of [...boss,...portraits,...players,...outcomes,...walks,"assets/v04-twins/narlie.webp","assets/v04-twins/noya.webp"]){
   expect(chapter.get(path)?.equals(readFileSync(resolve("qa",path))),path).toBe(true);
   expect(legacy.has(path)).toBe(false);
  }
  vi.stubEnv("VITE_PROGRESS_MODE","release");
  const release=await emit("chapter-complete");
  for(const path of [...players,...walks])expect(release.get(path)?.equals(chapter.get(path)!),path).toBe(true);
  vi.stubEnv("VITE_RANGER_GAIT_04","0");
  const disabled=await emit("chapter-complete");
  for(const path of walks)expect(disabled.has(path)).toBe(false);
 }finally{vi.unstubAllEnvs();}
});
