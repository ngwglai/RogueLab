export const CHAPTER_COMPLETE_SHORT_QUERY="(max-width: 980px) and (max-height: 260px) and (orientation: landscape)";
/** Store the actual visible height, not the nominal device pixel height or canvas height. */
export function chapterShortHeight(matches:boolean,height:number){
  return matches&&Number.isFinite(height)&&height>0?Math.floor(height):undefined;
}
