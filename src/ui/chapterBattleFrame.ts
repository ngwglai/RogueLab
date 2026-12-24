import {figure05} from "../data/art05";
import type {Run} from "../core/types";
import {ENEMIES,LIMITS,xpNeeded} from "../data/content";
import {mapDefinition} from "../data/maps";
import {forestCharacter} from "../data/characters";
import {artUrl,EXPERIMENTAL_VISUALS} from "../data/visuals";
import {completeChapterEdition} from "../core/chapterEdition";
import {resourceUrl} from "../services/resourceUrl";
import {castleBellStatusText} from "../core/castleBells";
import {waveRemaining} from "../core/waves";
import {chapterBattleView,type ChapterViewSize,type ClientBounds} from "../input/chapterBattleView";
import "./chapterBattleFrame.css";

/** HUD-only square headshots; full-height portraits and battle sprites use their own registries. */
export function chapterBattlePortrait(role:Run["character"]){
  const square=completeChapterEdition()?figure05(role,"-face")??EXPERIMENTAL_VISUALS["avatar."+role]:undefined;
  return square?{path:resourceUrl("assets/"+square),square:true}:{
    path:artUrl("forest.portrait."+role)||artUrl("portrait."+role),square:false,
  };
}

export type BattleHudState={run:Run;playing:boolean;shop:boolean;canPause:boolean;notice?:string};
type FrameOptions={
  play:HTMLElement; skills:HTMLElement; joy:HTMLElement;
  touch:()=>boolean; resize:(view:ChapterViewSize)=>void; interrupt:()=>void;
  pause:(e:MouseEvent)=>void; build:(e:MouseEvent)=>void; shop:HTMLButtonElement;
};
function tag<K extends keyof HTMLElementTagNameMap>(d:Document,k:K,cl:string,text?:string){
  const n=d.createElement(k);if(cl)n.className=cl;if(text!==undefined)n.textContent=text;return n;
}
const number=(v:number)=>Math.ceil(Math.max(0,v));
function button(d:Document, cl:string,label:string,icon:string){
  const b=tag(d,"button",cl,icon);b.type="button";b.title=label;b.setAttribute("aria-label",label);return b;
}
function meter(d:Document,kind:string,label:string){
  const node=tag(d,"span","battle-meter battle-meter--"+kind), fill=tag(d,"i","");
  node.setAttribute("role","meter");node.setAttribute("aria-label",label);
  node.append(fill);
  return {node,set(value:number,max:number){
    const pct=max>0?Math.max(0,Math.min(100,value/max*100)):0;
    const valueText=Math.round(pct)+"%";
    if(node.getAttribute("aria-valuenow")!==valueText.slice(0,-1)){
      node.setAttribute("aria-valuemin","0");node.setAttribute("aria-valuemax","100");
      node.setAttribute("aria-valuenow",valueText.slice(0,-1));fill.style.width=valueText;
    }
  }};
}
function update(n:HTMLElement,next:string){if(n.textContent!==next)n.textContent=next;}
type SafariDocument=Document&{webkitFullscreenElement?:Element|null;webkitExitFullscreen?:()=>void|Promise<void>};
type SafariRoot=HTMLElement&{webkitRequestFullscreen?:()=>void|Promise<void>};

