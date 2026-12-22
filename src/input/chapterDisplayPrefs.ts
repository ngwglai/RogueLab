export const CHAPTER_DISPLAY_PREFS_KEY="roguelab-chapter-display-v1";
export const defaultChapterDisplayPrefs=()=>({shake:true,autoPause:false,ownOpacity:1,damageNumbers:true,flash:true,particles:true,hostileContrast:false,hitPoint:false});
export type ChapterDisplayPrefs=ReturnType<typeof defaultChapterDisplayPrefs>;
export function readChapterDisplayPrefs(store?:Pick<Storage,"getItem">):ChapterDisplayPrefs{
  const d=defaultChapterDisplayPrefs();
  try{
    const v=JSON.parse(store?.getItem(CHAPTER_DISPLAY_PREFS_KEY)??"null");
    return {shake:typeof v?.shake==="boolean"?v.shake:d.shake,
      autoPause:typeof v?.autoPause==="boolean"?v.autoPause:d.autoPause,
      ownOpacity:typeof v?.ownOpacity==="number"&&Number.isFinite(v.ownOpacity)&&v.ownOpacity>=0&&v.ownOpacity<=1?v.ownOpacity:d.ownOpacity,
      damageNumbers:typeof v?.damageNumbers==="boolean"?v.damageNumbers:d.damageNumbers,
      flash:typeof v?.flash==="boolean"?v.flash:d.flash,
      particles:typeof v?.particles==="boolean"?v.particles:d.particles,
      hostileContrast:typeof v?.hostileContrast==="boolean"?v.hostileContrast:d.hostileContrast,
      hitPoint:typeof v?.hitPoint==="boolean"?v.hitPoint:d.hitPoint};
  }catch{return d;}
}
export function writeChapterDisplayPrefs(store:Pick<Storage,"setItem">|undefined,p:ChapterDisplayPrefs){
  try{if(!store)return false;store.setItem(CHAPTER_DISPLAY_PREFS_KEY,JSON.stringify(p));return true;}catch{return false;}
}
export function shouldPauseChapterOnBlur(p:ChapterDisplayPrefs,phase:string|undefined,paused:boolean,busy:boolean,blocked:boolean){
  return p.autoPause&&phase==="playing"&&!paused&&!busy&&!blocked;
}


export const chapterDamageNumber=(kind:string)=>kind==="damage"||kind==="critical";
export function chapterPlayerAlpha(invulnerable:boolean,time:number,flash=true){
  return !invulnerable?1:flash?(Math.floor(time*20)%2?.55:1):.78;
}
export const chapterOptionalParticle=(kind:string)=>kind==="hit"||kind==="damage"||kind==="critical"||kind==="level"||kind==="reward";
