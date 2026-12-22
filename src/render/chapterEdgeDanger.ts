import { cavernTell } from "../core/cavernBoss";
import { lateCastleNotices } from "../core/castleLateWorld";
import { inPrivateChapter } from "../core/chapterRules";
import type { Run, Vec } from "../core/types";

export type Edge = "left" | "right" | "top" | "bottom";
type Kind = "charge" | "beam";
type Shape = { kind: Kind; at: Vec; end: Vec; radius: number };
type Box = { l: number; r: number; t: number; b: number };
type ControlClearance = { scaleX: number; scaleY: number; exclude: readonly Box[]; visible?:Box; allowInterior?:boolean };
export type BattleView = { center: Vec; width: number; height: number; controls?: ControlClearance };
type Chip = { edge: Edge; percent: number; kind: Kind; spill: number; box: Box };
const chipWidth=96,chipHeight=26,chipInset=6,clearance=5;
const overlaps = (a:Box,b:Box) => a.l<=b.r&&a.r>=b.l&&a.t<=b.b&&a.b>=b.t;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
const dot=(p:Vec,q:Vec)=>p.x*q.x+p.y*q.y;
const finite=(p:Vec)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
function segmentBox(a:Vec,b:Vec,q:Box) {
  let lo=0,hi=1;
  for(const [v,d,min,max] of [[a.x,b.x-a.x,q.l,q.r],[a.y,b.y-a.y,q.t,q.b]]) {
    if(d===0){if(v<min||v>max)return false;continue;}
    const u=(min-v)/d,w=(max-v)/d;
    lo=Math.max(lo,Math.min(u,w));hi=Math.min(hi,Math.max(u,w));
    if(lo>hi)return false;
  }
  return true;
}
function distSqToSegment(p:Vec,a:Vec,b:Vec) {
  const d={x:b.x-a.x,y:b.y-a.y},q={x:p.x-a.x,y:p.y-a.y};
  const u=clamp(dot(q,d)/dot(d,d),0,1);
  return (q.x-u*d.x)**2+(q.y-u*d.y)**2;
}
function capsuleIntersects(a:Vec,b:Vec,r:number,q:Box){
  if(segmentBox(a,b,q))return true;
  for(const p of [a,b]){
    if((p.x-clamp(p.x,q.l,q.r))**2+(p.y-clamp(p.y,q.t,q.b))**2<=r*r)return true;
  }
  for(const x of [q.l,q.r])for(const y of [q.t,q.b])if(distSqToSegment({x,y},a,b)<=r*r)return true;
  return false;
}
function stripIntersects(a:Vec,b:Vec,r:number,axis:Vec,normal:Vec,q:Box) {
  const middle={x:(q.l+q.r)/2,y:(q.t+q.b)/2},half={x:(q.r-q.l)/2,y:(q.b-q.t)/2};
  const segment={x:(b.x-a.x)/2,y:(b.y-a.y)/2};
  const delta={x:(a.x+b.x)/2-middle.x,y:(a.y+b.y)/2-middle.y};
  return [{x:1,y:0},{x:0,y:1},axis,normal].every(n=>
    Math.abs(dot(delta,n))<=Math.abs(dot(segment,n))+r*Math.abs(dot(normal,n))+
      half.x*Math.abs(n.x)+half.y*Math.abs(n.y)+1e-9);
}

