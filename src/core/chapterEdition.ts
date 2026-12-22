import {CHAPTER_V2_BUILD_MODE} from "./chapterCardEdition";
export const COMPLETE_CHAPTER_EDITION="chapters-complete-v1" as const;
export const completeChapterEdition=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_EDITION===COMPLETE_CHAPTER_EDITION;

export const chapterPresentationMode=()=>import.meta.env?.MODE===CHAPTER_V2_BUILD_MODE||completeChapterEdition();

import type {Run} from "./types";
/** Ranked skill changes are owned by the explicit purchase command, not snapshot saves. */
export function keepsChapterPurchasedSkills(before:Run,after:Run){
  if(before.chapterEdition!==COMPLETE_CHAPTER_EDITION)return true;
  const a=before.player,b=after.player;
  return before.forestedCombat?.advanced===after.forestedCombat?.advanced&&
    a.skills.length===b.skills.length&&a.skills.every((id,i)=>id===b.skills[i])&&
    Object.keys(a.skillLevels).length===Object.keys(b.skillLevels).length&&
    Object.entries(a.skillLevels).every(([id,rank])=>b.skillLevels[id as keyof typeof b.skillLevels]===rank);
}


// Pages previews use a separate slot. Build with VITE_PROGRESS_MODE=release for earned progression.
export const chapterPreview=()=>completeChapterEdition() && import.meta.env.VITE_PROGRESS_MODE!=="release";
