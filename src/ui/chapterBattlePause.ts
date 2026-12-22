import type {Run} from "../core/types";
import {growthStats} from "../core/forestGrowth";
import {FOREST_CARDS,FOREST_WEAPONS,type UniversalWeaponId} from "../data/cards/starlight";
import {forestSkill} from "../data/forestSkills";
import {chapterKeyLabel,type ChapterKeyBindings} from "../input/chapterDesktopKeys";

type Page="menu"|"stats"|"build"|"atlas"|"settings"|"help"|"abandon";
type Options={
  play:HTMLElement;
  run:()=>Run|undefined;
  bindings:()=>ChapterKeyBindings|undefined;
  busy:()=>boolean;
  save:HTMLButtonElement;
  home:HTMLButtonElement;
  /** The save owner must supply its real confirmed action. This UI never fabricates it. */
  abandonButton?:()=>HTMLButtonElement|undefined;
  onResume:(e?:Event)=>void;
  onAbandon:()=>void;
  settings:()=>HTMLElement[];
  fallbackFocus:()=>HTMLElement|null;
  notice:()=>string;
  fullscreen:()=>Promise<void>;
  atlas?:(host:HTMLElement)=>void|(()=>void);
};
const names:Record<Page,string>={
  menu:"远征暂停",stats:"角色属性",build:"本局构筑",atlas:"星夜图鉴",settings:"设置",help:"操作说明",abandon:"放弃未保存进度",
};
const visibleFocusable='button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]';
const amount=(n:number)=>Number.isFinite(n)?String(Math.round(n*10)/10):"—";

