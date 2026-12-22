import "./campaignNavigation.css";
import "./observatory05.css";
import {artUrl} from "../data/visuals";

const pages={home:"星夜少女弹幕录",maps:"地图与模式",heroes:"选择出战角色",roster:"角色",talents:"星轨天赋",atlas:"图鉴",records:"远征记录",settings:"设置与帮助"} as const;
export type CampaignPage=keyof typeof pages;
export type CampaignMenuAdapter={
  panels:Partial<Record<Exclude<CampaignPage,"home">,HTMLElement>>;
  canContinue:()=>boolean;
  nativeContinue?:HTMLButtonElement;
  homeExtras?:HTMLElement;
  continueRun:(event:MouseEvent)=>void;
  chooseHero:()=>boolean;
  toggleAudio?: (event:MouseEvent)=>void;
  backdrop?:string;
  heroine?:()=>{src:string;name:string}|undefined;
  showcase?:readonly {id:string;name:string;src:string}[];
  onEnter?:(page:CampaignPage)=>void;
  onLeave?:(page:CampaignPage)=>void;
  openAtlasEntry?:(id:string)=>void;
};
export function mountCampaignNavigation(host:HTMLElement,adapter:CampaignMenuAdapter){
  const doc=host.ownerDocument;
  const make=<K extends keyof HTMLElementTagNameMap>(name:K,label?:string)=>{
    const el=doc.createElement(name);if(label)el.textContent=label;return el;
  };
  const frame=make("section");frame.className="campaign-navigation";
  const header=make("header"), title=make("h1",pages.home);
  title.tabIndex=-1;header.append(title);
  const sections=make("div");sections.className="campaign-nav-pages";
  const home=make("section"),portrait=make("img");home.className="campaign-home";
  portrait.className="campaign-portrait";portrait.hidden=true;
  const art="url("+JSON.stringify(adapter.backdrop??artUrl("ui.world")??"")+")";
  frame.style.backgroundImage="linear-gradient(#101e46a8,#101e46d6),"+art;
  home.style.backgroundImage="linear-gradient(90deg,#1227489e,transparent 60%),"+art;
  const rail=make("nav");rail.className="campaign-home-rail";rail.setAttribute("aria-label","营地导航");
  const controls=make("div");controls.className="campaign-primary-actions";
  const utility=make("div");utility.className="campaign-utilities";
  const showcase=make("label","主页看板");showcase.className="campaign-showcase";
  const picker=make("select");
  showcase.append(picker);
  for(const person of adapter.showcase??[]){const option=make("option",person.name);option.value=person.id;picker.append(option);}
  showcase.hidden=!picker.options.length;picker.addEventListener("change",()=>sync());
  const footer=make("footer","星轨远征");
  const button=(label:string,onClick:(event:MouseEvent)=>void)=>{
    const b=make("button",label);b.type="button";b.addEventListener("click",onClick);return b;
  };
  const back=button("返回",()=>goBack());back.hidden=true;utility.append(back);
  const audio=adapter.toggleAudio;if(audio)utility.append(button("音量",audio));
  const screen=button("全屏",()=>{void (doc.fullscreenElement?doc.exitFullscreen?.():host.requestFullscreen?.())?.catch(()=>{});});
  if(doc.fullscreenEnabled)utility.append(screen);
  if(adapter.panels.settings)utility.append(button("设置",e=>open("settings",e.currentTarget as HTMLElement)));
  header.append(utility);
  const stack:{page:CampaignPage;focus?:HTMLElement}[]=[];
  let current:CampaignPage="home";
  const containers:Partial<Record<CampaignPage,HTMLElement>>={home};
  let nextHero:HTMLButtonElement|undefined;
  function sync(){
    if(nextHero)nextHero.disabled=!adapter.chooseHero();
    if(!adapter.nativeContinue)resume.disabled=!adapter.canContinue();
    const person=adapter.showcase?.find(item=>item.id===picker.value)??adapter.heroine?.();
    portrait.hidden=!person;
    if(person){if(portrait.getAttribute("src")!==person.src)portrait.src=person.src;portrait.alt=person.name;}
  }
  function show(page:CampaignPage,focus?:HTMLElement){
    if(!containers[page])return;
    if(page!==current)adapter.onLeave?.(current);
    current=page;
    for(const [id,panel] of Object.entries(containers))panel.hidden=id!==page;
    title.textContent=pages[page];back.hidden=stack.length===0;
    sync();
    adapter.onEnter?.(page);
    (focus&&focus.isConnected&&!focus.closest("[hidden],:disabled,[inert]")?focus:title).focus({preventScroll:true});
  }
  function open(page:CampaignPage,focus?:HTMLElement){
    if(page===current||!containers[page])return;
    stack.push({page:current,focus});show(page);
  }
  function goBack(){
    const previous=stack.pop();
    if(previous)show(previous.page,previous.focus);
  }
  const resume=adapter.nativeContinue??button("继续游戏",adapter.continueRun);
  controls.append(button("开始冒险",e=>open("maps",e.currentTarget as HTMLElement)),resume);
  for(const page of ["roster","talents","atlas","records","settings"] as const)
    if(adapter.panels[page])rail.append(button(pages[page],e=>open(page,e.currentTarget as HTMLElement)));
  home.append(rail,portrait,showcase,controls);
  if(adapter.homeExtras){adapter.homeExtras.classList.add("campaign-home-restore");home.append(adapter.homeExtras);}
  home.append(footer);sections.append(home);
  for(const [page,panel] of Object.entries(adapter.panels)){
    if(!panel)continue;
    const view=make("section");view.className="campaign-content";view.dataset.page=page;
    view.append(panel);containers[page as CampaignPage]=view;sections.append(view);
    if(page==="maps"){
      nextHero=button("选择角色",e=>{
        if(adapter.chooseHero())open("heroes",e.currentTarget as HTMLElement);
      });
      view.append(nextHero);
    }
  }
  frame.append(header,sections);
  const escape=(e:KeyboardEvent)=>{
    if(e.key!=="Escape"||e.defaultPrevented||e.isComposing||e.repeat||!stack.length||
        (e.target as Element|null)?.closest?.("input,select,textarea,[contenteditable],dialog,[role=dialog]"))return;
    e.preventDefault();goBack();
  };
  frame.addEventListener("keydown",escape);
  host.append(frame);sync();
  for(const [id,panel] of Object.entries(containers))panel.hidden=id!=="home";
  return {sync,open,goBack,openAtlas(id:string,focus?:HTMLElement){
    open("atlas",focus);if(current==="atlas")adapter.openAtlasEntry?.(id);
  },home(){stack.length=0;show("home");},destroy(){adapter.onLeave?.(current);frame.remove();}};
}
