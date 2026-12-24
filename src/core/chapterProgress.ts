import {chapterTerrain04Enabled,initializeTerrain04} from "./chapterTerrain04";
import {chapterPreview} from "./chapterEdition";
import {fullChapterRanks} from "./chapterForestTalents";
import {FRESH_ROLE_ENDLESS_UNIFIED, ROLE_ENDLESS_MAX_WAVE} from "./chapterRules";
import {COMPLETE_CHAPTER_EDITION,completeChapterEdition} from "./chapterEdition";
import { forestImpactTrialEnabled } from "./forestImpactCards";
import { CHAPTER_V2_CARD_POOL, type ChapterCardPool } from "./chapterCardEdition";
import { blank, rating } from "./campaign";
import { readChapterTalentRanks, type ChapterTalentRanks } from "./chapterForestTalents";
import { createRun } from "./create";
import { begin } from "./market";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import {
  recurringCapForStop, recurringModeFor, supportsChapterForestPool, matchesChapterCrossStop, type ChapterRoundMode, chapterCrossStop, chapterTerminal, type ChapterCrossStop, isChapterCrossStop, isChapterHero, isChapterId, isPrivateChapterRun, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_VERSION,
  type ChapterHero, type ChapterId,
} from "./chapterRules";
import type { Mode, Profile, Run } from "./types";

export interface ChapterResult {
  id: string; chapter: ChapterId; hero: ChapterHero; mode: Mode;
  victory: boolean; stars:number; bosses:number; deaths:number; seconds:number;
  supportedStop?: ChapterCrossStop;
}
export interface ChapterProgress {
  version: typeof PRIVATE_CHAPTER_VERSION;
  results: ChapterResult[];
}
export const freshChapterProgress = (): ChapterProgress => ({version:PRIVATE_CHAPTER_VERSION,results:[]});
export const chapterRecordId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
export const chapterBest = (p: ChapterProgress, chapter: ChapterId) =>
  p.results.reduce((best,record)=>record.chapter===chapter ? Math.max(best,record.stars) : best,0);
