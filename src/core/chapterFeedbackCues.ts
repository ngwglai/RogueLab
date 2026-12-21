import type { ChapterResult } from "./chapterProgress";
import { isChapterCrossStop,matchesChapterCrossStop } from "./chapterRules";

// Optional transient presentation messages. Neither Run nor its codec owns them.
export const CHAPTER_FEEDBACK_CUES = {
  attackBow:      {file:"sample-bow",            gain:.26, gap:.13, priority:1, group:"attack"},
  attackBlade:    {file:"sample-blade",          gain:.26, gap:.15, priority:1, group:"attack"},
  hurt:           {file:"sample-hurt",           gain:.55, gap:.21, priority:8, group:"hurt"},
  pickup:         {file:"sample-pickup",         gain:.23, gap:.12, priority:2, group:"pickup"},
  level:          {file:"sample-level",          gain:.56, gap:.42, priority:7, group:"progress"},
  dangerArmed:    {file:"sample-danger-warning", gain:.58, gap:.34, priority:10,group:"danger"},
  victory:        {file:"sample-victory",        gain:.65, gap:.70, priority:10,group:"settlement"},
  failure:        {file:"sample-failure",        gain:.62, gap:.70, priority:10,group:"settlement"},
} as const;
export type ChapterFeedbackCue = keyof typeof CHAPTER_FEEDBACK_CUES;

/** The previous and committed profiles come from the same slot transaction. */
export function chapterSettlementCue(
  before:readonly Pick<ChapterResult,"id">[],
  committed:readonly (Pick<ChapterResult,"id"|"victory"> & Partial<Pick<ChapterResult,"chapter"|"supportedStop">>)[],
  id:string,
):ChapterFeedbackCue|undefined {
  if(before.some(row=>row.id===id))return;
  const row=committed.find(row=>row.id===id);
  if(!row)return;
  // Supported stops are genuine completions even though their existing record
  // intentionally has victory=false and zero stars. Only classify the sound.
  const reached=isChapterCrossStop(row.supportedStop)&&matchesChapterCrossStop(row.chapter,row.supportedStop);
  return row.victory||reached?"victory":"failure";
}
