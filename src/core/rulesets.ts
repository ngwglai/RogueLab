import {completeChapterEdition} from "./chapterEdition";
import { PRIVATE_CHAPTER_VERSION, ownsChapterForestPool, supportsChapterCombat } from "./chapterRules";
import { forestImpactAllowed, isForestImpactCard } from "./forestImpactCards";
import { isChapterLifeCard } from "./chapterCardEdition";
import type { Run } from "./types";
import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID } from "../data/characters";

import { CASTLE_MAP_ID, CASTLE_RULESET } from "../data/castleMap";
// The ordinary release and the forest sample never share a current slot or its backup.
export const FOREST_SAMPLE_RULESET = "forest-sample-v1" as const;
export type RunRuleset = typeof FOREST_SAMPLE_RULESET | typeof CASTLE_RULESET;
// Enabled only on this isolated, non-deployed development branch.
export const FOREST_SAMPLE_READY: boolean = true;
export const FOREST_SAMPLE_CHARACTERS = ["ranger", "warrior"] as const;
export type ForestSampleCharacter = (typeof FOREST_SAMPLE_CHARACTERS)[number];

export function isForestSampleCharacter(value: unknown): value is ForestSampleCharacter {
  return FOREST_SAMPLE_CHARACTERS.some((character) => character === value);
}

/** Cancellation for the other roles' R/charge needs its own confirmed adapter. */
export const supportsForestCardTimeline = (s: Run,id:string) =>
  (id !== "soul_return" && id !== "taboo_chant") || isForestSampleCharacter(s.character) ||
  ((completeChapterEdition()||import.meta.env?.VITE_CHAPTER_TIMELINE_TRIAL==="private-timeline-v1") &&
    forestImpactAllowed(s));
/** Authorize both the card draw and every persisted/active effect against its admitted run. */
export const supportsChapterLifeCard = (s:Run) => ownsChapterForestPool(s) ||
  ((completeChapterEdition()||import.meta.env?.VITE_CHAPTER_LIFE_TRIAL==="private-life-v1")&&forestImpactAllowed(s));
export const supportsForestDuet = (s:Run) => ownsChapterForestPool(s) ||
  ((completeChapterEdition()||import.meta.env?.VITE_CHAPTER_DUET_TRIAL==="private-duet-v1")&&forestImpactAllowed(s));
export const supportsForestAnnihilation = (s:Run) => ownsChapterForestPool(s) ||
  ((completeChapterEdition()||import.meta.env?.VITE_CHAPTER_ANNIHILATION_TRIAL==="private-annihilation-v1")&&forestImpactAllowed(s));
export const supportsForestCardInRun = (s:Run,id:string) =>
  isForestImpactCard(id) ? forestImpactAllowed(s) :
  isChapterLifeCard(id) ? supportsChapterLifeCard(s) :
  id==="duet" ? supportsForestDuet(s) : id==="annihilation" ? supportsForestAnnihilation(s) : supportsForestCardTimeline(s,id);

// Valid for code-driven previews/stored fixtures only. The two published sample options stay exact.
export const FOREST_PRIVATE_ROLE = Object.freeze({
  luna: FOREST_LUNA_ID, meilu: FOREST_MEILU_ID, feiye: FOREST_FEIYE_ID,
});
export type QaRoleLane = keyof typeof FOREST_PRIVATE_ROLE;
const FOREST_EXPERIMENTAL_CHARACTERS = Object.values(FOREST_PRIVATE_ROLE);
export const isExperimentalForestCharacter = (value: unknown) => FOREST_EXPERIMENTAL_CHARACTERS.some((id) => value === id);
export const legacySelectableCharacter = (value: unknown) =>
  value === "ranger" || value === "knight" || value === "mage";

export function validRulesetMarker(
  marker: unknown,
  map: unknown,
  character: unknown,
  chapter?: unknown,
): marker is RunRuleset | undefined {
  if (chapter !== undefined) return chapter === PRIVATE_CHAPTER_VERSION && supportsChapterCombat(marker,map,character);
  if (map === CASTLE_MAP_ID || marker === CASTLE_RULESET)
    return marker === CASTLE_RULESET && map === CASTLE_MAP_ID &&
      (character === "ranger" || character === "knight" || character === "mage");
  return marker === undefined
    ? character !== "warrior" && !isExperimentalForestCharacter(character)
    : marker === FOREST_SAMPLE_RULESET && map === "forest" &&
        (isForestSampleCharacter(character) || isExperimentalForestCharacter(character));
}

const ordinary = Object.freeze({ current: "run", backup: "backup" } as const);
const sample = Object.freeze({ current: "forest-sample-run", backup: "forest-sample-backup" } as const);
export function runSlotKeys(ruleset?: RunRuleset) {
  switch (ruleset) {
    case undefined:
      return ordinary;
    case FOREST_SAMPLE_RULESET:
      return sample;
    default:
      throw new Error("Unknown run ruleset");
  }
}
