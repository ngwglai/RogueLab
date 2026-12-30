import {describe,expect,it} from "vitest";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {createRun} from "../src/core/create";
import {GARDEN_MULTI_MODE} from "../src/core/chapterRules";
import {readChapterProgress,type ChapterResult} from "../src/core/chapterProgress";
import {chapterEncounterArtKeys,cross25ArtKeys,cross25BodyArt,recurringArtOrdinal} from "../src/render/cross25Art";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";

describe("isolated Garden recurring art receipt",()=>{
 it("previews only the selected boss pack, then binds only the real live owner",()=>{
  const old=createRun("endless","ranger",476,undefined,"ward","garden");
  expect(cross25ArtKeys(old)).toEqual([]);expect(chapterEncounterArtKeys(old)).toEqual([]);
  const ranks:ChapterResult[]=(["forest","cavern","garden"] as const).map((chapter,i)=>({
   id:String(i+1).repeat(32),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797,
  }));
  const slot={...emptyChapterSlot(),progress:readChapterProgress({version:1,results:ranks})};
  const fresh=nextChapterSlot(slot,0,{kind:"start",chapter:"garden",hero:"ranger",mode:"endless",
   seed:476,id:"4".repeat(32),roundMode:GARDEN_MULTI_MODE}).current!;
  const immutable=JSON.stringify(fresh);
  expect(recurringArtOrdinal(fresh)).toBe(5);
  expect(cross25ArtKeys(fresh)).toEqual(["garden.enemy.nicole"]);
  expect(JSON.stringify(fresh)).toBe(immutable);
  // Controlled setup only: real normal World step admits the live boss.
  const w=new World(fresh), s=w.s;
  s.wave=newWave(24,0);s.wave.status="active";s.wave.announced=true;
  s.wave.processed=s.wave.spawned=s.wave.budget;s.time=s.wave.duration-.05;
  s.bossIndex=s.stats.bosses=4;
  for(let i=0;i<1100&&!s.gardenMulti?.schedule.active;i++)w.step(1/60,{x:0,y:0});
  const clean=decodeChapterRun(JSON.parse(JSON.stringify(s)));
  const claim=clean.gardenMulti?.schedule.active;
  expect(claim?.encounter).toBe("nicole");
  const actual=clean.enemies.find(e=>e.id===claim!.actors[0].id)!;
  expect(chapterEncounterArtKeys(clean)).toEqual(["garden.enemy.nicole"]);
  expect(cross25BodyArt(clean,actual,()=>true)).toBe("garden.enemy.nicole");
  expect(cross25BodyArt(clean,{...actual,id:actual.id+999},()=>true)).toBeUndefined();
  expect(cross25BodyArt(clean,{...actual,bossOrdinal:6},()=>true)).toBeUndefined();
  expect(cross25BodyArt(clean,{...actual,kind:"pudding"},()=>true)).toBeUndefined();
  expect(cross25BodyArt(clean,actual,()=>false)).toBeUndefined();
 });
});
