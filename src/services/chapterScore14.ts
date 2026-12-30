import {toyRelease} from "../toy/context";
import type {ChapterId} from "../core/chapterRules";
import type {Run} from "../core/types";
import type {CampaignPage} from "../ui/campaignNavigation";
import {MAP_PLAYLISTS,MUSIC_GAINS,type MusicTrackId} from "../data/audio";
import {resourceUrl} from "./resourceUrl";
import metadata from "../../docs/ost-v1.14-metadata.json";

export type ScoreMode="original"|"classic"|"mix"|"random"|"custom"|"off";
const modes:Record<ScoreMode,string>={original:"原创 · 动态",classic:"经典 · 12 首",mix:"混合",random:"跨地图随机",custom:"自定义",off:"关闭"};
export const MENU_SCORE:Record<CampaignPage,number>={home:1,heroes:2,roster:2,atlas:3,talents:4,settings:5,records:5,maps:6};
export const OST_TITLES=metadata.map(row=>row.title);
export type ScoreState={zone:ChapterId;wave:number;boss:boolean;win:boolean;endless:boolean;run:boolean;menu:number};
export function scorePool(state:ScoreState,mode:ScoreMode,custom:readonly number[],classicAvailable:boolean):{tag:string;ids:number[]}{
  const z=Math.max(0,["forest","cavern","garden","castle"].indexOf(state.zone)),first=7+3*z;
  const classic=classicAvailable?MAP_PLAYLISTS[state.zone==="castle"?"eclipse":state.zone].map(i=>100+i):[];
  const all=[...Array.from({length:24},(_,i)=>i+1),...(classicAvailable?Array.from({length:12},(_,i)=>101+i):[])];
  let ids=[state.menu],tag="menu"+state.menu;
  if(state.run){
    if(state.win){ids=[24];tag="win";}
    else if(state.boss){ids=[z===3&&state.wave===20&&!state.endless?23:19+z];tag="boss"+z+":"+ids[0];}
    else if(state.endless){ids=[first,first+1,first+2];tag="endless"+z;}
    else{ids=[first+(state.wave>=16?2:state.wave>=6?1:0)];tag="map"+ids[0];}
  }
  if(mode==="off")return {tag:"off",ids:[]};
  if(mode==="classic")return {tag:"classic"+z,ids:state.run?classic:[]};
  if(mode==="custom")return {tag:"custom",ids:[...new Set(custom)].filter(x=>all.includes(x))};
  if(mode==="random")return {tag:"random",ids:all};
  if(mode==="mix"&&state.run&&!state.win)ids=ids.concat(classic);
  return {tag:mode+tag,ids};
}

type Voice={a:HTMLAudioElement;id:number;tag:string;fade:number};
type StoragePrefs=Pick<Storage,"getItem"|"setItem">;
type ClassicUrl=(id:MusicTrackId)=>string;
const key="rl14-score";
const clamp=(v:number)=>Number.isFinite(v)?Math.min(1,Math.max(0,v)):0;

