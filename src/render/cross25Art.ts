import { cross25Binding } from "../core/cavern25Context";
import { chapterCrossHost, chapterCrossState, chapterRecurringState, recurringChapter, isPrivateChapterRun } from "../core/chapterRules";
import { selectEncounter } from "../core/endlessEncounterSchedule";
import type { Enemy, EnemyId, Run } from "../core/types";
import { ENDLESS_ROSTER, type EndlessChapter } from "../data/endlessEncounterRoster";
import { CASTLE_QA_VISUALS, CAVERN_QA_VISUALS, GARDEN_QA_VISUALS } from "../data/visuals";

const groupOf=new Map<EnemyId,EndlessChapter>();
for(const chapter of Object.keys(ENDLESS_ROSTER) as EndlessChapter[])
 for(const row of ENDLESS_ROSTER[chapter])for(const member of row.members)groupOf.set(member,chapter);
const variants:Partial<Record<EnemyId,readonly string[]>>={
 alice:["broken"],crystalQueen:["kaleidoscope"],selena:["pursuit","finale"],
};
const body=(kind:EnemyId)=>groupOf.has(kind)?groupOf.get(kind)+".enemy."+kind:undefined;
const homeArt={forest:{},cavern:CAVERN_QA_VISUALS,garden:GARDEN_QA_VISUALS,castle:CASTLE_QA_VISUALS};

/** Current or next chosen ordinal only; this never admits an owner or consumes RNG. */
export function recurringArtOrdinal(s:Run){
 const series=recurringChapter(s);
 if(!series||!s.wave||s.wave.number>series.cap||s.chapterFence)return;
 const q=chapterRecurringState(s)?.schedule;
 if(s.wave.number>=25&&!cross25Binding(s))return;
 const n=q?.active?.ordinal??Math.max(5,(q?.admitted??4)+1);
 return n<=series.cap/5?n:undefined;
}
/** Same fixed draw as the World; a read-only prospective key set is not an admission. */
export function cross25ArtKeys(s:Run):string[]{
 const host=chapterCrossHost(s);
 if(!host||!s.wave)return [];
 const recurring=recurringChapter(s);
 if(!recurring&&(s.wave.number>25||chapterCrossState(s)?.cleared||(s.wave.number===25&&!cross25Binding(s))))return [];
 const ordinal=recurring?recurringArtOrdinal(s):5;
 const selected=ordinal===undefined?undefined:selectEncounter(host,"endless",s.seed,ordinal)?.encounter;
 if(!selected)return [];
 return selected.members.flatMap(k=>{
  const base=body(k);
  return base?[base,...(variants[k]??[]).map(v=>base+"."+v)]:[];
 });
}

/** No private boss pack enters ordinary camp preparation. Load only home needs and the fixed cross choice. */
export function chapterEncounterArtKeys(s:Run):string[]{
 if(!isPrivateChapterRun(s))return [];
 const map=s.environment!.mapId as EndlessChapter;
 const home=(s.wave?.number??1)<25?Object.keys(homeArt[map]):[];
 return [...new Set([...home,...cross25ArtKeys(s)])];
}

/** Actual receipt id/kind and live ordinal, never a preview, decides which body may use this art. */
export function cross25BodyArt(s:Run,e:Enemy,available:(key:string)=>boolean){
 const receipt=cross25Binding(s)?.state.schedule.active;
 if(e.hp<=0||!receipt||receipt.ordinal<5||e.bossOrdinal!==receipt.ordinal||
    !receipt.actors.some(a=>a.id===e.id&&a.kind===e.kind))return;
 const base=body(e.kind);
 if(!base)return;
 const variant=e.kind==="alice"&&e.cavernBoss?.shield?.broken?"broken":
  e.kind==="crystalQueen"&&e.cavernQueen?.phase===1?"kaleidoscope":
  e.kind==="selena"&&e.castleLate?.kind==="selena"?
   (e.castleLate.finale==="chant"?"finale":e.castleLate.phase===2?"pursuit":undefined):undefined;
 return variant&&available(base+"."+variant)?base+"."+variant:available(base)?base:undefined;
}
