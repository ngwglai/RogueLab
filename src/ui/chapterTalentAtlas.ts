import "./chapterTalentAtlas.css";
import { prerequisite } from "../core/campaign";
import { chapterTalentPath, type ChapterForestTalent, type ChapterForestTrack } from "../core/chapterForestTalents";
import { glyph } from "./chapterProgressArt";

type TalentRow=ReturnType<typeof chapterTalentPath>[number];
type TrackRows=Readonly<Record<ChapterForestTrack,readonly TalentRow[]>>;
const parts={
  expedition:{name:"远征",list:"chapter-talent-list",token:"compass",guide:"收入、经验、锻体与独立重抽"},
  armament:{name:"武装",list:"chapter-talent-armament-list",token:"blade",guide:"伤害、武器、暴击与开局星兆"},
  guardian:{name:"守护",list:"chapter-talent-guardian-list",token:"shield",guide:"恢复、护盾、星火与栏位"},
} as const;
const tracks=Object.keys(parts) as ChapterForestTrack[];
const half=262, xs={主干:half,左支:132,右支:392} as const;
const w=524,h=524;
const nodeStates={learned:"已满",locked:"未解锁",unfunded:"星尘不足",ready:"可升级"} as const;
const e=<K extends keyof HTMLElementTagNameMap>(doc:Document,tag:K,cls?:string,t?:string)=>{
  const n=doc.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;
};
type NodeRef={row:TalentRow; item:HTMLElement;train:HTMLButtonElement; inspect:HTMLButtonElement;x:number;y:number};
const adapters=new WeakMap<HTMLDetailsElement,ReturnType<typeof attach>>();

