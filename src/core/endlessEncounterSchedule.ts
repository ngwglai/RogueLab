import type {EnemyId,Mode} from "./types";
import {ENDLESS_CHAPTERS, ENDLESS_ROSTER, encounterPool, type Encounter, type EncounterId, type EndlessChapter} from "../data/endlessEncounterRoster";

export const MAX_ENCOUNTER_ORDINAL = 1_000_000;
const VERSION = "chapter-encounters-v1" as const, MAX_ORDINAL = MAX_ENCOUNTER_ORDINAL, U32 = 0x100000000;
type Selection = {chapter:EndlessChapter; ordinal:number; wave:number; encounter:Encounter};
type Actor = {id:number; kind:EnemyId};
type Receipt = {ordinal:number; encounter:EncounterId; actors:Actor[]};
export type EncounterSchedule = {version:typeof VERSION; seed:number; chapter:EndlessChapter; mode:Mode; admitted:number; active?:Receipt};
const int = (x:unknown, a:number, b:number):x is number => typeof x==="number" && Number.isSafeInteger(x) && x>=a && x<=b;
const plain = (x:unknown):x is Record<string,unknown> => !!x && typeof x==="object" && (Object.getPrototypeOf(x)===Object.prototype || Object.getPrototypeOf(x)===null);
const only = (x:Record<string,unknown>, names:readonly string[]) => Object.keys(x).every(k=>names.includes(k));
function mix32(x:number){
  x=Math.imul(x^(x>>>16),0x21f0aaad); x=Math.imul(x^(x>>>15),0x735a2d97);
  return (x^(x>>>15))>>>0;
}
/** No mutable RNG. Bounded rejection also avoids modulo bias for the 12-encounter prefix. */
function select(seed:number, ordinal:number, chapter:EndlessChapter, n:number){
  const base=mix32(seed)^mix32(ordinal)^mix32(0x4edb47b8+ENDLESS_CHAPTERS.indexOf(chapter));
  const limit=U32-U32%n;
  for(let i=0;i<U32;i++){
    const v=mix32(base+Math.imul(i,0x9e3779b9));
    if(v<limit)return v%n;
  }
  throw new Error("Encounter projection invariant failed");
}
export function selectEncounter(chapter:EndlessChapter, mode:Mode, seed:number, ordinal:number):Selection|undefined{
  if(!ENDLESS_CHAPTERS.includes(chapter)||!int(seed,0,U32-1)||!int(ordinal,1,MAX_ORDINAL)||
    (mode!=="standard"&&mode!=="endless")||(mode==="standard"&&ordinal>4))return;
  let encounter:Encounter;
  if(ordinal<=4){
    const x=ENDLESS_ROSTER[chapter][ordinal-1];
    encounter={id:x.id,home:chapter,members:[...x.members]};
  }else{
    const pool=encounterPool(chapter);
    encounter=pool[select(seed,ordinal,chapter,pool.length)];
  }
  return {chapter,ordinal,wave:ordinal*5,encounter};
}
export function decodeEncounterSchedule(value:unknown,atWave?:number):EncounterSchedule|undefined{
  if(!plain(value)||!only(value,["version","seed","chapter","mode","admitted","active"])||value.version!==VERSION||
    !int(value.seed,0,U32-1)||!ENDLESS_CHAPTERS.some(x=>x===value.chapter)||(value.mode!=="endless"&&value.mode!=="standard")||
    !int(value.admitted,0,value.mode==="standard"?4:MAX_ORDINAL))return;
  if(atWave!==undefined&&(!int(atWave,1,MAX_ORDINAL*5+4)||value.admitted>Math.floor(atWave/5)))return;
  const out:EncounterSchedule={version:VERSION,seed:value.seed,chapter:value.chapter as EndlessChapter,mode:value.mode,admitted:value.admitted};
  if(Object.hasOwn(value,"active")){
    const active=value.active, expected=selectEncounter(out.chapter,out.mode,out.seed,out.admitted);
    if(!plain(active)||!only(active,["ordinal","encounter","actors"])||!expected||active.ordinal!==out.admitted||
      active.encounter!==expected.encounter.id||!Array.isArray(active.actors)||active.actors.length!==expected.encounter.members.length)return;
    const actors:Actor[]=[];
    for(const [i,kind] of expected.encounter.members.entries()){
      const m:unknown=active.actors[i];
      if(!plain(m)||!only(m,["id","kind"])||!int(m.id,1,Number.MAX_SAFE_INTEGER)||m.kind!==kind||actors.some(a=>a.id===m.id))return;
      actors.push({id:m.id,kind});
    }
    out.active={ordinal:out.admitted,encounter:expected.encounter.id,actors};
  }
  return out;
}
export function newEncounterSchedule(seed:number,chapter:EndlessChapter,mode:Mode){
  const result=decodeEncounterSchedule({version:VERSION,seed,chapter,mode,admitted:0});
  if(!result)throw new Error("Invalid encounter schedule identity");
  return result;
}
export function pendingEncounter(s:EncounterSchedule,atWave:number){
  if(!decodeEncounterSchedule(s,atWave)||s.active)return;
  const selection=selectEncounter(s.chapter,s.mode,s.seed,s.admitted+1);
  return selection&&selection.wave<=atWave?selection:undefined;
}
/** Atomic actor admission is the caller's responsibility; publish only with its full matching receipt. */
export function recordEncounter(s:EncounterSchedule, atWave:number, receipt:Receipt){
  const next=pendingEncounter(s,atWave);
  if(!next||!receipt||receipt.ordinal!==next.ordinal||receipt.encounter!==next.encounter.id)return;
  return decodeEncounterSchedule({...s,admitted:next.ordinal,active:receipt},atWave);
}
/** IDs must come from the owning World's defeat ledger, never disappearance/render culling. */
export function closeEncounter(s:EncounterSchedule,ordinal:number,defeated:readonly number[]){
  const v=decodeEncounterSchedule(s), active=v?.active;
  if(!v||!active||active.ordinal!==ordinal||defeated.length!==active.actors.length||
    new Set(defeated).size!==defeated.length||!active.actors.every(a=>defeated.includes(a.id)))return;
  delete v.active;
  return v;
}
export function offerEncounter(s:EncounterSchedule,wave:number,adapter:(e:Encounter,arena:EndlessChapter)=>boolean){
  const selection=pendingEncounter(s,wave);
  if(!selection)return {kind:"idle"} as const;
  return {kind:adapter(selection.encounter,s.chapter)?"ready":"unsupported",selection} as const;
}
