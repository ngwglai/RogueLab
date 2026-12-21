import type {Vec} from "../core/types";
type View={center:Vec;width:number;height:number};
const distance=44;
const glyphRadius=16;
export type ProjectedMark={linePoint:Vec;sun:Vec;moon:Vec};
/** Place equal-offset signs at the nearest genuinely visible point on the authored world divider.
 * This never changes the center, angle, geometry or damage boundary. Offscreen lines get a HUD text fallback. */
export function projectCastleMark(origin:Vec,heading:Vec,view:View):ProjectedMark|undefined{
 const n=Math.hypot(heading.x,heading.y);
 if(!Number.isFinite(n)||n<.99||n>1.01)return;
 const normal={x:heading.x/n,y:heading.y/n},along={x:-normal.y,y:normal.x};
 let min=-1400,max=1400;
 for(const key of ["x","y"] as const){
  const half=(key==="x"?view.width:view.height)/2-glyphRadius-Math.abs(normal[key])*distance;
  if(half<0)return;
  const a=view.center[key]-half-origin[key],b=view.center[key]+half-origin[key];
  if(Math.abs(along[key])<1e-9){if(a>0||b<0)return;continue;}
  const x=a/along[key],y=b/along[key];
  min=Math.max(min,Math.min(x,y));max=Math.min(max,Math.max(x,y));
  if(min>max)return;
 }
 const t=Math.min(max,Math.max(min,along.x*(view.center.x-origin.x)+along.y*(view.center.y-origin.y)));
 const linePoint={x:origin.x+along.x*t,y:origin.y+along.y*t};
 return {linePoint,sun:{x:linePoint.x+normal.x*distance,y:linePoint.y+normal.y*distance},
  moon:{x:linePoint.x-normal.x*distance,y:linePoint.y-normal.y*distance}};
}