export function mountChapterBattlePause(o:Options){
  const d=o.play.ownerDocument;
  const div=(className:string)=>{const n=d.createElement("div");n.className=className;return n;};
  const root=div("battle-pause");root.id="chapter-battle-pause";root.hidden=true;root.setAttribute("role","dialog");
  root.setAttribute("aria-labelledby","chapter-battle-pause-title");
  const sheet=div("battle-pause-sheet");sheet.tabIndex=-1;
  const bar=div("battle-pause-head"), title=d.createElement("h2");
  title.id="chapter-battle-pause-title";bar.append(title);
  const content=div("battle-pause-body");
  const info=d.createElement("p");info.className="battle-pause-info";info.setAttribute("role","status");
  const say=(label:string)=>{if(info.textContent!==label)info.textContent=label;};
  sheet.append(bar,content,info);root.append(sheet);o.play.append(root);
  let active=false,page:Page="menu",openFrom:HTMLElement|null=null,subFrom:HTMLElement|null=null;
  let stopAtlas:(()=>void)|undefined;
  let previousNotice="";
  let modalInert=new Map<HTMLElement,boolean>();
  const borrowed:{node:HTMLElement;placeholder:Comment;previous:boolean;hidden:boolean}[]=[];
  const menuButtons=new Map<string,HTMLButtonElement>();
  const makeButton=(code:string,label:string,fn:(e:MouseEvent)=>void,cls="")=>{
    const b=d.createElement("button");b.type="button";b.dataset.battlePauseAction=code;
    b.className=cls;b.textContent=label;b.onclick=fn;return b;
  };
  const p=(s:string)=>{const n=d.createElement("p");n.textContent=s;return n;};
  const pageData=(rows:[string,string][])=>{
    const dl=d.createElement("dl");
    for(const [name,value] of rows){const dt=d.createElement("dt"),dd=d.createElement("dd");dt.textContent=name;dd.textContent=value;dl.append(dt,dd);}
    content.append(dl);
  };
  function borrow(node:HTMLElement,show=false){
    if(node===root||node.contains(root)||root.contains(node)||!node.parentNode)return;
    const placeholder=d.createComment("battle control location");
    const previous=node.inert,hidden=node.hidden;
    node.before(placeholder);node.inert=false;node.dataset.battleSettingBorrowed="";
    if(show)node.hidden=false;
    borrowed.push({node,placeholder,previous,hidden});content.append(node);
  }
  function restoreSettings(){
    for(const {node,placeholder,previous,hidden} of borrowed){
      node.inert=previous;node.hidden=hidden;delete node.dataset.battleSettingBorrowed;placeholder.replaceWith(node);
    }
    borrowed.length=0;
  }
  function closePage(){
    if(stopAtlas){stopAtlas();stopAtlas=undefined;}
    restoreSettings();
  }
  function focus(n:HTMLElement|undefined|null){n?.focus({preventScroll:true});}
  function tabStops(){
    return Array.from(root.querySelectorAll<HTMLElement>(visibleFocusable))
      .filter(e=>e.getClientRects().length>0&&!e.closest("[inert], [hidden]"));
  }
  function draw(next:Page){
    closePage();page=next;
    const nativeAbandon=o.abandonButton?.();
    title.textContent=next==="abandon"&&nativeAbandon?"放弃本局":names[page];
    say("");previousNotice=o.notice();
    content.replaceChildren();bar.querySelector("button")?.remove();menuButtons.clear();
    sheet.scrollTop=0;
    if(next!=="menu"){
      const back=makeButton("back","返回暂停",()=>goBack());bar.append(back);
    }
    const run=o.run();
    if(next==="menu"){
      const menu=div("battle-pause-menu");
      const add=(id:string,label:string,fn:(e:MouseEvent)=>void,css="")=>{const b=makeButton(id,label,fn,css);menuButtons.set(id,b);menu.append(b);};
      const sub=(next:Page)=>(e:MouseEvent)=>go(next,e.currentTarget as HTMLElement);
      add("resume","继续战斗",e=>{if(!o.busy())o.onResume(e);},"battle-primary");
      add("stats","角色属性",sub("stats"));add("build","本局构筑",sub("build"));
      add("atlas","图鉴",sub("atlas"));add("settings","设置",sub("settings"));
      add("help","操作说明",sub("help"));
      add("save","保存",()=>{if(!o.busy()&&!o.save.disabled)o.save.click();});
      add("home","保存并回营",()=>{if(!o.busy()&&!o.home.disabled)o.home.click();});
      add("abandon",nativeAbandon?"放弃本局":"放弃未保存进度",sub("abandon"),"battle-alert");
      content.append(menu);
    }else if(next==="stats"&&run){
      const u=run.player,n=growthStats(run);
      pageData([["生命",amount(u.hp)+" / "+amount(u.maxHp)],["护盾",amount(u.shield)],["等级",String(u.level)],
        ["无相之力",amount(n?.power??u.attack)],["移动速度",amount(n?.speed??u.speed)],
        ["生命回复",amount(n?.regen??u.regen)],["暴击率",amount((n?.critChance??u.crit)*100)+"%"],
        ["减伤",amount((n?.reduction??0)*100)+"%"],["金币",String(run.journey?.gold??0)],
        ["击杀",String(run.stats.kills)]]);
    }else if(next==="build"&&run){
      const skills:[string,string][]=[0,1,2].map(i=>{const q=forestSkill(run,i);return ["QER"[i],q?q.name+" · "+q.level+"级":"—"];});
      const cards=Object.entries(run.player.upgrades).map(([k,v])=>[FOREST_CARDS.get(k)?.name??k,String(v)] as [string,string]);
      const stores=Object.entries(run.journey?.growth?.universals??{}).map(([k,v])=>[FOREST_WEAPONS[k as UniversalWeaponId]?.name??k,v.tier+"阶"+(v.enabled?"":" · 未装备")] as [string,string]);
      pageData([...skills,...stores,...cards]);if(!cards.length&&!stores.length)content.append(p("本局还未取得卡牌或通用武器。"));
    }else if(next==="atlas"){
      const close=o.atlas?.(content);stopAtlas=typeof close==="function"?close:undefined;
      if(!o.atlas)content.append(p("营地可查阅完整图鉴。此页面不会改变对局。"));
    }else if(next==="settings"){
      content.append(makeButton("fullscreen","切换全屏",()=>{void o.fullscreen();}));
      for(const node of new Set(o.settings()))borrow(node);
    }else if(next==="help"){
      const keys=o.bindings();
      const use=(key:keyof ChapterKeyBindings,fallback:string)=>keys?chapterKeyLabel(keys[key]):fallback;
      pageData([["移动",[use("up","W"),use("left","A"),use("down","S"),use("right","D")].join(" / ")],
        ["技能",[use("q","Q"),use("e","E"),use("r","R")].join(" / ")],["闪避",use("dash","空格")],
        ["星铺",use("shop","B")],["暂停",use("pause","Esc")]]);
      content.append(p("键鼠：按设定直接施法或松手施法；预瞄时右键取消。"),
        p("触控：摇杆控制移动；点击技能自动瞄准，拖动预瞄，放手释放。拖进取消区后放手不会消耗技能。"));
    }else if(next==="abandon"&&nativeAbandon){
      content.append(p("放弃后无法继续本局，也不会产生额外奖励。此前保存的历史记录保持原样。"));
      borrow(nativeAbandon,true);
    }else if(next==="abandon"){
      content.append(p("回到营地，不写入本次未保存的战斗进度。已经成功保存的局面、记录和奖励会保留；这不会作废已经保存的对局。"),
        makeButton("discard-confirm","确认回营，不保存",()=>{if(!o.busy())o.onAbandon();},"battle-alert"));
    }
    sync();
  }
  function go(next:Page,from?:HTMLElement|null){
    if(!active||o.busy())return;
    subFrom=from??d.activeElement as HTMLElement|null;draw(next);
    focus(bar.querySelector<HTMLButtonElement>("button")??sheet);
  }
  function goBack(){
    if(page==="menu")return;
    const last=subFrom?.dataset.battlePauseAction;
    subFrom=null;draw("menu");focus(last?menuButtons.get(last):menuButtons.get("resume"));
  }
  function sync(){
    if(!active)return;
    const busy=o.busy();
    for(const [key,b] of menuButtons)
      b.disabled=busy||key==="save"&&o.save.disabled||key==="home"&&o.home.disabled;
    const confirm=content.querySelector<HTMLButtonElement>('[data-battle-pause-action="discard-confirm"]');
    if(confirm)confirm.disabled=busy;
    const notice=o.notice();
    if(notice!==previousNotice){previousNotice=notice;say(notice);}
  }
  function open(initial:Page="menu",from?:HTMLElement|null){
    if(!active){
      openFrom=from??d.activeElement as HTMLElement|null;active=true;root.hidden=false;
      root.setAttribute("aria-modal","true");o.play.dataset.battleModal="pause";
      modalInert=new Map();
      for(const n of Array.from(o.play.children))if(n!==root&&n instanceof HTMLElement){modalInert.set(n,n.inert);n.inert=true;}
      draw("menu");
    }
    if(initial!=="menu")go(initial,from);
    else focus(menuButtons.get("resume"));
  }
  function close(restore=true){
    if(!active)return;
    active=false;page="menu";closePage();root.hidden=true;root.removeAttribute("aria-modal");
    delete o.play.dataset.battleModal;
    for(const [n,value] of modalInert){n.inert=value;}
    modalInert.clear();
    const el=openFrom;openFrom=null;subFrom=null;
    if(restore){
      const surface=o.play.querySelector("canvas");
      if(surface){surface.tabIndex=-1;focus(surface);}
      else focus(el&&el!==d.body&&el.isConnected&&el.getClientRects().length>0?el:o.fallbackFocus());
    }
  }
  function keys(e:KeyboardEvent){
    if(!active||e.defaultPrevented||e.isComposing)return;
    const edit=(e.target as Element|null)?.closest?.("input,select,textarea,[contenteditable]");
    if(e.code==="Escape"||e.code===o.bindings()?.pause&&!edit&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(page!=="menu")goBack();
      else if(!o.busy())o.onResume(e);
      return;
    }
    if(e.key!=="Tab")return;
    const order=tabStops(),first=order[0],last=order.at(-1);
    if(!first){e.preventDefault();focus(sheet);return;}
    const a=d.activeElement;
    if(e.shiftKey&&(a===first||a===sheet||!root.contains(a))){e.preventDefault();focus(last);}
    else if(!e.shiftKey&&(a===last||!root.contains(a))){e.preventDefault();focus(first);}
  }
  const focusFence=(e:FocusEvent)=>{if(active&&!root.contains(e.target as Node))focus(tabStops()[0]??sheet);};
  d.addEventListener("keydown",keys,true);d.addEventListener("focusin",focusFence);
  return {open,close,sync,isOpen:()=>active,
    destroy(){close(false);d.removeEventListener("keydown",keys,true);d.removeEventListener("focusin",focusFence);root.remove();}};
}