/** Full viewport is presentation only. The scene and save/merchant owners stay authoritative. */
export function mountChapterBattleFrame(o:FrameOptions){
  const doc=o.play.ownerDocument,win=doc.defaultView!,root=doc.documentElement;
  const nav=tag(doc,"div","battle-frame-controls"),status=tag(doc,"div","battle-frame-status");
  const pilot=tag(doc,"div","battle-pilot"),avatar=tag(doc,"div","battle-avatar"),portrait=tag(doc,"img","battle-portrait");
  portrait.alt="";
  const pilotStats=tag(doc,"div","battle-pilot-stats"), title=tag(doc,"span","battle-pilot-name");
  const health=tag(doc,"div","battle-health-label"),hp=meter(doc,"health","生命"),
    shield=meter(doc,"shield","护盾"),xp=meter(doc,"xp","本级经验");
  pilotStats.append(title,hp.node,shield.node,xp.node);avatar.append(portrait);pilot.append(avatar,pilotStats);hp.node.append(health);
  const objective=tag(doc,"div","battle-objective"),round=tag(doc,"span","battle-round");
  const bossBars=tag(doc,"div","battle-bosses");objective.append(round,bossBars);
  const resources=tag(doc,"div","battle-resources");
  const gold=tag(doc,"span","battle-resource battle-gold"),kills=tag(doc,"span","battle-resource battle-kills");
  const counters=tag(doc,"div","battle-counters");counters.append(gold,kills);
  const full=button(doc,"battle-icon battle-full","切换全屏","⛶");
  full.dataset.battleAction="fullscreen";
  const pause=button(doc,"battle-icon battle-open-pause","暂停","Ⅱ");
  pause.dataset.battleAction="pause";
  pause.onclick=o.pause;
  resources.append(counters,full,pause);
  const stores=tag(doc,"div","battle-stores");
  const shop=button(doc,"battle-store","星铺","星铺"),build=button(doc,"battle-store","查看本局构筑","构筑");
  shop.dataset.battleAction="shop";build.dataset.battleAction="build";
  shop.onclick=()=>o.shop.click();build.onclick=o.build;stores.append(shop,build);
  const effects=tag(doc,"div","battle-effects");
  const announcement=tag(doc,"div","battle-announcement");
  announcement.setAttribute("role","status");
  const mapCanvas=tag(doc,"canvas","battle-minimap");
  mapCanvas.width=152;mapCanvas.height=152;mapCanvas.setAttribute("aria-label","小地图：玩家与在场首领");
  for(const n of [pilot,objective,resources,stores,effects,mapCanvas,o.skills,o.joy])n.dataset.battleReserve="";
  status.append(pilot,objective,resources,effects,mapCanvas,announcement);
  nav.append(stores);o.play.append(status,nav);
  // CSS safety insets are measured once per geometry change, not in the render loop.
  const insetProbe=tag(doc,"div","battle-inset-probe");
  o.play.append(insetProbe);
  const minimap=mapCanvas.getContext("2d");
  const bosses=new Map<number,{row:HTMLElement;label:HTMLElement;life:ReturnType<typeof meter>}>();
  let bounds:ClientBounds|undefined,singular="",active=false,raf=0,lastRole="",lastNotice="",lastGameNotice="";
  let noticeTimer=0;
  function localNotice(value:string,pin=false){
    if(lastNotice===value)return;
    lastNotice=value;
    update(announcement,value);announcement.hidden=!value;win.clearTimeout(noticeTimer);
    if(value&&!pin)noticeTimer=win.setTimeout(()=>{announcement.hidden=true;lastNotice="";},4200);
  }
  function fit(){
    if(!active)return;
    const v=win.visualViewport;
    const width=Math.round(v?.width??win.innerWidth),height=Math.round(v?.height??win.innerHeight);
    const left=Math.round(v?.offsetLeft??0),top=Math.round(v?.offsetTop??0);
    const view=chapterBattleView(width,height,o.touch());
    if(!view)return;
    const computed=win.getComputedStyle(insetProbe);
    const n=(v:string)=>Number.parseFloat(v)||0;
    bounds={left,top,width,height,safeTop:n(computed.paddingTop),safeRight:n(computed.paddingRight),
      safeBottom:n(computed.paddingBottom),safeLeft:n(computed.paddingLeft)};
    const key=[left,top,width,height,view.zoom,bounds.safeTop,bounds.safeRight,bounds.safeBottom,bounds.safeLeft].join(":");
    if(key===singular)return;singular=key;
    o.interrupt();
    for(const [k,value] of Object.entries({left,top,width,height}))o.play.style.setProperty("--battle-"+k,value+"px");
    o.play.toggleAttribute("data-battle-touch",o.touch());
    o.play.toggleAttribute("data-battle-narrow",width<560);
    o.play.toggleAttribute("data-battle-short",height<480);
    o.resize(view);
  }
  function schedule(){
    if(!active||raf)return;
    raf=win.requestAnimationFrame(()=>{raf=0;fit();});
  }
  function currentFullscreen(){
    return doc.fullscreenElement??(doc as SafariDocument).webkitFullscreenElement;
  }
  const fullLabel=()=>{
    const label=currentFullscreen()?"退出全屏":"进入全屏";
    full.setAttribute("aria-pressed",String(!!currentFullscreen()));
    full.title=label;full.setAttribute("aria-label",label);schedule();
  };
  async function fullscreen(){
    try{
      o.interrupt();
      if(currentFullscreen()){
        if(doc.exitFullscreen)await doc.exitFullscreen();
        else await (doc as SafariDocument).webkitExitFullscreen?.();
      }else if(root.requestFullscreen)await root.requestFullscreen();
      else if((root as SafariRoot).webkitRequestFullscreen)await (root as SafariRoot).webkitRequestFullscreen?.();
      else localNotice("此浏览器不支持网页全屏，可使用浏览器自带的全屏功能。");
    }catch{localNotice("未能切换全屏。可使用浏览器自带的全屏功能。");}
    finally{fullLabel();}
  }
  full.onclick=()=>{void fullscreen();};
  function show(visible:boolean){
    active=visible;singular="";
    if(visible){
      root.classList.add("chapter-battle-running");
      o.play.dataset.battleViewport="";
      localNotice("");lastGameNotice="";
      fit();schedule();fullLabel();
    }else{
      root.classList.remove("chapter-battle-running");
      for(const key of ["battleViewport","battleTouch","battleNarrow","battleShort","battleModal"] as const)
        delete o.play.dataset[key];
      for(const k of ["left","top","width","height"])o.play.style.removeProperty("--battle-"+k);
      localNotice("");lastGameNotice="";bounds=undefined;
      for(const b of bosses.values())b.row.remove();
      bosses.clear();lastRole="";
      if(raf)win.cancelAnimationFrame(raf);raf=0;
    }
  }
  function paint(state:BattleHudState){
    if(!active)return;
    const s=state.run,p=s.player,role=forestCharacter(s.character);
    if(lastRole!==s.character){
      lastRole=s.character;
      const {path,square}=chapterBattlePortrait(s.character);
      portrait.toggleAttribute("data-square-avatar",square);
      if(path)portrait.src=path;
      else portrait.removeAttribute("src");
      portrait.hidden=!path;
    }
    update(title,(role?.name??s.character)+" · Lv."+p.level);
    hp.set(p.hp,p.maxHp);update(health,number(p.hp)+" / "+number(p.maxHp));
    shield.node.hidden=p.shield<=0;shield.set(p.shield,p.maxHp);
    shield.node.title="护盾 "+number(p.shield);xp.set(p.xp,xpNeeded(p.level));
    const remain=Math.ceil(Math.max(0,s.wave?waveRemaining(s):0));
    const m=String(Math.floor(remain/60)),sec=String(remain%60).padStart(2,"0");
    update(round,(s.wave?.status==="resting"?"整备":"第 "+(s.wave?.number??1)+" 波")+" · "+m+":"+sec);
    round.title=s.environment?mapDefinition(s.environment.mapId).name:"";
    update(gold,"◈ "+(s.journey?.gold??0));gold.setAttribute("aria-label","金币 "+(s.journey?.gold??0));
    update(kills,"✦ "+s.stats.kills);kills.setAttribute("aria-label","击杀 "+s.stats.kills);
    pause.disabled=!state.canPause;shop.disabled=o.shop.disabled||!state.playing;build.disabled=!state.playing;
    const alive=new Set<number>();
    for(const e of s.enemies){
      if(e.hp<=0||e.bossOrdinal===undefined)continue;
      alive.add(e.id);
      let b=bosses.get(e.id);
      if(!b){const row=tag(doc,"div","battle-boss"),label=tag(doc,"span",""),life=meter(doc,"boss","首领生命");
        row.dataset.bossId=String(e.id);life.node.append(label);row.append(life.node);bossBars.append(row);
        b={row,label,life};bosses.set(e.id,b);}
      const name=ENEMIES[e.kind].name;update(b.label,name);b.life.node.setAttribute("aria-label",name+" 生命");
      b.life.set(e.hp,e.maxHp);
    }
    for(const [id,b] of bosses)if(!alive.has(id)){b.row.remove();bosses.delete(id);}
    const castleClock=castleBellStatusText(s);
    const statusTokens=[castleClock?.split(" · ").slice(0,2).join(" "),p.shield>0?"护盾":"",p.invincible>.05?"无敌":"",p.dash>.01?"闪避":"",s.player.hp/s.player.maxHp<=.25?"危险生命":""].filter(Boolean);
    update(effects,statusTokens.join(" · "));effects.hidden=!statusTokens.length;
    const c=minimap;
    if(c){
      c.clearRect(0,0,152,152);c.fillStyle="#0e1a38c7";c.fillRect(0,0,152,152);
      c.strokeStyle="#b0bfe284";c.strokeRect(12,12,128,128);c.fillStyle="#d8f7ff";
      const mark=(x:number,y:number,r:number)=>{c.beginPath();c.arc(12+x/LIMITS.world*128,12+y/LIMITS.world*128,r,0,Math.PI*2);c.fill();};
      mark(p.x,p.y,5);c.fillStyle="#ff9ba9";
      for(const e of s.enemies)if(alive.has(e.id))mark(e.x,e.y,6);
    }
    const n=state.notice??"";
    if(n&&n!==lastGameNotice){lastGameNotice=n;if(!n.startsWith("从已认领"))localNotice(n);}
  }
  win.addEventListener("resize",schedule);win.addEventListener("orientationchange",schedule);
  win.visualViewport?.addEventListener("resize",schedule);win.visualViewport?.addEventListener("scroll",schedule);
  doc.addEventListener("fullscreenchange",fullLabel);doc.addEventListener("webkitfullscreenchange",fullLabel);
  return {show,paint,fit,schedule,fullscreen,notice:localNotice,bounds:()=>bounds,
    destroy(){show(false);win.clearTimeout(noticeTimer);
      win.removeEventListener("resize",schedule);win.removeEventListener("orientationchange",schedule);
      win.visualViewport?.removeEventListener("resize",schedule);win.visualViewport?.removeEventListener("scroll",schedule);
      doc.removeEventListener("fullscreenchange",fullLabel);doc.removeEventListener("webkitfullscreenchange",fullLabel);
      status.remove();nav.remove();insetProbe.remove();}};
}
