import {expect,it,vi} from "vitest";
import {chapterBattlePortrait} from "../src/ui/chapterBattleFrame";
import {FOREST_FEIYE_ID,FOREST_LUNA_ID,FOREST_MEILU_ID} from "../src/data/characters";

it("uses dedicated square headshots only for the three otherwise missing complete-chapter HUD roles",()=>{
 vi.stubEnv("BASE_URL","./");
 vi.stubEnv("MODE","chapter-complete");
 vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 try{
  for(const [role,folder] of [[FOREST_LUNA_ID,"luna"],[FOREST_MEILU_ID,"meilu"],[FOREST_FEIYE_ID,"feiye"]] as const){
   const {path,square}=chapterBattlePortrait(role);
   expect(square).toBe(true);
   expect(path?.split("?")[0]).toBe("./assets/experimental-roles/"+folder+"/avatar.webp");
  }
  for(const role of ["ranger","warrior"] as const)expect(chapterBattlePortrait(role)).toMatchObject({path:expect.stringContaining("_portrait.webp"),square:false});
  vi.stubEnv("VITE_CHAPTER_EDITION","");
  expect(chapterBattlePortrait(FOREST_LUNA_ID).square).toBe(false);
 }finally{vi.unstubAllEnvs();}
});