/** Actual warning footprint versus the current canvas. Never a player or damage test. */
export function projectChapterEdgeDanger(shape:Shape,view:BattleView):Chip|undefined {
  const {at,end,radius,kind}=shape,{width,height,center}=view;
  if(![at,end,center].every(finite)||![width,height,radius].every(Number.isFinite)||
     width<220||height<140||radius<=0)return;
  const dx=end.x-at.x,dy=end.y-at.y,n=Math.hypot(dx,dy);
  if(!Number.isFinite(n)||n<=0)return;
  const axis={x:dx/n,y:dy/n},normal={x:-axis.y,y:axis.x};
  const rx=kind==="charge"?radius:radius*Math.abs(normal.x),ry=kind==="charge"?radius:radius*Math.abs(normal.y);
  const canvas={l:center.x-width/2,t:center.y-height/2};
  const {scaleX=1,scaleY=1,exclude=[],allowInterior=false}=view.controls??{};
  const visible=view.controls?.visible??{l:0,r:width,t:0,b:height};
  const visibleWidth=visible.r-visible.l,visibleHeight=visible.b-visible.t;
  const q={l:canvas.l+visible.l,r:canvas.l+visible.r,t:canvas.t+visible.t,b:canvas.t+visible.b};
  const intersects=(box:Box)=>kind==="charge"?capsuleIntersects(at,end,radius,box):stripIntersects(at,end,radius,axis,normal,box);
  if(visibleWidth<1||visibleHeight<1||![scaleX,scaleY].every(x=>Number.isFinite(x)&&x>0))return;
  // Zero-area tangency is not a partially visible shape.
  if(!intersects({l:q.l+.001,r:q.r-.001,t:q.t+.001,b:q.b-.001}))return;
  const candidates=[
    {edge:"left",spill:q.l-Math.min(at.x,end.x)+rx,side:{...q,r:q.l}},
    {edge:"right",spill:Math.max(at.x,end.x)+rx-q.r,side:{...q,l:q.r}},
    {edge:"top",spill:q.t-Math.min(at.y,end.y)+ry,side:{...q,b:q.t}},
    {edge:"bottom",spill:Math.max(at.y,end.y)+ry-q.b,side:{...q,t:q.b}},
  ] as const;
  const cw=chipWidth*scaleX,ch=chipHeight*scaleY,ix=chipInset*scaleX,iy=chipInset*scaleY;
  if(cw+2*ix>visibleWidth||ch+2*iy>visibleHeight)return;
  let fallback:((depth:number)=>Chip|undefined)|undefined,limit=0,depthStep=0;
  for(const candidate of [...candidates].sort((a,b)=>b.spill-a.spill)){
    if(candidate.spill<=1e-7||!intersects(candidate.side))continue;
    const edge=candidate.edge,vertical=edge==="left"||edge==="right",delta=vertical?dx:dy;
    const start=vertical?at.x:at.y;
    const rim=edge==="left"?q.l:edge==="right"?q.r:edge==="top"?q.t:q.b;
    const u=delta===0?.5:clamp((rim-start)/delta,0,1);
    const nominal=vertical?at.y+u*dy-q.t:at.x+u*dx-q.l;
    const half=vertical?ch/2:cw/2,inset=vertical?iy:ix,length=vertical?visibleHeight:visibleWidth;
    const lo=half+inset,hi=length-half-inset,anchor=clamp(nominal,lo,hi);
    const along=(depth:number,step:number)=>{
      for(let d=0;d<=hi-lo+step;d+=step){
        for(const p of d===0?[anchor]:[clamp(anchor-d,lo,hi),clamp(anchor+d,lo,hi)]){
          const x=visible.l+(edge==="left"?ix+depth:edge==="right"?visibleWidth-ix-cw-depth:p-cw/2);
          const y=visible.t+(edge==="top"?iy+depth:edge==="bottom"?visibleHeight-iy-ch-depth:p-ch/2);
          const box={l:x,r:x+cw,t:y,b:y+ch};
          if(exclude.some(control=>overlaps(box,control)))continue;
          const gx=canvas.l+x,gy=canvas.t+y,mx=2*scaleX,my=2*scaleY;
          if(!intersects({l:gx-mx,r:gx+cw+mx,t:gy-my,b:gy+ch+my}))
            return {edge,percent:Math.round(p/length*1000)/10,kind,spill:candidate.spill,box};
        }
      }
    };
    const hit=along(0,3*(vertical?scaleY:scaleX));if(hit)return hit;
    if(!fallback&&allowInterior){
      fallback=depth=>along(depth,9*(vertical?scaleY:scaleX));
      limit=vertical?visibleWidth-2*ix-cw:visibleHeight-2*iy-ch;
      depthStep=9*(vertical?scaleX:scaleY);
    }
  }
  // No uncluttered position on a crossed edge. Keep the actual direction text;
  // advance the same badge inward until its whole box clears geometry and controls.
  if(fallback)for(let d=depthStep;d<limit+depthStep;d+=depthStep){
    const hit=fallback(Math.min(d,limit));if(hit)return hit;
  }
}

