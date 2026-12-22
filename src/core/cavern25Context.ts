import type { Enemy, Run, Vec } from "./types";
import { supportsCastle25, supportsCavern25, supportsGarden25, isCavernRecurring, isGardenRecurring, isCastleRecurring, recurringChapter } from "./chapterRules";
import type { EncounterTerminal, EncounterWatermark } from "./encounterReceiptWindow";
import type { EncounterSchedule } from "./endlessEncounterSchedule";

export type Cavern25State = {
  schedule: EncounterSchedule;
  defeated: number[];
  cleared?: { receipt: NonNullable<EncounterSchedule["active"]>; bosses: number };
  waiting?: "placement" | "capacity";
};
export type HostedSweet = {id:number;p:Vec;sweet:"pink"|"green"|"gold"|"blue"};
export type Castle25State = Cavern25State&{sweets?:HostedSweet[]};
/** Separate wire variant: no old one-shot cleared state is interpreted as an ongoing series. */
export type CavernMultiState = Omit<Cavern25State,"cleared"> & {
  history:EncounterTerminal[];
  compacted?:EncounterWatermark;
  cleared?:never;
};
export function cavernMultiRoute(s:Run){
  const n=s.wave?.number??0, series=recurringChapter(s);
  return s.version===5&&series?.host==="cavern"&&n>=25&&n<=series.cap&&
    !!s.cavernMulti&&s.castleMulti===undefined&&s.gardenMulti===undefined&&s.cavern25===undefined&&s.garden25===undefined&&s.castle25===undefined;
}
export type GardenMultiState = CavernMultiState;
export function gardenMultiRoute(s:Run){
  const n=s.wave?.number??0, series=recurringChapter(s);
  return s.version===5&&series?.host==="garden"&&n>=25&&n<=series.cap&&
    !!s.gardenMulti&&s.castleMulti===undefined&&s.cavernMulti===undefined&&s.cavern25===undefined&&s.garden25===undefined&&s.castle25===undefined;
}

export type CastleMultiState=CavernMultiState&{sweets?:HostedSweet[]};
export function castleMultiRoute(s:Run){
  const n=s.wave?.number??0, series=recurringChapter(s);
  return s.version===5&&series?.host==="castle"&&n>=25&&n<=series.cap&&!!s.castleMulti&&
    s.cavernMulti===undefined&&s.gardenMulti===undefined&&s.cavern25===undefined&&s.garden25===undefined&&s.castle25===undefined;
}
export function cavern25Route(s:Run) {
  return s.version===5 && !isCavernRecurring(s) && s.cavernMulti===undefined && s.gardenMulti===undefined && s.castleMulti===undefined && supportsCavern25(s) && s.wave?.number===25 && !!s.cavern25 && s.garden25===undefined && s.castle25===undefined;
}
export function garden25Route(s:Run) {
  return s.version===5 && !isGardenRecurring(s) && s.cavernMulti===undefined && s.gardenMulti===undefined && s.castleMulti===undefined && supportsGarden25(s) && s.wave?.number===25 && !!s.garden25 && s.cavern25===undefined && s.castle25===undefined;
}
export function castle25Route(s:Run) {
  return s.version===5 && s.cavernMulti===undefined && s.gardenMulti===undefined && s.castleMulti===undefined && !isCastleRecurring(s) && supportsCastle25(s) && s.wave?.number===25 && !!s.castle25 &&
    s.cavern25===undefined && s.garden25===undefined;
}
export function cross25Binding(s:Run) {
  return cavernMultiRoute(s)?{host:"cavern" as const,state:s.cavernMulti!}:
    gardenMultiRoute(s)?{host:"garden" as const,state:s.gardenMulti!}:
    castleMultiRoute(s)?{host:"castle" as const,state:s.castleMulti!}:
    cavern25Route(s)?{host:"cavern" as const,state:s.cavern25!}:
    garden25Route(s)?{host:"garden" as const,state:s.garden25!}:
    castle25Route(s)?{host:"castle" as const,state:s.castle25!}:undefined;
}
export function cavern25OwnsActiveActor(s:Run,id:number) {
  const state=cross25Binding(s)?.state;
  return !!state?.schedule?.active?.actors?.some(a=>a.id===id)&&!state.defeated?.includes(id);
}
export function gardenBorrowedCavern(s:Run,owner?:number) {
  const state=gardenMultiRoute(s)?s.gardenMulti:garden25Route(s)?s.garden25:castleSeriesState(s);
  if(!state)return false;
  return !!state.schedule?.active?.actors?.some(a=>
    (owner===undefined||owner===a.id)&&!state.defeated?.includes(a.id)&&
    ["titan","alice","narlie","noya","crystalQueen"].includes(a.kind));
}
export const castleSeriesState=(s:Run)=>castleMultiRoute(s)?s.castleMulti:castle25Route(s)?s.castle25:undefined;
export function castleBorrowedGarden(s:Run,owner?:number) {
  const state=castleSeriesState(s);
  return !!state?.schedule?.active?.actors?.some(a=>
    (owner===undefined||owner===a.id)&&!state.defeated?.includes(a.id)&&
    ["mimi","pudding","nicole","aili"].includes(a.kind));
}
export function cavern25ForestOwner(s:Run) {
  const e=cross25Binding(s)?.state?.schedule?.active?.actors?.[0];
  if(e&&(e.kind==="warden"||e.kind==="wolfKing"||e.kind==="witch"||e.kind==="flora"))return e.id;
}
export function hasForestBossContext(s:Run,id?:number) {
  if(s.ruleset==="forest-sample-v1"&&s.environment?.mapId==="forest")return true;
  const owner=cavern25ForestOwner(s);
  return owner!==undefined&&(id===undefined||owner===id);
}
export function cavern25OwnForestActor(s:Run,e:Enemy) {
  const owner=cavern25ForestOwner(s);
  return owner!==undefined&&(e.id===owner||e.forestTarget?.owner===owner);
}