// All state is presentation-only. The game remains the source of truth for wave,
// actual living bosses and settlement; no game rules or saves are changed.
export class ChapterScore14{
  private state:ScoreState={zone:"forest",wave:1,boss:false,win:false,endless:false,run:false,menu:1};
  private runId?:string;
  private mode:ScoreMode="original";
  private selected:number[]=[];
  private enabled=false;
  private activated=false;
  private allowed=true;
  private shop=false;
  private closed=false;
  private volume:number;
  private current?:Voice;
  private live:Voice[]=[];
  private failed=new Set<number>();
  private positions=new Map<number,number>();
  private abort=new AbortController();
  private timer?:ReturnType<typeof setInterval>;
  private check?:HTMLInputElement;
  private status?:HTMLElement;
  constructor(volume:number,private readonly classicUrl?:ClassicUrl,private readonly prefs?:StoragePrefs){
    this.volume=clamp(volume);
    try{
      const saved=JSON.parse(prefs?.getItem(key)??"null");
      if(saved&&typeof saved==="object"){
        if(Object.hasOwn(modes,saved.mode))this.mode=saved.mode;
        if(!classicUrl&&(this.mode==="classic"||this.mode==="mix"))this.mode="original";
        this.enabled=saved.enabled===true&&this.mode!=="off";
        if(Array.isArray(saved.list))this.selected=scorePool(this.state,"custom",saved.list,!!classicUrl).ids;
      }
    }catch{/* Unavailable browser preferences are nonfatal. */}
    if(toyRelease()){this.mode="original";this.enabled=true;this.selected=[];}
  }
  get playing(){return !!this.current&&!this.current.a.paused;}
  get track(){return this.current?.id;}
  private title(id:number){return id>100?"经典 "+(id-100):OST_TITLES[id-1];}
  private save(){try{this.prefs?.setItem(key,JSON.stringify({mode:this.mode,list:this.selected,enabled:this.enabled}));}catch{}}
  setup(label:HTMLElement,check:HTMLInputElement){
    this.check=check;check.checked=this.enabled;
    const button=document.createElement("button");button.type="button";button.id="chapter-score-library";button.textContent="曲库";
    if(!toyRelease()){button.onclick=e=>{e.preventDefault();e.stopPropagation();this.gesture(e);this.panel();};label.append(button);}
    else {check.hidden=true;check.disabled=true;}
    const opt={capture:true,signal:this.abort.signal};
    document.addEventListener("pointerdown",this.gesture,opt);
    document.addEventListener("keydown",this.gesture,opt);
    document.addEventListener("visibilitychange",()=>this.sync(),{signal:this.abort.signal});
    this.timer=setInterval(()=>this.tick(),80);
  }
  private gesture=(e:Event)=>{
    if(!e.isTrusted||this.closed)return;
    this.activated=true;if(this.enabled){this.sync();this.resume();}
  };
  private report(){
    if(!this.status)return;
    this.status.textContent=!this.enabled?"背景音乐已关闭":this.mode==="custom"&&!this.selected.length?"请选择曲目":this.current?"正在播放 · "+this.title(this.current.id):"暂无可播放曲目";
  }
  private panel(){
    const dialog=document.createElement("dialog");
    dialog.id="chapter-score-panel";dialog.setAttribute("aria-label","星夜原声曲库");
    dialog.style.cssText="background:#151934;color:#fff;border:1px solid #8295cf;border-radius:18px;max-height:78vh;width:min(430px,82vw);padding:20px;overflow:auto";
    const heading=document.createElement("strong");heading.textContent=this.classicUrl?"星夜原声 · 24 + 12":"星夜原声 · 24 首原创";
    const info=document.createElement("p");this.status=info;info.setAttribute("role","status");
    const select=document.createElement("select");select.id="chapter-score-mode";select.setAttribute("aria-label","播放模式");select.style.padding="8px";
    for(const [mode,name] of Object.entries(modes)){
      const option=new Option(name,mode);if(!this.classicUrl&&(mode==="classic"||mode==="mix")){option.disabled=true;option.textContent=name+"（仅本地版）";}
      select.add(option);
    }
    select.value=this.mode;
    const next=document.createElement("button");next.type="button";next.textContent="下一首";next.id="chapter-score-next";
    const done=document.createElement("button");done.type="button";done.textContent="完成";
    const list=document.createElement("section");list.style.marginTop="12px";
    const note=document.createElement("p");note.textContent=this.classicUrl?"经典曲库沿用本地资源。":"网页仅提供 24 首原创，经典音乐与混合模式保留在本地版。";
    const refresh=()=>{list.hidden=this.mode!=="custom";next.disabled=this.mode==="original"||this.mode==="off";this.report();};
    select.onchange=()=>{this.mode=select.value as ScoreMode;this.enabled=this.mode!=="off";if(this.check)this.check.checked=this.enabled;this.failed.clear();this.save();this.sync(true);refresh();};
    next.onclick=()=>this.sync(true);done.onclick=()=>dialog.close();
    for(const id of scorePool(this.state,"random",[],!!this.classicUrl).ids){
      const label=document.createElement("label");label.style.cssText="display:block;padding:6px";
      const box=document.createElement("input");box.type="checkbox";box.checked=this.selected.includes(id);box.value=String(id);
      box.onchange=()=>{this.selected=box.checked?[...new Set([...this.selected,id])]:this.selected.filter(x=>x!==id);this.failed.clear();this.save();this.sync();refresh();};
      label.append(box," "+String(id>100?id-100:id).padStart(2,"0")+" · "+this.title(id));list.append(label);
    }
    dialog.append(heading,info,select,next,done,note,list);dialog.onclose=()=>{this.status=undefined;dialog.remove();};
    document.body.append(dialog);refresh();dialog.showModal();
  }
  setEnabled(on:boolean,ctx?:AudioContext){
    // Official embedded release has an always-selected original score. Native
    // autoplay is still gated by the first trusted gesture; volume can be 0.
    if(toyRelease())return true;
    // The native switch is a trusted interaction; preserve existing gesture gate.
    this.enabled=!!(on&&ctx&&ctx.state!=="closed");
    if(this.enabled){this.activated=true;if(this.mode==="off")this.mode="original";}
    this.failed.clear();this.save();this.sync();return this.enabled;
  }
  setVolume(value:number){this.volume=clamp(value);this.sync();this.tick();}
  setAudible(on:boolean){if(this.allowed!==on){this.allowed=on;this.sync();}}
  setMenu(page:CampaignPage){const id=MENU_SCORE[page];if(this.state.menu!==id){this.state.menu=id;if(!this.state.run)this.sync();}}
  enter(id:string|undefined,zone:ChapterId){
    if(!id)return;
    this.stopAll();this.positions.clear();this.failed.clear();this.runId=id;Object.assign(this.state,{zone,wave:1,boss:false,win:false,endless:false,run:true});
    this.shop=false;this.allowed=true;this.sync();
  }
  leave(){
    this.stopAll();this.runId=undefined;this.positions.clear();this.failed.clear();
    Object.assign(this.state,{run:false,boss:false,win:false,endless:false,menu:5});this.shop=false;this.allowed=true;this.sync();
  }
  update(s:Run,shop:boolean){
    if(!this.runId||s.recordId!==this.runId)return;
    const wave=s.wave?.number??1,boss=s.enemies.some(e=>e.hp>0&&(e.bossOrdinal!==undefined||!!e.cavernTwin)),win=s.phase==="victory",endless=s.mode==="endless";
    if(this.state.wave===wave&&this.state.boss===boss&&this.state.win===win&&this.state.endless===endless&&this.shop===shop)return;
    Object.assign(this.state,{wave,boss,win,endless});this.shop=shop;this.sync();
  }
  private can(){return this.activated&&this.enabled&&!this.closed&&this.mode!=="off"&&!document.hidden&&this.volume>0&&(this.allowed||this.state.win||this.shop);}
  private dispose(v:Voice){
    v.a.onended=null;v.a.onerror=null;v.a.pause();v.a.removeAttribute("src");v.a.load();
    this.live=this.live.filter(x=>x!==v);
  }
  private stopAll(){for(const v of [...this.live])this.dispose(v);this.current=undefined;}
  private resume(){const v=this.current;if(v&&v.a.paused)void v.a.play().catch(()=>{/* Wait for a trusted gesture. */});}
  private sync(force=false){
    if(!this.can()){
      if(!this.enabled||this.mode==="off"||this.closed){this.stopAll();}
      else for(const v of [...this.live]){if(v===this.current)v.a.pause();else this.dispose(v);}
      this.report();return;
    }
    const {tag,ids:pool}=scorePool(this.state,this.mode,this.selected,!!this.classicUrl);
    let ids=pool.filter(i=>!this.failed.has(i));
    if(!ids.length&&this.mode==="original"&&this.state.run&&!this.state.win){
      const fallback=scorePool(this.state,"original",[],false);
      const first=7+3*["forest","cavern","garden","castle"].indexOf(this.state.zone);
      ids=[...new Set([...fallback.ids,first,first+1,first+2])].filter(i=>i>=1&&i<=24&&!this.failed.has(i));
    }
    if(!ids.length){this.stopAll();this.report();return;}
    const old=this.current;
    if(!force&&old&&old.tag===tag&&ids.includes(old.id)){this.resume();this.report();return;}
    if(old&&!old.a.ended&&this.state.run&&(old.tag.includes("map")||old.tag.includes("endless"))&&old.a.duration-old.a.currentTime>1.1)this.positions.set(old.id,old.a.currentTime);
    const other=ids.filter(i=>i!==old?.id),candidates=other.length?other:ids;
    let id=candidates[Math.floor(Math.random()*candidates.length)];
    if(this.mode==="classic")id=ids[((old?ids.indexOf(old.id):-1)+1)%ids.length];
    if(old&&old.id===id&&!force){old.tag=tag;this.resume();this.report();return;}
    for(const v of [...this.live])if(v!==old)this.dispose(v);
    const a=new Audio(),v:Voice={a,id,tag,fade:0};this.live.push(v);this.current=v;a.volume=0;a.preload="auto";
    a.onended=()=>{if(this.current===v){this.positions.delete(id);this.sync(true);}};
    a.onerror=()=>{if(this.current===v){this.failed.add(id);this.dispose(v);this.current=undefined;this.sync(true);}};
    a.src=id>100?this.classicUrl!((id-100) as MusicTrackId):resourceUrl("ost/"+id+".mp3");
    if(this.positions.has(id)&&!force){const pos=this.positions.get(id)!;try{a.currentTime=pos;}catch{a.addEventListener("loadedmetadata",()=>{if(this.current===v&&Number.isFinite(a.duration))a.currentTime=Math.min(pos,a.duration-.1);},{once:true});}}
    this.resume();this.report();
  }
  private tick(){
    if(!this.can()||!this.current)return;
    const c=this.current;
    if(!c.a.paused&&c.a.readyState>=2){
      for(const v of [...this.live]){
        v.fade=clamp(v.fade+(v===c?.08:-.08));
        const gain=v.id>100?MUSIC_GAINS[(v.id-100) as MusicTrackId]:.94;
        v.a.volume=clamp(this.volume*v.fade*(this.shop?.38:1)*gain);
        if(!v.fade&&v!==c)this.dispose(v);
      }
      if(c.fade===1&&c.a.duration-c.a.currentTime<1.05){this.positions.delete(c.id);this.sync(true);}
    }
  }
  close(){if(this.closed)return;this.closed=true;clearInterval(this.timer);this.abort.abort();this.stopAll();}
}
