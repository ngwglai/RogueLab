import type { ChapterProgress } from "../src/core/chapterProgress";
import type { ChapterHero } from "../src/core/chapterRules";
import { emptyChapterSlot, nextChapterSlot } from "../src/services/expeditionStorage";

/** Synthetic profile only for narrow rejection/collision tests, not for the continuous proof. */
export function EmptyChapterChecks(cavernStars=3) {
  const progress:ChapterProgress={version:1,results:[
    {id:"a".repeat(32),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:1,bosses:0,deaths:1,seconds:797},
    {id:"b".repeat(32),chapter:"cavern",hero:"ranger",mode:"standard",victory:true,stars:cavernStars,bosses:4,deaths:cavernStars===3?0:1,seconds:797},
  ]};
  return {...emptyChapterSlot(),progress};
}
export function openReadyCavern(seed:number,hero:ChapterHero="ranger"){
  return nextChapterSlot(EmptyChapterChecks(),0,{kind:"start",chapter:"cavern",hero,seed,id:"1".repeat(32),mode:"endless"});
}
