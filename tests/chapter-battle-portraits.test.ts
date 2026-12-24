import {expect,it,vi} from "vitest";
import {chapterBattlePortrait} from "../src/ui/chapterBattleFrame";
import {FOREST_FEIYE_ID,FOREST_LUNA_ID,FOREST_MEILU_ID} from "../src/data/characters";

it("uses dedicated square headshots for all five complete-chapter HUD roles",()=>{
 vi.stubEnv("BASE_URL","./");
 vi.stubEnv("MODE","chapter-complete");
 vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 try{
  for(const role of [FOREST_LUNA_ID,FOREST_MEILU_ID,FOREST_FEIYE_ID,"ranger","warrior"] as const){
   const {path,square}=chapterBattlePortrait(role);
   expect(square).toBe(true);
   expect(path?.split("?")[0]).toBe("./assets/v05/"+role+"-face.webp");
  }
  vi.stubEnv("VITE_CHAPTER_EDITION","");
  expect(chapterBattlePortrait(FOREST_LUNA_ID).square).toBe(false);
 }finally{vi.unstubAllEnvs();}
});
