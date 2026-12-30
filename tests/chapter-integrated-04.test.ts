import {expect,it,vi} from "vitest";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {chapterDatabaseName,decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
it("opens the real 04 preview authority on all forty chapter starts without reusing previous or release storage",()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_PROGRESS_MODE","preview");
 try{
  const old=chapterDatabaseName("chapters-v2");
  vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");
  const preview=chapterDatabaseName("chapters-v2");
  expect(preview).toBe("roguelab-four-chapters-04-rooms-v1-preview");
  expect(preview).not.toBe(old);
  let n=1;
  for(const chapter of ["forest","cavern","garden","castle"])
   for(const hero of PRIVATE_CHAPTER_HEROES)
    for(const mode of ["standard","endless"] as const){
     const slot=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter,hero,mode,seed:183,id:(n++).toString(16).padStart(32,"0")},"chapters-v2");
     const run=decodeChapterRun(JSON.parse(JSON.stringify(slot.current)),"chapters-v2");
     expect(run.chapterTerrain04).toBe("chapter-terrain-04-v1");
     expect(run.environment?.mapId).toBe(chapter);
     const wall=run.rocks.find(r=>r.terrainStructure04===true);
     if(chapter==="forest")expect(wall).toBeUndefined();
     else{
      expect(wall).toBeDefined();
      const stripped=structuredClone(run);delete stripped.rocks.find(r=>r.terrainStructure04===true)!.terrainStructure04;
      expect(()=>decodeChapterRun(stripped,"chapters-v2")).toThrow();
     }
     const saved=nextChapterSlot(slot,slot.revision,{kind:"save",run},"chapters-v2");
     expect(saved.current?.recordId).toBe(run.recordId);
    }
  expect(n).toBe(41);
  vi.stubEnv("VITE_PROGRESS_MODE","release");
  expect(chapterDatabaseName("chapters-v2")).toBe("roguelab-four-chapters-04-rooms-v1");
  expect(()=>nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"castle",hero:"ranger",mode:"standard",seed:183,id:"d".repeat(32)},"chapters-v2")).toThrow();
 }finally{vi.unstubAllEnvs();}
});