/** Exactly the two formally scoped live owners; no borrowed/challenge/lab actors. */
export function chapterEdgeDanger(s:Run,view:BattleView):Chip|undefined {
  if(s.phase!=="playing"||s.player.hp<=0)return;
  const wave=s.wave?.number;
  const cavern=wave===5&&inPrivateChapter(s,"cavern"),castle=wave===15&&inPrivateChapter(s,"castle");
  if(!cavern&&!castle)return;
  let best:Chip|undefined;
  const add=(shape:Shape)=>{
    const c=projectChapterEdgeDanger(shape,view);
    if(c&&c.spill>(best?.spill??0))best=c;
  };
  for(const actor of s.enemies){
    if(actor.hp<=0||actor.bossOrdinal!==wave!/5)continue;
    if(cavern&&actor.kind==="titan"){
      const boss=actor.cavernBoss;
      if(boss?.kind!=="titan"||boss.mode!=="tell"||boss.skill!=="charge"||!(boss.clock>0))continue;
      for(const n of cavernTell(boss))
        if(n.kind==="capsule"&&n.end&&n.time>0)add({kind:"charge",at:n.at,end:n.end,radius:n.r});
    }else if(castle&&actor.kind==="mia"&&actor.castleLate?.kind==="mia"&&actor.castleLate.owner===actor.id){
      for(const n of lateCastleNotices(actor))
        if(n.kind==="path"&&n.keys==="mia-beam"&&n.end&&n.eta>0)add({kind:"beam",at:n.p,end:n.end,radius:n.r});
    }
  }
  return best;
}

const labels={charge:"冲锋",beam:"光束"} as const;
const direction={left:"◀",right:"▶",top:"▲",bottom:"▼"} as const;

/** DOM-client intersection projected into the original canvas coordinates. */
export function chapterVisibleCanvas(canvas:Pick<DOMRectReadOnly,"left"|"top"|"right"|"bottom">,
    viewport:Box,scaleX:number,scaleY:number):Box{
  return {l:(Math.max(canvas.left,viewport.l)-canvas.left)*scaleX,r:(Math.min(canvas.right,viewport.r)-canvas.left)*scaleX,
    t:(Math.max(canvas.top,viewport.t)-canvas.top)*scaleY,b:(Math.min(canvas.bottom,viewport.b)-canvas.top)*scaleY};
}

