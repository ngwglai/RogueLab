import { FOREST_FEIYE_ID, FOREST_LUNA_ID, FOREST_MEILU_ID } from "../data/characters";
import type { EnemyId, Mode, Run } from "./types";
import { CHAPTER_V2_CARD_POOL } from "./chapterCardEdition";

export const PRIVATE_CHAPTER_VERSION = 1 as const;
export const PRIVATE_CHAPTERS = ["forest", "cavern", "garden", "castle"] as const;
export type ChapterId = typeof PRIVATE_CHAPTERS[number];
export const PRIVATE_CHAPTER_HEROES = ["ranger", "warrior", FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID] as const;
export type ChapterHero = typeof PRIVATE_CHAPTER_HEROES[number];
export const CROSS_CHAPTER_FENCE = "cross-context-unverified" as const;
export const CAVERN_25_FENCE = "cavern-cross-encounter-complete" as const;
export const GARDEN_25_FENCE = "garden-cross-encounter-complete" as const;
export const CASTLE_25_FENCE = "castle-cross-encounter-complete" as const;
export const CROSS_25_FENCES = {cavern:CAVERN_25_FENCE,garden:GARDEN_25_FENCE,castle:CASTLE_25_FENCE} as const;
export type ChapterCrossHost = keyof typeof CROSS_25_FENCES;
export const CAVERN_MULTI_MODE = "cavern-recurring-v1" as const;
export const CAVERN_MULTI_MAX_WAVE = 70;
export const CAVERN_MULTI_STOP = "cavern-recurring-70-complete" as const;
export const GARDEN_MULTI_MODE = "garden-recurring-v1" as const;
export const GARDEN_MULTI_MAX_WAVE = 70;
export const GARDEN_MULTI_STOP = "garden-recurring-70-complete" as const;
export const CASTLE_MULTI_MODE = "castle-recurring-v1" as const;
export const CASTLE_MULTI_MAX_WAVE = 35;
export const CASTLE_MULTI_STOP = "castle-recurring-35-complete" as const;
const SERIES = {
  cavern:{host:"cavern",mode:CAVERN_MULTI_MODE,cap:CAVERN_MULTI_MAX_WAVE,stop:CAVERN_MULTI_STOP},
  castle:{host:"castle",mode:CASTLE_MULTI_MODE,cap:CASTLE_MULTI_MAX_WAVE,stop:CASTLE_MULTI_STOP},
  garden:{host:"garden",mode:GARDEN_MULTI_MODE,cap:GARDEN_MULTI_MAX_WAVE,stop:GARDEN_MULTI_STOP},
} as const;
type RecurringChapter = keyof typeof SERIES;
export type ChapterRoundMode = typeof SERIES[RecurringChapter]["mode"];
type RecurringChapterStop = typeof SERIES[RecurringChapter]["stop"];
export type ChapterCrossStop = typeof CROSS_25_FENCES[ChapterCrossHost] | RecurringChapterStop;
export type ChapterFence = typeof CROSS_CHAPTER_FENCE | ChapterCrossStop;
export const isRecurringChapterStop = (value:unknown):value is RecurringChapterStop =>
  value===CAVERN_MULTI_STOP||value===GARDEN_MULTI_STOP||value===CASTLE_MULTI_STOP;
export const isChapterCrossStop = (value:unknown):value is ChapterCrossStop =>
  value===CAVERN_25_FENCE||value===GARDEN_25_FENCE||value===CASTLE_25_FENCE||isRecurringChapterStop(value);
export const chapterRecurringState = (s:Run) => s.cavernMulti??s.gardenMulti??s.castleMulti;
export const chapterCrossState = (s:Run) => s.cavern25??s.garden25??s.castle25??chapterRecurringState(s);
export function recurringCapForStop(map:unknown,stop:unknown) {
  return (map==="cavern"||map==="garden"||map==="castle")&&SERIES[map].stop===stop?SERIES[map].cap:undefined;
}
export function matchesChapterCrossStop(map:unknown,stop:ChapterCrossStop){
  if(isRecurringChapterStop(stop))return recurringCapForStop(map,stop)!==undefined;
  return (map==="cavern"||map==="garden"||map==="castle")&&CROSS_25_FENCES[map]===stop;
}
export function chapterCrossStop(s:Run|undefined){
  return isChapterCrossStop(s?.chapterFence)?s.chapterFence:undefined;
}
export const PRIVATE_CHAPTER_FENCE_AFTER = 24;

