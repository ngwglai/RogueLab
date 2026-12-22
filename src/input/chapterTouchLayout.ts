export const CHAPTER_TOUCH_LAYOUT_KEY="roguelab-chapter-touch-layout-v1";
export const CHAPTER_TOUCH_SLOTS=["q","e","r","dash"] as const;
export type ChapterTouchSlot=(typeof CHAPTER_TOUCH_SLOTS)[number];
export type ChapterTouchLayout={size:"compact"|"normal"|"large";stick:"near"|"wide"|"right";order:ChapterTouchSlot[]};
export function defaultChapterTouchLayout():ChapterTouchLayout{
  return {size:"normal",stick:"near",order:[...CHAPTER_TOUCH_SLOTS]};
}
export function readChapterTouchLayout(store?:Pick<Storage,"getItem">):ChapterTouchLayout{
  try{
    const row=JSON.parse(store?.getItem(CHAPTER_TOUCH_LAYOUT_KEY)??"null");
    if(row&&Object.keys(row).length===3&&["compact","normal","large"].includes(row.size)&&["near","wide","right"].includes(row.stick)&&
      Array.isArray(row.order)&&row.order.length===4&&CHAPTER_TOUCH_SLOTS.every(slot=>row.order.includes(slot)))
      return {size:row.size,stick:row.stick,order:[...row.order]};
  }catch{/* Defaults on unavailable or malformed settings. */}
  return defaultChapterTouchLayout();
}
export function writeChapterTouchLayout(store:Pick<Storage,"setItem">|undefined,value:ChapterTouchLayout){
  try{if(!store)return false;store.setItem(CHAPTER_TOUCH_LAYOUT_KEY,JSON.stringify(value));return true;}catch{return false;}
}
export function chapterTouchSlotOrder(value:ChapterTouchLayout,slot:ChapterTouchSlot,index:number):ChapterTouchLayout{
  const old=value.order.indexOf(slot);
  if(!Number.isInteger(index)||index<0||index>=4||old<0||index===old)return value;
  const order=[...value.order];
  [order[index],order[old]]=[order[old],order[index]];
  return {...value,order};
}
export function placeChapterJoystick(width:number,height:number,layout:ChapterTouchLayout){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<60||height<68)return;
  const inset=12,bottom=Math.min(16,Math.floor(height*.12));
  const edge=layout.stick==="wide"?Math.max(inset,Math.min(42,Math.floor(width*.13))):16;
  const nominal=layout.size==="compact"?60:layout.size==="large"?96:76;
  const size=Math.max(44,Math.min(nominal,width-inset*2,Math.floor(height*.63)-bottom));
  const left=layout.stick==="right"?width-edge-size:edge;
  return {left:Math.max(inset,Math.min(width-size-inset,left)),bottom,size};
}