export function paintChapterTalentAtlas(host:HTMLDetailsElement,rows:TrackRows,preview:boolean){
  let view=adapters.get(host);
  if(!view){view=attach(host);adapters.set(host,view);}
  view.paint(rows,preview);
}
function attach(host:HTMLDetailsElement){
  const doc=host.ownerDocument, find=(id:string)=>doc.getElementById(id)!;
  const lists=Object.fromEntries(tracks.map(key=>[key,find(parts[key].list)])) as Record<ChapterForestTrack,HTMLElement>;
  const oldTitles=Array.from(host.querySelectorAll<HTMLElement>(":scope > h3"));
  for(const title of oldTitles)title.remove();
  const summary=host.querySelector("summary");
  if(summary)summary.classList.add("cp-talent-summary");
  const top=e(doc,"div","cp-atlas-top");
  top.append(find("chapter-talent-balance"),find("chapter-talent-scope"));
  const main=e(doc,"div","cp-atlas-main");
  const tabs=e(doc,"div","cp-atlas-tabs");tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","天赋主干");
  const left=e(doc,"div","cp-atlas-left"),viewport=e(doc,"div","cp-atlas-viewport");
  viewport.tabIndex=0;viewport.setAttribute("aria-label","天赋星图，使用方向键平移，正负键缩放");
  viewport.setAttribute("role","tabpanel");viewport.id="cp-atlas-graph";
  const surface=e(doc,"div","cp-atlas-surface");
  const edges=doc.createElementNS("http://www.w3.org/2000/svg","svg");
  edges.setAttribute("viewBox","0 0 "+w+" "+h);edges.setAttribute("class","cp-atlas-edges");edges.setAttribute("aria-hidden","true");
  surface.append(edges,...tracks.map(key=>lists[key]));
  viewport.append(surface);left.append(tabs,viewport);
  const detail=e(doc,"aside","cp-atlas-detail");detail.id="cp-atlas-detail";detail.setAttribute("aria-label","节点当前详情");
  const controls=e(doc,"div","cp-atlas-controls");
  const btn=(text:string,fn:()=>void,id:string)=>{
    const b=e(doc,"button","",text);b.type="button";b.onclick=fn;b.id=id;return b;
  };
  const legend=e(doc,"div","cp-atlas-legend");
  legend.append(e(doc,"span","is-filled","已投入"),e(doc,"span","is-ready","可升级"),e(doc,"span","is-locked","未解锁"));
  const tooltip=e(doc,"small","cp-atlas-gesture","拖动空白平移 · 滚轮缩放");
  const reset=find("chapter-talent-reset"),confirmation=find("chapter-talent-confirmation");
  const oldResetParent=reset.parentElement;
  main.append(left,detail);
  host.classList.add("cp-talent-atlas");
  host.append(top,main,legend,reset,confirmation);
  if(oldResetParent&&!oldResetParent.childElementCount)oldResetParent.remove();
  let active:ChapterForestTrack="expedition",refs={} as Record<ChapterForestTrack,Map<ChapterForestTalent,NodeRef>>;
  const selected:Partial<Record<ChapterForestTrack,ChapterForestTalent>>={};
  let isPreview=false, scale=1, offsetX=0, offsetY=0, userPosition=false;
  let drag:undefined|{id:number;px:number;py:number;ox:number;oy:number};
  const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
  function transform(){
    if(viewport.clientWidth&&viewport.clientHeight){
      if(w*scale<viewport.clientWidth-30)offsetX=(viewport.clientWidth-w*scale)/2;
      else offsetX=clamp(offsetX,viewport.clientWidth-w*scale-35,35);
      if(h*scale<viewport.clientHeight-10)offsetY=(viewport.clientHeight-h*scale)/2;
      else offsetY=clamp(offsetY,viewport.clientHeight-h*scale-55,24);
    }
    surface.style.transform="translate("+offsetX+"px,"+offsetY+"px) scale("+scale+")";
    zoomLabel.textContent=Math.round(scale*100)+"%";
  }
  function resetView(){
    if(!viewport.clientWidth||!viewport.clientHeight)return;
    userPosition=false;
    scale=clamp(Math.min((viewport.clientWidth-12)/w,(viewport.clientHeight-10)/h),.73,1);
    offsetX=(viewport.clientWidth-w*scale)/2;offsetY=8;
    transform();
  }
  function focusNode(){
    const node=selected[active]&&refs[active]?.get(selected[active]!);
    if(!node)return;
    userPosition=true;
    offsetX=viewport.clientWidth/2-node.x*scale;offsetY=viewport.clientHeight/2-node.y*scale;
    transform();node.inspect.focus({preventScroll:true});
  }
  function zoom(mod:number,x=viewport.clientWidth/2,y=viewport.clientHeight/2){
    const current=scale,next=clamp(scale*mod,.63,1.62);
    if(current===next)return;
    userPosition=true;scale=next;offsetX=x-(x-offsetX)*next/current;offsetY=y-(y-offsetY)*next/current;transform();
  }
  const zoomLabel=e(doc,"output","cp-atlas-zoom","100%");
  controls.append(btn("−",()=>zoom(1/1.13),"cp-atlas-zoom-out"),zoomLabel,btn("+",()=>zoom(1.13),"cp-atlas-zoom-in"),
    btn("定位节点",focusNode,"cp-atlas-center"),btn("复位",resetView,"cp-atlas-reset"),tooltip);
  controls.querySelector("#cp-atlas-zoom-in")?.setAttribute("aria-label","放大天赋星图");
  controls.querySelector("#cp-atlas-zoom-out")?.setAttribute("aria-label","缩小天赋星图");
  left.append(controls);

  const nav=tracks.map(key=>{
    const tab=btn(parts[key].name,()=>show(key),"cp-atlas-tab-"+key);
    tab.setAttribute("role","tab");tab.setAttribute("aria-controls",viewport.id);tabs.append(tab);return tab;
  });
  tabs.onkeydown=ev=>{
    if(ev.key!=="ArrowRight"&&ev.key!=="ArrowLeft")return;
    ev.preventDefault();show(tracks[(tracks.indexOf(active)+(ev.key==="ArrowRight"?1:2))%3]);
    nav[tracks.indexOf(active)].focus();
  };
  function show(key:ChapterForestTrack){
    active=key;userPosition=false;
    tabs.dataset.track=key;viewport.dataset.track=key;
    for(const [i,k] of tracks.entries()){
      lists[k].hidden=k!==key;nav[i].setAttribute("aria-selected",String(k===key));nav[i].tabIndex=k===key?0:-1;
    }
    viewport.setAttribute("aria-labelledby","cp-atlas-tab-"+key);
    const nodes=refs[key];
    edges.replaceChildren();
    for(const ref of nodes?.values()??[]){
      const parent=prerequisite(ref.row.key) as ChapterForestTalent|undefined;
      const from=parent&&nodes.get(parent);
      if(!from)continue;
      const mid=(from.y+ref.y)/2,
        line=doc.createElementNS("http://www.w3.org/2000/svg","path");
      line.setAttribute("d","M "+from.x+" "+from.y+" V "+mid+" H "+ref.x+" V "+ref.y);
      line.dataset.earned=String(ref.row.rank>0);
      line.dataset.available=String(from.row.rank>0);
      line.dataset.edge=from.row.key+"-"+ref.row.key;
      edges.append(line);
    }
    selectDetail();resetView();
  }
  function selectDetail(){
    const group=refs[active];
    if(!group?.size)return;
    const row=(selected[active]&&group.get(selected[active]!))||group.values().next().value;
    if(!row)return;
    selected[active]=row.row.key;
    const {row:meta,train}=row;
    for(const ref of group.values())
      ref.inspect.setAttribute("aria-pressed",String(ref===row));
    const art=e(doc,"div","cp-atlas-detail-glyph");
    art.innerHTML=glyph(meta.key,"talent");
    const eyebrow=e(doc,"small","cp-atlas-brow",parts[active].name+" · "+meta.branch);
    const title=e(doc,"h3","",meta.name);
    const rank=e(doc,"p","cp-atlas-detail-rank",meta.rank+" / "+meta.max+" 级 · "+nodeStates[meta.state]);
    const effect=e(doc,"p","cp-atlas-effect",(meta.max>1?"每级：":"")+meta.effect);
    const scope=e(doc,"small","cp-atlas-guide",parts[active].guide);
    const state=meta.state==="learned"?(isPreview?"开发档已满级，新局实生效；不扣星尘。":"已经满级。"):
      meta.state==="locked"?"先获得「"+meta.previous+"」1级。":meta.state==="unfunded"?"下一等级需 "+meta.fee+" 星尘，余额不足。":
      "下一等级 "+meta.fee+" 星尘；仅新开局生效。";
    const detailState=e(doc,"p","cp-atlas-state",state);detailState.dataset.state=meta.state;
    train.textContent=meta.state==="learned"?"已满级":meta.state==="locked"?"未解锁":
      meta.state==="unfunded"?"星尘不足":"升级至 "+(meta.rank+1)+" 级 · "+meta.fee+" 星尘";
    detail.replaceChildren(eyebrow,art,title,rank,effect,scope,detailState,train);
  }

  viewport.addEventListener("pointerdown",ev=>{
    if(ev.button!==0||(ev.target instanceof Element&&ev.target.closest("button")))return;
    drag={id:ev.pointerId,px:ev.clientX,py:ev.clientY,ox:offsetX,oy:offsetY};userPosition=true;
    viewport.setPointerCapture(ev.pointerId);viewport.dataset.dragging="true";
  });
  viewport.addEventListener("pointermove",ev=>{
    if(drag?.id!==ev.pointerId)return;
    offsetX=drag.ox+ev.clientX-drag.px;offsetY=drag.oy+ev.clientY-drag.py;transform();
  });
  const stop=(ev:PointerEvent)=>{if(drag?.id===ev.pointerId){drag=undefined;delete viewport.dataset.dragging;}};
  viewport.addEventListener("pointerup",stop);viewport.addEventListener("pointercancel",stop);
  viewport.addEventListener("lostpointercapture",stop);
  viewport.addEventListener("wheel",ev=>{
    if(!ev.deltaY||!viewport.clientWidth||ev.ctrlKey)return;
    ev.preventDefault();
    const rect=viewport.getBoundingClientRect();zoom(ev.deltaY<0?1.10:1/1.10,ev.clientX-rect.left,ev.clientY-rect.top);
  },{passive:false});
  viewport.addEventListener("keydown",ev=>{
    if(ev.target!==viewport)return;
    const step=ev.shiftKey?90:38;
    const move={ArrowLeft:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step],ArrowRight:[-step,0]}[ev.key];
    if(move){ev.preventDefault();userPosition=true;offsetX+=move[0];offsetY+=move[1];transform();}
    else if(ev.key==="+"||ev.key==="="||ev.key==="-"){ev.preventDefault();zoom(ev.key==="-"?1/1.13:1.13);}
    else if(ev.key==="Home"){ev.preventDefault();resetView();}
  });
  if(typeof ResizeObserver==="function")new ResizeObserver(()=>userPosition?transform():resetView()).observe(viewport);
  host.addEventListener("toggle",()=>{if(host.open&&!userPosition)resetView();});
  return {paint(rows:TrackRows,preview:boolean){
    const priorFocus=doc.activeElement instanceof HTMLElement?doc.activeElement.id:"";
    isPreview=preview;
    for(const key of tracks){
      const list=lists[key],map=new Map<ChapterForestTalent,NodeRef>(),branchRows={主干:0,左支:2,右支:2};
      // The preexisting real buttons are moved into the side panel; their guarded handlers are not recreated.
      for(const [i,row] of rows[key].entries()){
        const li=list.children[i] as HTMLElement|undefined,train=li?.querySelector<HTMLButtonElement>("button");
        if(!li||!train)continue;
        li.dataset.node=row.key;li.dataset.state=row.state;li.dataset.invested=String(row.rank>0);
        const x=xs[row.branch],y=47+branchRows[row.branch]++*82;
        li.style.setProperty("--cp-node-x",x+"px");li.style.setProperty("--cp-node-y",y+"px");
        const inspect=btn(row.name,()=>{selected[key]=row.key;selectDetail();},"cp-node-"+row.key);
        inspect.className="cp-atlas-node-hit";
        inspect.replaceChildren();
        inspect.setAttribute("aria-label",row.name+"，"+row.rank+"/"+row.max+" 级，"+nodeStates[row.state]);
        const mark=e(doc,"span","cp-atlas-node-icon");mark.innerHTML=glyph(row.key,"talent");
        inspect.append(mark,e(doc,"span","cp-atlas-node-label",row.name),e(doc,"span","cp-atlas-node-rank",row.rank+"/"+row.max));
        train.classList.add("cp-atlas-train");li.replaceChildren(inspect);map.set(row.key,{row,item:li,train,inspect,x,y});
      }
      refs[key]=map;
    }
    const hadPosition=userPosition,oldScale=scale,oldX=offsetX,oldY=offsetY;
    show(active);
    if(hadPosition){userPosition=true;scale=oldScale;offsetX=oldX;offsetY=oldY;transform();}
    const restore=priorFocus&&doc.getElementById(priorFocus);
    if(restore instanceof HTMLElement&&host.contains(restore)&&!(restore instanceof HTMLButtonElement&&restore.disabled))
      restore.focus({preventScroll:true});
  }};
}
