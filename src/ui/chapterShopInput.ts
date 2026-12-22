import type {Run} from "../core/types";

/** Do not turn a typing/IME/modified/repeating key into a gameplay command. */
export function chapterShopKey(e:Pick<KeyboardEvent,"code"|"repeat"|"isComposing"|"altKey"|"ctrlKey"|"metaKey"|"shiftKey"|"defaultPrevented"|"target">){
  const target=e.target as Element|null;
  return e.code==="KeyB"&&!e.repeat&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.defaultPrevented&&
    !target?.closest?.("input,select,textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],dialog,[role=dialog]");
}
export function chapterShopCanToggle(s:Run|undefined,busy:boolean,paused:boolean,open:boolean,blocked:boolean){
  return s?.phase==="playing"&&!busy&&!blocked&&(!paused||open);
}
