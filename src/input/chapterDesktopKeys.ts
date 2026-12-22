export const CHAPTER_DEFAULT_KEYS=Object.freeze({
  up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD",
  q:"KeyQ",e:"KeyE",r:"KeyR",dash:"Space",pause:"Escape",shop:"KeyB",
} as const);
export type ChapterKeyAction=keyof typeof CHAPTER_DEFAULT_KEYS;
export type ChapterKeyBindings=Record<ChapterKeyAction,string>;
export const CHAPTER_KEY_ACTIONS=Object.keys(CHAPTER_DEFAULT_KEYS) as ChapterKeyAction[];
export const CHAPTER_KEY_OPTIONS=[
  ...Array.from({length:26},(_,i)=>"Key"+String.fromCharCode(65+i)),
  "ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space","Escape",
];
const keyOptions=new Set(CHAPTER_KEY_OPTIONS);
export const CHAPTER_KEY_STORAGE="roguelab-chapter-desktop-keys-v1";
export function readChapterKeyBindings(store?:Pick<Storage,"getItem">):ChapterKeyBindings{
  try{
    const x=JSON.parse(store?.getItem(CHAPTER_KEY_STORAGE)??"null");
    if(x&&Object.keys(x).length===CHAPTER_KEY_ACTIONS.length&&CHAPTER_KEY_ACTIONS.every(a=>Object.hasOwn(x,a)&&keyOptions.has(x[a]))&&
      new Set(CHAPTER_KEY_ACTIONS.map(a=>x[a])).size===CHAPTER_KEY_ACTIONS.length)
      return Object.fromEntries(CHAPTER_KEY_ACTIONS.map(a=>[a,x[a]])) as ChapterKeyBindings;
  }catch{/* No settings access or malformed data: defaults. */}
  return {...CHAPTER_DEFAULT_KEYS};
}
export function writeChapterKeyBindings(store:Pick<Storage,"setItem">|undefined,keys:ChapterKeyBindings){
  try{if(!store)return false;store.setItem(CHAPTER_KEY_STORAGE,JSON.stringify(keys));return true;}
  catch{return false;}
}
export const chapterKeyLabel=(code:string)=>code==="Space"?"空格":code==="Escape"?"Esc":code.startsWith("Arrow")?
  ({ArrowUp:"↑",ArrowDown:"↓",ArrowLeft:"←",ArrowRight:"→"} as Record<string,string>)[code]:code.slice(3);
export function chapterKeyboardBlocked(target:EventTarget|null){
  return !!(target as Element|null)?.closest?.("input,select,textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],dialog,[role=dialog]");
}
export function plainChapterKeyboard(e:Pick<KeyboardEvent,"isComposing"|"altKey"|"ctrlKey"|"metaKey"|"shiftKey"|"defaultPrevented"|"target">&{code?:string}){
  const focusedControl=(e.code==="Space"||e.code?.startsWith("Arrow"))&&
    (e.target as Element|null)?.closest?.("button,a[href],summary,[role=button]");
  return !e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.defaultPrevented&&
    !chapterKeyboardBlocked(e.target)&&!focusedControl;
}
const moveActions=new Set<ChapterKeyAction>(["up","down","left","right"]);
export class ChapterDesktopKeys {
  bindings:ChapterKeyBindings;
  private held=new Set<string>();
  constructor(bindings:ChapterKeyBindings){this.bindings={...bindings};}
  action(code:string){return CHAPTER_KEY_ACTIONS.find(a=>this.bindings[a]===code);}
  assign(action:ChapterKeyAction,code:string){
    if(!keyOptions.has(code)||!CHAPTER_KEY_ACTIONS.includes(action)||
      CHAPTER_KEY_ACTIONS.some(a=>a!==action&&this.bindings[a]===code))return false;
    this.clear();this.bindings={...this.bindings,[action]:code};return true;
  }
  reset(){this.clear();this.bindings={...CHAPTER_DEFAULT_KEYS};}
  clear(){this.held.clear();}
  down(code:string){
    const action=this.action(code);
    if(action&&moveActions.has(action))this.held.add(code);
    return action;
  }
  up(code:string){this.held.delete(code);return this.action(code);}
  movement(){
    const h=(a:ChapterKeyAction)=>Number(this.held.has(this.bindings[a]));
    return {x:h("right")-h("left"),y:h("down")-h("up")};
  }
}
export const chapterNativeSkillCode=(action:ChapterKeyAction)=>
  action==="q"?"KeyQ":action==="e"?"KeyE":action==="r"?"KeyR":undefined;