export function chapterAvailable(p:ChapterProgress,chapter:unknown,mode:unknown) {
  if (!isChapterId(chapter) || (mode!=="standard" && mode!=="endless")) return false;
  if(chapterPreview())return true;
  const prior = PRIVATE_CHAPTERS.indexOf(chapter)-1;
  if (mode==="endless") return chapterBest(p,chapter)===3;
  return prior < 0 || chapterBest(p,PRIVATE_CHAPTERS[prior])>=1;
}
const ordinaryBase = (progress:ChapterProgress):Profile => {
  const p = blank();
  for (const map of PRIVATE_CHAPTERS) {
    const stars = chapterPreview()?3:chapterBest(progress,map);
    if (stars) p.stars[map] = stars;
  }
  return {version:1,records:[],unlocks:[],best:0,progress:p};
};
export function createChapterRun(progress:ChapterProgress,chapter:unknown,hero:unknown,mode:Mode,seed:number,id:string,roundMode?:ChapterRoundMode,cardPool?:ChapterCardPool,talents?:ChapterTalentRanks,impactEdition=false) {
  if (!isChapterId(chapter) || !isChapterHero(hero) || !chapterAvailable(progress,chapter,mode) ||
      (roundMode!==undefined&&roundMode!==recurringModeFor(chapter,hero,mode)) ||
      (cardPool!==undefined&&(cardPool!==CHAPTER_V2_CARD_POOL||!supportsChapterForestPool(chapter,hero))) ||
      !chapterRecordId(id) || progress.results.some(record=>record.id===id) ||
      !Number.isSafeInteger(seed) || seed<0 || seed>0xffffffff)
    throw new Error("尚未解锁此远征，或新局参数无效。");
  const run = createRun(mode,hero,seed,undefined,"ward",chapter,FOREST_SAMPLE_RULESET,PRIVATE_CHAPTER_VERSION);
  run.recordId=id;
  if(impactEdition&&completeChapterEdition()){
    run.chapterEdition=COMPLETE_CHAPTER_EDITION;
    if(chapterTerrain04Enabled()){run.layout06=true;initializeTerrain04(run,chapter);}
    if(chapter!=="forest"&&mode==="endless")run.chapterRoleEndlessTrial=FRESH_ROLE_ENDLESS_UNIFIED;
  }
  if(impactEdition&&forestImpactTrialEnabled())run.chapterImpactTrial=1;
  if(roundMode!==undefined)run.chapterRoundMode=roundMode;
  if(cardPool!==undefined)run.chapterCardPool=cardPool;
  const profile=ordinaryBase(progress);
  if(chapterPreview())profile.progress!.ranks=fullChapterRanks();
  else if(talents)profile.progress!.ranks=readChapterTalentRanks(talents);
  begin(run,profile);
  return run;
}
export function chapterResult(s:Run):ChapterResult|undefined {
  if (!isPrivateChapterRun(s) || !isChapterId(s.environment?.mapId) || !isChapterHero(s.character) ||
      !chapterRecordId(s.recordId) || !s.journey || !chapterTerminal(s)) return;
  const crossStop=chapterCrossStop(s);
  const victory=s.phase==="victory";
  if (victory && (s.mode!=="standard" || s.wave?.number!==20 || !s.victoryClaimed ||
    s.time+1e-6 < s.wave.startedAt+s.wave.duration || s.time+1e-6 < 16*36+4*55)) return;
  return {id:s.recordId,chapter:s.environment!.mapId as ChapterId,hero:s.character,mode:s.mode,
    victory, stars:crossStop?0:rating(s),bosses:s.stats.bosses,deaths:s.revival?.deaths??0,seconds:s.time,
    ...(crossStop?{supportedStop:crossStop}:{})};
}
export function recordChapterTerminal(p:ChapterProgress,s:Run):ChapterProgress {
  const row=chapterResult(s);
  if (!row || !chapterAvailable(p,row.chapter,row.mode)) throw new Error("这不是可计入四关星级的正式终局。");
  if (p.results.some(entry=>entry.id===row.id)) return p;
  if (p.results.length>=1000) throw new Error("此私有测试档已达到记录上限。");
  return {version:PRIVATE_CHAPTER_VERSION,results:[...p.results,row]};
}
const recordFields=["id","chapter","hero","mode","victory","stars","bosses","deaths","seconds"];
export function readChapterProgress(value:unknown):ChapterProgress {
  if (!value || typeof value!=="object" || Array.isArray(value)) throw new Error("私有远征记录不合法。");
  const p=value as ChapterProgress;
  if (Object.keys(value).sort().join(",")!=="results,version" || p.version!==PRIVATE_CHAPTER_VERSION ||
      !Array.isArray(p.results) || p.results.length>1000) throw new Error("私有远征记录不合法。");
  const valid=freshChapterProgress(), seen=new Set<string>();
  for(const row of p.results) {
    const stop=row?.supportedStop;
    const crossStop=isChapterCrossStop(stop);
    const cap=recurringCapForStop(row?.chapter,stop);
    const unifiedCap=completeChapterEdition()&&cap===ROLE_ENDLESS_MAX_WAVE;
    if (!row || Object.keys(row).length!==recordFields.length+(crossStop?1:0) ||
      !Object.keys(row).every(key=>recordFields.includes(key)||(key==="supportedStop"&&crossStop)) ||
      (crossStop&&(!matchesChapterCrossStop(row.chapter,stop)||row.mode!=="endless"||!unifiedCap&&row.hero!=="ranger"||row.victory||
        row.stars!==0||(cap===undefined?row.bosses<1:row.bosses!==cap/5)||row.seconds+1e-6<90)) ||
      !chapterRecordId(row.id) || seen.has(row.id) || !isChapterHero(row.hero) ||
      !isChapterId(row.chapter) || !chapterAvailable(valid,row.chapter,row.mode) || typeof row.victory!=="boolean" ||
      !Number.isInteger(row.bosses) || row.bosses<0 || row.bosses>(completeChapterEdition()&&row.mode==="endless"?ROLE_ENDLESS_MAX_WAVE/5:100000) ||
      !Number.isInteger(row.deaths) || row.deaths<0 || row.deaths>100000 ||
      !Number.isFinite(row.seconds) || row.seconds<0 || row.seconds>1e12 ||
      (row.victory && (row.mode!=="standard" || row.seconds+1e-6<16*36+4*55)) ||
      row.stars!==(row.victory ? 1+Number(row.bosses>=4)+Number(row.deaths===0) : 0))
       throw new Error("私有远征记录不合法或顺序不可达。");
    valid.results.push({...row}); seen.add(row.id);
  }
  return valid;
}