const contains = (items: readonly string[], value: unknown): boolean =>
  typeof value === "string" && items.includes(value);
export const isChapterId = (value: unknown): value is ChapterId => contains(PRIVATE_CHAPTERS,value);
export const isChapterHero = (value: unknown): value is ChapterHero => contains(PRIVATE_CHAPTER_HEROES,value);
export const supportsChapterCombat = (rule: unknown, map: unknown, role: unknown) =>
  rule === "forest-sample-v1" && isChapterId(map) && isChapterHero(role);
export function isPrivateChapterRun(s: Run) {
  return s.chapterQa === PRIVATE_CHAPTER_VERSION && supportsChapterCombat(s.ruleset,s.environment?.mapId,s.character) &&
    (s.mode==="standard" || s.mode==="endless") &&
    s.cavernQa === undefined && s.gardenQa === undefined && s.castleBossQa === undefined;
}
export const inPrivateChapter = (s: Run, chapter: ChapterId) =>
  s.chapterQa === PRIVATE_CHAPTER_VERSION && s.environment?.mapId === chapter && isPrivateChapterRun(s);
export const supportsChapterForestPool = (map:unknown,role:unknown) =>
  map==="forest" && (role==="ranger" || role==="warrior");
export const ownsChapterForestPool = (s:Run) =>
  s.chapterCardPool===CHAPTER_V2_CARD_POOL && inPrivateChapter(s,"forest") &&
  supportsChapterForestPool(s.environment?.mapId,s.character);

