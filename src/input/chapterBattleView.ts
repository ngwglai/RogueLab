import type { Vec } from "../core/types";

export type ChapterViewSize = {
  /** Real rendering surface, in Phaser canvas pixels. */
  width: number;
  height: number;
  /** Virtual units seen through the camera before its uniform zoom. */
  worldWidth: number;
  worldHeight: number;
  zoom: number;
};
export type ViewRect = { left: number; top: number; width: number; height: number };
export type ClientBounds = ViewRect & {
  safeLeft?: number; safeTop?: number; safeRight?: number; safeBottom?: number;
};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

/** Preserve the canvas resolution and tune only the camera's uniform scale. */
export function chapterBattleView(width:number,height:number,touch:boolean):ChapterViewSize|undefined {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return;
  const w=Math.max(1,Math.round(width)), h=Math.max(1,Math.round(height));
  // Calibrated to the same-world-unit baseline: landscape phone does not
  // lose its lateral dodge lanes; a short tablet retains space above bosses.
  const targetH=touch?488:830, targetW=touch?520:1080;
  const raw=Math.min(h/targetH,w/targetW);
  const zoom=Math.round(clamp(raw,touch ? .50 : .58, 1)*1024)/1024;
  return {width:w,height:h,worldWidth:w/zoom,worldHeight:h/zoom,zoom};
}

type Projection={center:Vec;width:number;height:number};
/** Client coordinates (CSS px) to the very same virtual rectangle the renderer sees. */
export function chapterClientToWorld(client:Vec,rect:ViewRect,view:Projection):Vec|undefined{
  if(![client.x,client.y,rect.left,rect.top,rect.width,rect.height,view.width,view.height,
      view.center.x,view.center.y].every(Number.isFinite)||rect.width<=0||rect.height<=0||
      view.width<=0||view.height<=0)return;
  return {x:view.center.x+((client.x-rect.left)/rect.width-.5)*view.width,
    y:view.center.y+((client.y-rect.top)/rect.height-.5)*view.height};
}
/** Inverse of chapterClientToWorld; used to verify aim after resize/rotation. */
export function chapterWorldToClient(world:Vec,rect:ViewRect,view:Projection):Vec {
  return {x:rect.left+((world.x-view.center.x)/view.width+.5)*rect.width,
    y:rect.top+((world.y-view.center.y)/view.height+.5)*rect.height};
}

/** Finger travel is a CSS-pixel gesture, not an absolute world position. */
export function chapterCastCenters(x:number,y:number,b:ClientBounds) {
  const l=b.left+(b.safeLeft??0),r=b.left+b.width-(b.safeRight??0);
  const t=b.top+(b.safeTop??0),d=b.top+b.height-(b.safeBottom??0);
  const bounded=(n:number,lo:number,hi:number)=>hi>=lo?clamp(n,lo,hi):(lo+hi)/2;
  const wheel={x:bounded(x,l+50,r-50),y:bounded(y,t+50,d-50)};
  const cancel={x:bounded(x+39,l+38,r-38),
    y:bounded(y-115>=t+38?y-115:y+115,t+38,d-38)};
  return {wheel,cancel};
}

/** Fixed simulation tick, independent of display refresh and never catch up while paused. */
export const CHAPTER_FIXED_STEP=1/60;
export const CHAPTER_MAX_FRAME=.1;
export const CHAPTER_STEP_EPSILON=1e-9;
