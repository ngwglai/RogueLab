import {afterEach,beforeEach,expect,test,vi} from "vitest";
import {chapterAvailable,freshChapterProgress,createChapterRun,readChapterProgress} from "../src/core/chapterProgress";
import {chapterTalentPath,trainChapterTalent,fullChapterRanks} from "../src/core/chapterForestTalents";
import {toyRelease,toyScope,setToyOwner} from "../src/toy/context";
import {chapterDatabaseName} from "../src/services/expeditionStorage";
import {ChapterScore14} from "../src/services/chapterScore14";
beforeEach(()=>{
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
 vi.stubEnv("VITE_PROGRESS_MODE","release");vi.stubEnv("VITE_ROGUELAB_TOY","1");vi.stubEnv("VITE_ROGUELAB_TOY_RELEASE","1");
});afterEach(()=>vi.unstubAllEnvs());
const id=(i:number)=>i.toString(16).padStart(32,"0");
test("earned progression admits only forest initially, then unlocks next finite map and three-star endless",()=>{
 const p=freshChapterProgress();expect(["forest","cavern","garden","castle"].filter(x=>chapterAvailable(p,x,"standard"))).toEqual(["forest"]);
 expect(chapterAvailable(p,"forest","endless")).toBe(false);
 expect(()=>createChapterRun(p,"cavern","ranger","standard",1,id(1))).toThrow();
 const row={id:id(99),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:1,bosses:2,deaths:1,seconds:797};
 const one=readChapterProgress({version:1,results:[row]});
 expect(chapterAvailable(one,"cavern","standard")).toBe(true);expect(chapterAvailable(one,"garden","standard")).toBe(false);expect(chapterAvailable(one,"forest","endless")).toBe(false);
 const three=readChapterProgress({version:1,results:[{...row,stars:3,bosses:4,deaths:0}]});expect(chapterAvailable(three,"forest","endless")).toBe(true);
});
test("initial talent ranks are zero and require funds and prerequisite, earned dust unlocks only valid node",()=>{
 const zero=chapterTalentPath({},0);expect(zero.every(x=>x.rank===0)).toBe(true);expect(zero.some(x=>x.state==="locked")).toBe(true);
 expect(zero.some(x=>x.state==="ready")).toBe(false);
 const first=zero.find(x=>!x.previous)!;expect(()=>trainChapterTalent({},0,first.key)).toThrow();
 const earned=first.fee;expect(chapterTalentPath({},earned).find(x=>x.key===first.key)?.state).toBe("ready");
 const r=trainChapterTalent({},earned,first.key);expect(r[first.key]).toBe(1);expect(Object.keys(r).length).toBe(1);
 const blocked=zero.find(x=>x.state==="locked")!;expect(()=>trainChapterTalent({},100000,blocked.key)).toThrow();
});
test("formal local DB and cloud codecs, rank and discovery names cannot read preview data",async()=>{
 setToyOwner("a".repeat(64));expect(toyRelease()).toBe(true);const release=chapterDatabaseName("chapters-v2"),scope=toyScope("library-release");
 vi.resetModules();const rel=await import("../src/toy/codec");const body={format:1 as const,edition:rel.edition,records:{campaign:{}},discoveries:[]};
 const wireRelease=(await rel.encode(body)).wire;
 vi.stubEnv("VITE_ROGUELAB_TOY_RELEASE","0");vi.stubEnv("VITE_PROGRESS_MODE","preview");
 expect(chapterDatabaseName("chapters-v2")).not.toBe(release);expect(toyScope("library-release")).not.toBe(scope);
 expect(chapterAvailable(freshChapterProgress(),"castle","endless")).toBe(true);
 vi.resetModules();const preview=await import("../src/toy/codec");expect(preview.CLOUD_KEY).not.toBe(rel.CLOUD_KEY);expect(preview.RANK_BOARD).not.toBe(rel.RANK_BOARD);expect(preview.DISCOVERY_KEY).not.toBe(rel.DISCOVERY_KEY);
 await expect(preview.decode(wireRelease)).rejects.toThrow();
 const wirePreview=(await preview.encode({...body,edition:preview.edition})).wire;await expect(rel.decode(wirePreview)).rejects.toThrow();
 expect(Object.keys(fullChapterRanks()).length).toBeGreaterThan(5);
});
test("official score disregards cached off/custom mode, remains original, and cannot be disabled by legacy toggle",()=>{
 const p={getItem:()=>JSON.stringify({mode:"off",enabled:false,list:[101]}),setItem:()=>{}};
 const score=new ChapterScore14(.32,undefined,p);
 expect((score as unknown as {mode:string}).mode).toBe("original");
 expect((score as unknown as {enabled:boolean}).enabled).toBe(true);
 expect(score.setEnabled(false)).toBe(true);expect(score.playing).toBe(false);
 vi.stubEnv("VITE_ROGUELAB_TOY_RELEASE","0");
 const ordinary=new ChapterScore14(.32,undefined,p);expect((ordinary as unknown as {enabled:boolean}).enabled).toBe(false);
});