export type ChapterEncounter = Readonly<{ map: ChapterId; leader: EnemyId; partner?: EnemyId }>;
export const CHAPTER_ENCOUNTERS: Readonly<Record<ChapterId,readonly ChapterEncounter[]>> = {
  forest:[{map:"forest",leader:"warden"},{map:"forest",leader:"wolfKing"},{map:"forest",leader:"witch"},{map:"forest",leader:"flora"}],
  cavern:[{map:"cavern",leader:"titan"},{map:"cavern",leader:"alice"},{map:"cavern",leader:"narlie",partner:"noya"},{map:"cavern",leader:"crystalQueen"}],
  garden:[{map:"garden",leader:"mimi"},{map:"garden",leader:"pudding"},{map:"garden",leader:"nicole"},{map:"garden",leader:"aili"}],
  castle:[{map:"castle",leader:"eina"},{map:"castle",leader:"shion"},{map:"castle",leader:"mia"},{map:"castle",leader:"selena"}],
};
export function desiredEndlessPool(map: ChapterId) {
  return PRIVATE_CHAPTERS.slice(0,PRIVATE_CHAPTERS.indexOf(map)+1).flatMap(chapter=>CHAPTER_ENCOUNTERS[chapter]);
}
export function localChapterEncounter(map: ChapterId, ordinal: number, mode: Mode, seed: number) {
  if (!Number.isSafeInteger(ordinal) || ordinal<1) return;
  if (ordinal<=4) return CHAPTER_ENCOUNTERS[map][ordinal-1];
  // Only forest has proven post-20 ownership across the complete allowed pool.
  if (mode!=="endless" || map!=="forest") return;
  let hash = (seed ^ Math.imul(ordinal, 0x9e3779b9)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return CHAPTER_ENCOUNTERS.forest[((hash ^ (hash >>> 16)) >>> 0) % 4];
}
export const chapterEndlessRestricted = (s: Run) =>
  isPrivateChapterRun(s) && s.mode === "endless" && s.environment?.mapId !== "forest";

/** Shared between runtime eligibility and menu wording; a 3-star slot is a separate gate. */
export const chapterCrossEligible=(chapter:ChapterId,hero:unknown) =>
   chapter!=="forest"&&hero==="ranger";
export const cavernRecurringEligible=(chapter:unknown,hero:unknown,mode:unknown) =>
  chapter==="cavern"&&hero==="ranger"&&mode==="endless";
export const gardenRecurringEligible=(chapter:unknown,hero:unknown,mode:unknown) =>
  chapter==="garden"&&hero==="ranger"&&mode==="endless";
export const castleRecurringEligible=(chapter:unknown,hero:unknown,mode:unknown) =>
  chapter==="castle"&&hero==="ranger"&&mode==="endless";
export function recurringModeFor(chapter:unknown,hero:unknown,mode:unknown):ChapterRoundMode|undefined {
  return cavernRecurringEligible(chapter,hero,mode)?CAVERN_MULTI_MODE:
    gardenRecurringEligible(chapter,hero,mode)?GARDEN_MULTI_MODE:castleRecurringEligible(chapter,hero,mode)?CASTLE_MULTI_MODE:undefined;
}
export function recurringChapter(s:Run) {
  if(s.chapterRoundMode===undefined)return;
  const host=s.environment?.mapId;
  if((host!=="cavern"&&host!=="garden"&&host!=="castle")||!inPrivateChapter(s,host)||
    s.chapterRoundMode!==SERIES[host].mode||recurringModeFor(host,s.character,s.mode)!==s.chapterRoundMode)return;
  return SERIES[host];
}
export const isCavernRecurring=(s:Run) => recurringChapter(s)?.host==="cavern";
export const isGardenRecurring=(s:Run) => recurringChapter(s)?.host==="garden";
export const isCastleRecurring=(s:Run)=>recurringChapter(s)?.host==="castle";
export function chapterModeScope(chapter:ChapterId,hero:ChapterHero,mode:Mode,available:boolean,roundMode?:ChapterRoundMode) {
  if((chapter==="cavern"||chapter==="garden"||chapter==="castle")&&roundMode!==undefined&&roundMode===recurringModeFor(chapter,hero,mode))
    return (available?"多轮无尽：":"本关有限尚未取得3星。解锁后：")+"从第1波新开；第25波起每5波一场，当前候选第"+SERIES[chapter].cap+"波封顶。原第25波结算档不变。";
  if(mode==="standard")return available?"有限模式：第20波结算，至少1星解锁下一关。":"有限模式：先在上一关获得至少1星。";
  const scope=chapter==="forest"?"森林无尽可进入第25波。":
    chapterCrossEligible(chapter,hero)?"此角色可打一次第25波跨图首领；结束后不计星，第26波未开放。":
    "此角色的无尽在第24波末暂停，第25波尚未验收。";
  return (available?"无尽模式：":"本关有限尚未取得3星。解锁后：")+scope;
}
export const supportsCavern25 = (s:Run) =>
  s.mode==="endless" && inPrivateChapter(s,"cavern") && chapterCrossEligible("cavern",s.character);
export const supportsGarden25 = (s:Run) =>
  s.mode==="endless" && inPrivateChapter(s,"garden") && chapterCrossEligible("garden",s.character);
export const supportsCastle25 = (s:Run) =>
  s.mode==="endless" && inPrivateChapter(s,"castle") && chapterCrossEligible("castle",s.character);
export const chapterCrossHost = (s:Run):ChapterCrossHost|undefined =>
  supportsCavern25(s)?"cavern":supportsGarden25(s)?"garden":supportsCastle25(s)?"castle":undefined;
export const canResumeCross24 = (s:Run) =>
  s.chapterFence===CROSS_CHAPTER_FENCE && s.chapterRoundMode===undefined &&
  chapterCrossHost(s)!==undefined && s.wave?.number===24;
export const chapterTerminal = (s:Run|undefined) => !!s &&
  (s.phase==="victory" || s.phase==="dead" || isChapterCrossStop(s.chapterFence));

export function chapterFightFlagsValid(s:Run) {
  if (s.chapterQa===undefined) return s.chapterFence===undefined && s.chapterRoundMode===undefined && s.chapterCardPool===undefined && chapterCrossState(s)===undefined;
  if (s.chapterCardPool!==undefined && !ownsChapterForestPool(s)) return false;
  if (!isPrivateChapterRun(s) || !s.journey || !s.wave || !/^[0-9a-f]{32}$/.test(s.recordId??"")) return false;
  const map=s.environment?.mapId;
  if (!isChapterId(map)) return false;
  const host=chapterCrossHost(s), wave=s.wave, recurring=recurringChapter(s);
  if((s.chapterRoundMode!==undefined&&!recurring)||
    (s.cavernMulti!==undefined)!==(recurring?.host==="cavern"&&wave.number>=25)||
    (s.gardenMulti!==undefined)!==(recurring?.host==="garden"&&wave.number>=25)||
    (s.castleMulti!==undefined)!==(recurring?.host==="castle"&&wave.number>=25))return false;
  if(chapterEndlessRestricted(s) && wave.number>(recurring?.cap??(PRIVATE_CHAPTER_FENCE_AFTER+(host?1:0))))return false;
  if ((s.cavern25!==undefined)!==(host==="cavern"&&!recurring&&wave.number===25) ||
      (s.garden25!==undefined)!==(host==="garden"&&!recurring&&wave.number===25) ||
      (s.castle25!==undefined)!==(host==="castle"&&!recurring&&wave.number===25)) return false;
  const state=chapterCrossState(s);
  const incoming=state?.schedule?.active?.actors??[];
  const forestOwner=incoming.find(a=>a.kind==="warden"||a.kind==="wolfKing"||a.kind==="witch"||a.kind==="flora")?.id;
  if (map!=="forest" && (s.enemies.some(e=>
    ((e.forestBoss||e.kind==="wolfKing"||e.kind==="flora")&&e.id!==forestOwner) ||
    (e.forestTarget&&e.forestTarget.owner!==forestOwner)) ||
    s.bullets.some(b=>b.forestFlight&&(forestOwner===undefined||b.motion?.owner!==forestOwner)) ||
    s.zones.some(z=>z.forestOwner!==undefined&&z.forestOwner!==forestOwner))) return false;
  if (!s.enemies.every(e=>{
    if (e.bossOrdinal===undefined) return true;
    if ((recurring && e.bossOrdinal>=5)||(e.bossOrdinal===5&&host))
      return e.bossOrdinal===state?.schedule.active?.ordinal && incoming.some(a=>a.id===e.id&&a.kind===e.kind);
    const boss=localChapterEncounter(map,e.bossOrdinal,s.mode,s.seed);
    return !!boss && (e.kind===boss.leader || e.kind===boss.partner);
  })) return false;
  if(recurring){
    if(s.chapterFence===undefined)return true;
    const series=chapterRecurringState(s),q=series?.schedule, final=recurring.cap/5;
    return s.chapterFence===recurring.stop&&wave.number===recurring.cap&&
      s.phase==="playing"&&s.bossIndex===final&&q?.admitted===final&&q.active===undefined&&
      series?.history.at(-1)?.receipt.ordinal===final&&s.time+1e-6>=wave.startedAt+wave.duration;
  }
  if (isChapterCrossStop(s.chapterFence))
    return !!host && s.chapterFence===CROSS_25_FENCES[host] &&
      wave.number===25 && !!state?.cleared && s.phase==="playing" && s.bossIndex===5 &&
      s.time+1e-6>=wave.startedAt+wave.duration;
  return s.chapterFence===undefined || (s.chapterFence===CROSS_CHAPTER_FENCE && chapterEndlessRestricted(s) &&
    s.phase==="playing" && s.wave.number===PRIVATE_CHAPTER_FENCE_AFTER &&
    s.bossIndex <= 4 && s.time+1e-6 >= (s.wave.status==="resting" ? s.wave.restUntil : s.wave.startedAt+s.wave.duration));
}