/** Compass-like DOM cue above canvas, never part of hit target or layout geometry. */
export function makeChapterEdgeDanger(canvas:HTMLCanvasElement){
  const arena=canvas.closest("#chapter-game"),field=arena?.parentElement,play=field?.closest<HTMLElement>("#chapter-play");
  if(!arena||field?.id!=="chapter-field"||!play)return;
  const shop=play.querySelector<HTMLElement>("#chapter-shop"),choice=play.querySelector("#chapter-choice");
  if(!shop||!choice)return;
  const doc=canvas.ownerDocument, win=doc.defaultView;
  if(!win)return;
  const media=win.matchMedia("(max-width: 980px)");
  const badge=doc.createElement("div");
  badge.className="chapter-edge-danger";
  badge.setAttribute("aria-hidden","true");
  Object.assign(badge.style,{
    position:"absolute",zIndex:"1",pointerEvents:"none",userSelect:"none",boxSizing:"border-box",
    width:chipWidth+"px",height:chipHeight+"px",textAlign:"center",padding:"3px 6px",background:"#161925f2",color:"#fff5d9",border:"1px solid #ffe5b6",
    borderRadius:"6px",font:"600 13px/1.25 system-ui, sans-serif",whiteSpace:"nowrap",
    boxShadow:"0 0 0 1px #161925cc",
  });
  badge.hidden=true;
  field.append(badge);
  const controlSelector="#chapter-joy,#chapter-runtime,#chapter-short-hud,#chapter-skills button,#chapter-pause,#chapter-save,#chapter-shop-toggle,#chapter-home";
  const skills=play.querySelector("#chapter-skills");
  let dirty=true,last="",observed=new Set<Element>();
  type Layout = ControlClearance & { width:number; height:number; originX:number; originY:number };
  let layout:Layout|undefined,measuredWidth=NaN,measuredHeight=NaN;
  const invalidate=()=>{dirty=true;};
  const resize=typeof win.ResizeObserver==="function"?new win.ResizeObserver(invalidate):undefined;
  const mutation=typeof win.MutationObserver==="function"?new win.MutationObserver(invalidate):undefined;
  for(const target of [canvas,arena,field,play,skills])if(target)resize?.observe(target);
  // Do not observe touch-stick inline CSS variables or the HUD text tick:
  // those do not move either reserved control box. Sizes are observed.
  for(const target of [doc.documentElement,play,arena,field,shop,choice,skills])
    if(target)mutation?.observe(target,{attributes:true,attributeFilter:["class","hidden"],
      childList:target===skills||target===choice,subtree:false});
  win.addEventListener("resize",invalidate);
  win.addEventListener("orientationchange",invalidate);
  win.addEventListener("scroll",invalidate,{capture:true,passive:true});
  win.visualViewport?.addEventListener("resize",invalidate);
  win.visualViewport?.addEventListener("scroll",invalidate);
  doc.addEventListener("visibilitychange",invalidate);
  media.addEventListener("change",invalidate);
  function measure(view:BattleView):Layout|undefined{
    // Read only on observer/event invalidation or a new Phaser canvas size,
    // before any indicator write in this frame.
    const a=canvas.getBoundingClientRect(),f=field!.getBoundingClientRect();
    const visual=win!.visualViewport,vx=visual?.offsetLeft??0,vy=visual?.offsetTop??0,
          vw=visual?.width??win!.innerWidth,vh=visual?.height??win!.innerHeight;
    if(!a.width||!a.height||!f.width||!f.height||!view.width||!view.height)return;
    const scaleX=view.width/a.width,scaleY=view.height/a.height,exclude:Box[]=[];
    const battle=play!.hasAttribute?.("data-battle-viewport");
    const compact=battle||doc.documentElement.classList.contains("chapter-complete-short");
    const extras=(battle?",[data-battle-reserve]":"")+
      (compact?",#mastery-qa-open,#chapter-cast,.chapter-mobile-audio-link":"");
    const current=new Set<Element>(Array.from(play!.querySelectorAll(controlSelector+extras)));
    for(const control of observed)if(!current.has(control))resize?.unobserve(control);
    for(const control of current){
      if(!observed.has(control))resize?.observe(control);
      if((control as HTMLElement).hidden)continue;
      const css=win!.getComputedStyle(control);
      if(css.display==="none"||css.visibility==="hidden"||css.visibility==="collapse"||Number(css.opacity)===0)continue;
      const r=control.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      const l=Math.max(r.left,vx),t=Math.max(r.top,vy),right=Math.min(r.right,vx+vw),bottom=Math.min(r.bottom,vy+vh);
      if(l>=right||t>=bottom)continue;
      const reserved={l:(l-a.left-clearance)*scaleX,r:(right-a.left+clearance)*scaleX,
        t:(t-a.top-clearance)*scaleY,b:(bottom-a.top+clearance)*scaleY};
      if(overlaps(reserved,{l:0,t:0,r:view.width,b:view.height}))exclude.push(reserved);
    }
    observed=current;
    return {width:view.width,height:view.height,originX:a.left-f.left-field!.clientLeft,originY:a.top-f.top-field!.clientTop,
      scaleX,scaleY,exclude,
      ...(compact?{
        visible:chapterVisibleCanvas(a,{l:vx,t:vy,r:vx+vw,b:vy+vh},scaleX,scaleY),allowInterior:true,
      }:{})};
  }
  return {
    refresh(s:Run|undefined,paused:boolean,view:BattleView){
      const active=!paused&&s&&s.phase==="playing"&&!doc.hidden&&!play.hidden&&shop.hidden&&
        choice.childElementCount===0&&(play.hasAttribute?.("data-battle-viewport")||doc.documentElement.classList.contains("touch-controls")&&media.matches)&&
        (s.wave?.number===5&&inPrivateChapter(s,"cavern")||s.wave?.number===15&&inPrivateChapter(s,"castle"));
      if(!active){badge.hidden=true;return;}
      if(dirty||measuredWidth!==view.width||measuredHeight!==view.height){
        dirty=false;measuredWidth=view.width;measuredHeight=view.height;layout=measure(view);
      }
      const edge=layout&&chapterEdgeDanger(s,{...view,controls:layout});
      if(!layout||!edge){badge.hidden=true;return;}
      const x=layout.originX+edge.box.l/layout.scaleX,y=layout.originY+edge.box.t/layout.scaleY;
      const key=edge.edge+":"+x+":"+y+":"+edge.kind;
      if(key!==last){
        last=key;
        badge.textContent=direction[edge.edge]+" 屏外·"+labels[edge.kind];
        badge.dataset.edge=edge.edge;
        badge.style.left=x+"px";
        badge.style.top=y+"px";
      }
      badge.hidden=false;
    },
    destroy(){
      resize?.disconnect();mutation?.disconnect();
      win.removeEventListener("resize",invalidate);
      win.removeEventListener("orientationchange",invalidate);
      win.removeEventListener("scroll",invalidate,true);
      win.visualViewport?.removeEventListener("resize",invalidate);
      win.visualViewport?.removeEventListener("scroll",invalidate);
      doc.removeEventListener("visibilitychange",invalidate);
      media.removeEventListener("change",invalidate);
      badge.remove();
    },
  };
}
