import {completeChapterEdition} from "./chapterEdition";
export const masteryNaturalMode=()=>completeChapterEdition()||import.meta.env?.MODE==="chapter-mastery-natural-qa";
// Controlled fixture approval exists only for dev/unit tests, never a built page.
export const masteryFixtureTestMode=()=>import.meta.env?.DEV&&import.meta.env?.MODE==="chapter-mastery-qa";
export const masteryQaMode=()=>masteryFixtureTestMode()||masteryNaturalMode();
