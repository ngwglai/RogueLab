import Phaser from "phaser";
import { CHAPTER_V2_BUILD_MODE } from "./core/chapterCardEdition";
import { CAVERN_MULTI_MODE, GARDEN_MULTI_MODE, CASTLE_MULTI_MODE, recurringCapForStop, recurringModeFor, recurringChapter, chapterRecurringState, supportsChapterForestPool,
  canResumeCross24, isChapterId, chapterCrossState, chapterCrossStop, chapterModeScope, chapterTerminal, type ChapterRoundMode, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES, type ChapterHero, type ChapterId } from "./core/chapterRules";
import { chapterAvailable, chapterBest, chapterResult } from "./core/chapterProgress";
import { chapterSettlementCue } from "./core/chapterFeedbackCues";
import { castleBellStatusText } from "./core/castleBells";
import { feiyeExtraQ } from "./core/forestFeiyeState";
import { forestRRecastLocked, forestTabooStage } from "./core/forestCooldownCards";
import { forestDashReady, forestDashStock } from "./core/forestMobilityCards";
import { hasForestSoulReturn } from "./core/forestRevivalCards";
import { buy, forge, price } from "./core/market";
import { chapterWeaponClickGuard, chapterWeaponQuotes } from "./core/chapterUniversalShop";
import { chapterRerollQuotes, chapterTalentPath, CHAPTER_REWRITE_COST, type ChapterForestTalent,
  type ChapterRerollQuote } from "./core/chapterForestTalents";
import type { Mode, Run } from "./core/types";
import { World } from "./core/world";
import { CHARACTERS, UPGRADES } from "./data/content";
import { FOREST_CARDS } from "./data/cards/starlight";
import { forestCharacter } from "./data/characters";
import { forestSkill } from "./data/forestSkills";
import { mapDefinition } from "./data/maps";
import { artUrl } from "./data/visuals";
import { TouchControls } from "./input/touchControls";
import { GameScene } from "./render/scene";
import { recurringArtOrdinal } from "./render/cross25Art";
import { DEFAULT_SETTINGS } from "./services/storage";
import {
  ChapterFeedbackAudio, CHAPTER_FEEDBACK_MODE, readChapterVolume, writeChapterVolume,
} from "./services/chapterFeedbackAudio";
import { ChapterMusic, readChapterMusicVolume, writeChapterMusicVolume } from "./services/chapterMusic";
import {
  cappedChapterRecord, decodeChapterRun, readChapterSlot, updateChapterSlot,
  readChapterForestPair, updateChapterForestPair, type ChapterForestSnapshot, type ChapterSlot, type ChapterStorageLane,
} from "./services/chapterQaStorage";
import { canJoinForest, forestDust, forestInProgress, forestTalentBalance, type ForestAction, type ForestLedger } from "./services/chapterForestContinuation";

const find=<T extends HTMLElement=HTMLElement>(id:string)=>document.querySelector<T>("#"+id)!;
const notice=find<HTMLOutputElement>("chapter-notice");
const withForestV2=import.meta.env.MODE===CHAPTER_V2_BUILD_MODE;
const withChapterAudio=withForestV2||import.meta.env.MODE===CHAPTER_FEEDBACK_MODE;
const chapterLane:ChapterStorageLane=withForestV2?"chapters-v2":"chapters";
if(import.meta.env.MODE!=="private-qa"&&!withChapterAudio) {
  find("startup")?.remove();
  find("chapter-camp").hidden=true;
  notice.textContent="此入口仅供独立验收。";
} else {
  const scene=new GameScene();
  let storage:Pick<Storage,"getItem"|"setItem">|undefined;
  if(withChapterAudio)try{
    const prefs=window.localStorage;
    storage=withForestV2?{getItem:key=>prefs.getItem(key+":forest-v2"),setItem:(key,value)=>prefs.setItem(key+":forest-v2",value)}:prefs;
  }catch{/* Private fallback. */}
  const initialVolume=storage?readChapterVolume(storage):.4;
  const feedback=withChapterAudio?new ChapterFeedbackAudio(initialVolume):undefined;
  const musicVolume=storage?readChapterMusicVolume(storage):.32;
  const music=feedback?new ChapterMusic(musicVolume):undefined;
  const trustedAudio=(e:Event)=>e.isTrusted&&(navigator.userActivation?.isActive??true);
  const unlockFeedback=(e:Event)=>feedback?.unlock(trustedAudio(e));
  if(feedback&&music){
    const label=document.createElement("label");
    label.textContent="本试玩音效 ";
    const slider=document.createElement("input");
    slider.type="range";slider.id="chapter-audio-volume";
    slider.min="0";slider.max="100";slider.value=String(initialVolume*100);
    const number=document.createElement("output");number.textContent=slider.value+"%";
    label.append(slider,number);notice.before(label);
    slider.addEventListener("input",e=>{
      const n=Number(slider.value)/100;
      feedback.setVolume(n);
      number.textContent=slider.value+"%";
      if(storage)writeChapterVolume(storage,n);
      if(n>0)unlockFeedback(e);
    });
    const musicLabel=document.createElement("label");
    musicLabel.textContent="本试玩音乐（默认关闭） ";
    const musicSwitch=document.createElement("input");
    musicSwitch.type="checkbox";musicSwitch.id="chapter-music-enabled";
    musicLabel.prepend(musicSwitch);notice.before(musicLabel);
    const musicLevelLabel=document.createElement("label");
    musicLevelLabel.textContent=" 音乐音量 ";
    const musicLevel=document.createElement("input");
    musicLevel.type="range";musicLevel.id="chapter-music-volume";
    musicLevel.min="0";musicLevel.max="100";musicLevel.value=String(musicVolume*100);
    const musicNumber=document.createElement("output");musicNumber.textContent=musicLevel.value+"%";
    musicLevelLabel.append(musicLevel,musicNumber);notice.before(musicLevelLabel);
    musicSwitch.addEventListener("click",e=>{
      musicSwitch.checked=music.setEnabled(musicSwitch.checked,
        musicSwitch.checked?feedback.musicContext(trustedAudio(e)):undefined);
    });
    musicLevel.addEventListener("input",()=>{
      const n=Number(musicLevel.value)/100;
      music.setVolume(n);musicNumber.textContent=musicLevel.value+"%";
      if(storage)writeChapterMusicVolume(storage,n);
    });
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden){feedback.stopVoices();music.setAudible(false);}
      else paintWorld();
    });
    window.addEventListener("pageshow",()=>paintWorld());
    window.addEventListener("pagehide",e=>{
      if(e.persisted){music.setAudible(false);feedback.stopVoices();}
      else {music.close();feedback.close();}
    });
  }
  scene.settings={...DEFAULT_SETTINGS};
  const arena=find("chapter-game"), camp=find("chapter-camp"), play=find("chapter-play");
  const schools=find("chapter-skills"), choices=find("chapter-choice"), shop=find("chapter-shop"), stats=find("chapter-runtime");
  const shortHud=find("chapter-short-hud");
  let game:Phaser.Game|undefined;
  // The camp hides the arena. Phaser's automatic RESIZE mode can otherwise
  // treat that legitimate hidden state as a permanent zero-sized surface.
  const fitArena=()=>{
    const canvas=game?.canvas, width=arena.clientWidth, height=arena.clientHeight;
    if(!canvas || !width || !height || (canvas.width===width && canvas.height===height))return;
    game!.scale.resize(width,height);
  };
  let slot:ChapterSlot|undefined, world:World|undefined, ready=false, busy=false, settling=false;
  let forestLedger:ForestLedger|undefined;
  let carrying=false, forestSettlementError=false;
  let chapter:ChapterId="forest", hero:ChapterHero="ranger", mode:Mode="standard";
  let roundMode:ChapterRoundMode|undefined;
  let shopOpen=false, lastChoice="", lastShop="", lastHealth="", lastProfile=-1;
  const buyUniversal=chapterWeaponClickGuard();
  const grade=["","一阶","二阶","三阶"] as const;
  const touch=new TouchControls(()=>world?.s,()=>scene.game?.canvas,
    ()=>({x:scene.scale.width,y:scene.scale.height}),()=>{});
  scene.touch=touch; touch.configure();
  const htmlButton=(id:string)=>find<HTMLButtonElement>(id);
  const say=(message:string)=>{ notice.textContent=message; };
  const locked=()=>!ready || !slot || busy;
  const finished=(s:Run|undefined)=>chapterTerminal(s)||cappedChapterRecord(slot,s);
  const fenced=(s:Run)=>!!s.chapterFence&&!canResumeCross24(s);
  const timestamp=()=>performance.now();
  const name=(id:string)=>CHARACTERS.find(c=>c.id===id)?.name??id;
  const star=(n:number)=>"★".repeat(n)+"☆".repeat(3-n);
  const addButton=(label:string,action:()=>void,id?:string)=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=label;
    if(id)b.id=id; b.onclick=action; return b;
  };
  const forestCamp=withForestV2?document.createElement("section"):undefined;
  const forestMessage=withForestV2?document.createElement("p"):undefined;
  let forestAccept:HTMLButtonElement|undefined;
  const talentSection=find<HTMLDetailsElement>("chapter-talents");
  let talentConfirm:undefined|{key:ChapterForestTalent;revision:number};
  let talentPaintKey="";
  if(withForestV2)talentSection.hidden=false;
  function paintTalents(){
    if(!withForestV2||!slot||!forestLedger)return;
    const rows=chapterTalentPath(forestLedger.talents??{},forestDust(forestLedger));
    const key=[slot.revision,busy,talentConfirm?.key].join(":");
    if(key===talentPaintKey)return;
    talentPaintKey=key;
    find("chapter-talent-balance").textContent="可用星尘 "+forestTalentBalance(forestLedger)+" · 累计获得 "+forestDust(forestLedger);
    find("chapter-talent-scope").textContent="远征星轨 · 仅开放通往命运改写的 "+rows.length+" 个节点，各点一级共 "+CHAPTER_REWRITE_COST+
      " 星尘。沿用本版已结算的森林三星和续战星尘。仅森林新局生效；当前对局和同局续战保持开局天赋。";
    const items=rows.map(row=>{
      const li=document.createElement("li"), effect=document.createElement("small");
      const button=addButton(row.name+" · "+(row.state==="learned"?"已点亮":row.fee+" 星尘"+
        (row.state==="locked"?" · 先点亮"+row.previous:row.state==="unfunded"?" · 星尘不足":"")),()=>{
        if(locked()||talentConfirm||row.state!=="ready"||!slot)return;
        talentConfirm={key:row.key,revision:slot.revision};
        paintCamp();htmlButton("chapter-talent-cancel").focus({preventScroll:true});
      },"chapter-talent-"+row.key);
      button.disabled=locked()||!!talentConfirm||row.state!=="ready";
      effect.textContent=row.effect;li.append(button,effect);return li;
    });
    find("chapter-talent-list").replaceChildren(...items);
    const confirm=find("chapter-talent-confirmation"), target=rows.find(row=>row.key===talentConfirm?.key);
    confirm.hidden=!target;
    confirm.replaceChildren();
    const pending=talentConfirm;
    if(!pending||!target)return;
    const accept=addButton("确认点亮",()=>{void exclusive(async()=>{
      if(talentConfirm!==pending||slot?.revision!==pending.revision||world)throw Error("确认已失效，请重新选择。");
      try{
        acceptForestPair(await updateChapterForestPair(pending.revision,{kind:"train-forest-talent",talent:pending.key}));
      }catch(err){
        talentConfirm=undefined;
        await reloadSlot();throw err;
      }
      talentConfirm=undefined;
      say("已点亮「"+target.name+"」，下一场森林新局生效。");
    }).then(ok=>{if(ok)talentSection.querySelector<HTMLElement>("summary")?.focus({preventScroll:true});});},"chapter-talent-confirm");
    const cancel=addButton("取消",()=>{
      if(busy||talentConfirm!==pending)return;
      talentConfirm=undefined;paintCamp();htmlButton("chapter-talent-"+pending.key).focus({preventScroll:true});
    },"chapter-talent-cancel");
    accept.disabled=cancel.disabled=locked();
    const text=document.createElement("p");text.textContent="花 "+target.fee+" 星尘点亮「"+target.name+"」？";
    confirm.append(text,accept,cancel);
  }
  if(forestCamp&&forestMessage){
    forestCamp.setAttribute("aria-label","森林三星接续");
    forestMessage.id="chapter-forest-status";forestMessage.setAttribute("aria-live","polite");
    forestAccept=addButton("继续挑战",()=>{},"chapter-forest-continue");
    forestAccept.setAttribute("aria-describedby",forestMessage.id);
    forestCamp.append(forestMessage,forestAccept);
    htmlButton("chapter-start").parentElement?.after(forestCamp);
  }
  const maps=new Map(PRIVATE_CHAPTERS.map((id)=>{
    const b=addButton(mapDefinition(id).name,()=>{chapter=id;roundMode=undefined;paintCamp();},"chapter-map-"+id);
    find("chapter-maps").append(b); return [id,b] as const;
  }));
  const heroButtons=new Map(PRIVATE_CHAPTER_HEROES.map((id)=>{
    const b=addButton(name(id),()=>{hero=id;roundMode=undefined;paintCamp();},"chapter-hero-"+id);
    find("chapter-heroes").append(b); return [id,b] as const;
  }));
  function paintCamp() {
    if(talentConfirm&&talentConfirm.revision!==slot?.revision)talentConfirm=undefined;
    for(const [id,b] of maps) {
      const n=slot ? chapterBest(slot.progress,id) : 0;
      const available=slot && chapterAvailable(slot.progress,id,mode);
      const next=mapDefinition(id).name+" · "+star(n)+(available?"":" · 未解锁");
      if(b.textContent!==next)b.textContent=next;
      b.disabled=locked()||!available;
      b.setAttribute("aria-pressed",String(id===chapter));
    }
    for(const [id,b] of heroButtons) {b.disabled=locked();b.setAttribute("aria-pressed",String(id===hero));}
    for(const key of ["standard","endless"] as const) {
      const b=htmlButton("chapter-"+key); b.disabled=locked(); b.setAttribute("aria-pressed",String(mode===key));
    }
    const available=!!slot&&chapterAvailable(slot.progress,chapter,mode);
    const eligible=recurringModeFor(chapter,hero,mode);
    if(roundMode!==eligible||!available)roundMode=undefined;
    for(const [key,entry] of [["cavern",CAVERN_MULTI_MODE],["garden",GARDEN_MULTI_MODE],["castle",CASTLE_MULTI_MODE]] as const){
      const multi=htmlButton("chapter-"+key+"-multi");
      multi.hidden=eligible!==entry;multi.disabled=locked()||!available||eligible!==entry;
      multi.setAttribute("aria-pressed",String(roundMode===entry));
    }
    const start=htmlButton("chapter-start");
    const forestActive=forestInProgress(forestLedger);
    start.disabled=locked()||!available||forestActive||!!talentConfirm;
    start.textContent=roundMode===CAVERN_MULTI_MODE?"从第1波新开洞窟多轮":
      roundMode===GARDEN_MULTI_MODE?"从第1波新开庭院多轮":roundMode===CASTLE_MULTI_MODE?"从第1波新开城堡多轮":"从第1波新开";
    find("chapter-mode-scope").textContent=chapterModeScope(chapter,hero,mode,available,roundMode)+
      (withForestV2?(" 存档 v2：从新档开始，不读取或改动旧版存档。"+
        (supportsChapterForestPool(chapter,hero)?(available?
          " 此森林新局可获得歼灭模式、双重奏及生命系列三张牌。":" 按原星级条件解锁后，森林新局可获得本版两张新牌。"):
          " 此关或角色的牌池不变。")):"");
    htmlButton("chapter-continue").disabled=locked()||!!talentConfirm||!slot?.current||finished(slot.current);
    htmlButton("chapter-restore").disabled=locked()||!!talentConfirm||forestActive||!slot?.backup||finished(slot.backup);
    if(forestMessage&&forestAccept){
      const canJoin=!!slot&&canJoinForest(slot,forestLedger);
      forestAccept.hidden=!canJoin&&!forestActive;forestAccept.disabled=locked()||!!talentConfirm;
      forestAccept.textContent=forestActive?"继续森林无尽":"同一局继续挑战";
      const reward=forestLedger?.endless.at(-1);
      forestMessage.textContent=forestLedger?
        "森林星尘："+forestDust(forestLedger)+(forestActive?
        "。接续进度已保留；请先完成此挑战，再新开或恢复其他档。":canJoin?
        "。本局已获三星；可保留角色、装备、金币与进度并满血进入无尽。":
        reward?"。上一次接续额外获得 "+reward.dust+"，不重复计星。":"。仅新开的森林标准局可获得接续资格。"):"";
    }
    paintTalents();
    if(slot && slot.revision!==lastProfile) {
      lastProfile=slot.revision;
      const list=find("chapter-records");
      list.replaceChildren(...slot.progress.results.slice(-12).reverse().map(r=>{
        const li=document.createElement("li"),cap=recurringCapForStop(r.chapter,r.supportedStop);
        li.textContent=mapDefinition(r.chapter).name+" · "+name(r.hero)+" · "+
          (cap===undefined?r.supportedStop?"第25波已完成（不计星）":star(r.stars):"多轮第"+cap+"波已完成（不计星）")+" · "+Math.floor(r.seconds)+" 秒";
        return li;
      }));
    }
  }
  function refreshSkills(s:Run) {
    schools.replaceChildren(...[0,1,2,3].map(i=>{
      const key=["Q","E","R","闪避"][i];
      const skill=i<3?forestSkill(s,i):undefined;
      const b=addButton("",()=>{});
      if(i<3)b.dataset.skillSlot=String(i);else b.dataset.dash="";
      const icon=skill&&artUrl(skill.icon);
      if(icon){const img=document.createElement("img");img.src=icon;img.alt="";b.append(img);}
      b.append(key+(skill?" · "+skill.name:""));
      const cd=document.createElement("b");cd.id="chapter-cd-"+i;b.append(cd); return b;
    }));
  }
  function rerollOption(s:Run,quote:ChapterRerollQuote,button:HTMLButtonElement){
    if(!withForestV2||!slot||busy||world?.s!==s||finished(s)||fenced(s)||
      (quote.kind==="forge"?(!shopOpen||!scene.paused):shopOpen))return;
    const returnFocus=document.activeElement===button,revision=slot.revision,carried=carrying;
    void exclusive(async()=>{
      const next=await updateChapterForestPair(revision,{kind:"reroll-forest",run:s,quote,carrying:carried});
      const committed=carried?next.continuation.current:next.campaign.current;
      if(!committed?.journey||committed.recordId!==s.recordId)throw Error("重抽存档没有返回当前对局。");
      acceptForestPair(next);
      // Preserve the live renderer, physics, audio and world instance.
      s.rng=committed.rng;
      if(quote.kind==="draw"){s.choices=committed.choices;s.journey!.rerolled=committed.journey.rerolled;}
      else{s.journey!.offers=committed.journey.offers;s.journey!.changed=committed.journey.changed;}
      say("已重抽第 "+(quote.index+1)+" 张并保存。其他位置不变。");
    }).then(ok=>{
      if(ok&&returnFocus)htmlButton("chapter-"+quote.kind+"-pick-"+quote.index)?.focus({preventScroll:true});
    });
  }
  function rerollRow(s:Run,b:HTMLButtonElement,data:ReturnType<typeof chapterRerollQuotes>[number]){
    const {quote,used,available}=data, i=quote.index;
    const shelf=document.createElement("div");shelf.className="chapter-reroll-option";
    const redraw=addButton(used?"已重抽":available?"重抽第 "+(i+1)+" 张":"无合格替换",
      ()=>rerollOption(s,quote,redraw),"chapter-"+quote.kind+"-reroll-"+i);
    redraw.disabled=used||!available;shelf.append(b,redraw);return shelf;
  }
  function drawChoices(s:Run) {
    const ids=s.phase==="upgrade"?s.choices:[];
    const key=ids.length?ids.join(",")+":"+s.journey?.rerolled.join(",")+":"+s.rng:"";
    if(key===lastChoice)return;
    lastChoice=key;
    const redraw=withForestV2&&ids.length?chapterRerollQuotes(s,"draw"):[];
    const scroll=choices.scrollTop;
    choices.replaceChildren(...ids.map((id,i)=>{
      const b=addButton(FOREST_CARDS.get(id)?.name??UPGRADES.find(u=>u.id===id)?.name??id,()=>{
        if(!busy&&world?.s===s&&world.choose(id))paintWorld();
      },"chapter-draw-pick-"+i);
      return redraw[i]?rerollRow(s,b,redraw[i]):b;
    }));
    choices.scrollTop=scroll;
  }
  function drawShop(s:Run) {
    shop.hidden=!shopOpen;
    if(!shopOpen)return;
    const j=s.journey!, universal=chapterWeaponQuotes(s);
    const key=j.gold+":"+j.offers.map(c=>c.id+"."+c.layers).join(",")+":"+j.changed.join(",")+":"+s.rng+":"+
      universal.map(x=>x.id+"."+x.tier+"."+x.cost).join(",");
    if(key===lastShop)return;lastShop=key;
    const redraw=withForestV2?chapterRerollQuotes(s,"forge"):[];
    const tools:HTMLElement[]=j.offers.map((c,i)=>{
      const b=addButton((FOREST_CARDS.get(c.id)?.name??c.id)+" "+c.layers+"层 · "+price(s)+"金",()=>{
        if(!busy&&shopOpen&&scene.paused&&world?.s===s&&forge(s,i)){lastShop="";paintWorld();}
      },"chapter-forge-pick-"+i);
      b.disabled=j.gold<price(s);return redraw[i]?rerollRow(s,b,redraw[i]):b;
    });
    const weapon=forestCharacter(s.character)?.weapon;
    if(weapon){
      const b=addButton("强化职业武器 · "+price(s,weapon)+"金",()=>{if(!busy&&shopOpen&&scene.paused&&world?.s===s&&buy(s,weapon)){lastShop="";paintWorld();}});
      b.disabled=j.gold<price(s,weapon);tools.push(b);
    }
    const content:HTMLElement[]=[...tools];
    if(universal.length){
      const shelf=document.createElement("section"), heading=document.createElement("h3");
      shelf.className="chapter-universal-shelf";heading.textContent="已装备通用武器";
      heading.id="chapter-universal-heading";shelf.setAttribute("aria-labelledby",heading.id);shelf.append(heading);
      for(const quote of universal){
        const id="chapter-upgrade-"+quote.id;
        const b=addButton("",()=>{
          if(!shopOpen||!scene.paused||busy||world?.s!==s||!buyUniversal(s,quote,performance.now()))return;
          const hadFocus=document.activeElement===b;
          say(quote.name+" 已强化至"+grade[quote.tier+1]+"。");
          lastShop="";paintWorld();
          const next=htmlButton(id);
          if(hadFocus)(next&&!next.disabled?next:htmlButton("chapter-shop-toggle")).focus({preventScroll:true});
        },id);
        const label=document.createElement("b"), priceLine=document.createElement("span");
        label.textContent=quote.name+" · "+grade[quote.tier];
        priceLine.textContent=quote.cost===null?"已满阶":"强化至"+grade[quote.tier+1]+" · "+quote.cost+" 金"+
          (quote.affordable?"":"（金币不足）");
        b.append(label,priceLine);b.disabled=!quote.affordable;shelf.append(b);
      }
      content.push(shelf);
    }
    content.push(addButton("关闭星铺",()=>{if(!busy){shopOpen=false;scene.paused=false;paintWorld();}}));
    const scroll=shop.scrollTop;
    shop.replaceChildren(...content);shop.scrollTop=scroll;
  }
  function paintWorld() {
    const s=world?.s;
    if(!s)return;
    const inFence=fenced(s);
    music?.setAudible(!document.hidden&&!scene.paused&&!inFence&&!finished(s));
    const playing=!busy&&!scene.paused&&!inFence&&s.phase==="playing";
    touch.setActive(playing);
    const boss=s.enemies.filter(e=>e.hp>0&&e.bossOrdinal!==undefined).length;
    const bell=castleBellStatusText(s);
    const crossState=chapterCrossState(s), pending=crossState?.waiting;
    const bracket=pending==="placement"?" · 首领等待开阔位置":pending==="capacity"?" · 首领等待场内空位":crossState?.cleared?" · 跨图首领已击败":"";
    const recurring=recurringChapter(s),series=chapterRecurringState(s);
    const roundLabel=recurring?" · 多轮第1–"+recurring.cap+"波"+(series?" · 跨图已击败 "+(s.stats.bosses-4):""):"";
    const seriesLabel=recurring?.host==="garden"?"庭院":recurring?.host==="castle"?"城堡":"洞窟";
    const wave=s.wave?.number??1, hp=Math.ceil(s.player.hp);
    const line=mapDefinition(s.environment!.mapId).name+" · "+name(s.character)+roundLabel+" · 第 "+wave+" 波 · "+
      Math.floor(s.time)+"秒 · HP "+hp+" · "+(s.journey?.gold??0)+"金 · 活动首领 "+boss+(bell?" · "+bell:"")+bracket;
    if(lastHealth!==line){lastHealth=line;stats.textContent=line;shortHud.textContent="第 "+wave+" 波 · HP "+hp;}
    if(recurring&&chapterCrossStop(s)===recurring.stop)
      say(seriesLabel+"多轮挑战已完成；第"+recurring.cap+"波结算一次、不计星，第"+(recurring.cap+1)+"波及之后未开放。");
    else if(chapterCrossStop(s))
      say("第25波跨图挑战已完成；第26波及之后尚未开放。");
    else if(inFence)say("已停在第24波末：本关当前角色的跨关首领尚未验收。");
    const extra=feiyeExtraQ(s),stock=forestDashStock(s);
    for(let i=0;i<4;i++){
      const cd=i===3?s.player.dashCd:s.player.cooldowns[i],stage=i===2?forestTabooStage(s):undefined;
      const label=i===0&&extra?"×"+extra:i===3&&stock&&stock.available>0?`${stock.available}/${stock.capacity}`:
        cd>.05?cd.toFixed(1):stage==="first"?"I":stage?"II":"";
      const item=find("chapter-cd-"+i);
      if(item?.textContent!==label&&item)item.textContent=label;
      const blocked=i===3?!forestDashReady(s):(cd>.05&&!(i===0&&extra))||(i===2&&forestRRecastLocked(s));
      item?.parentElement?.setAttribute("aria-disabled",String(!playing||blocked));
    }
    htmlButton("chapter-pause").disabled=busy||inFence||finished(s);
    htmlButton("chapter-shop-toggle").disabled=busy||s.phase!=="playing"||inFence;
    htmlButton("chapter-save").disabled=busy||finished(s);
    htmlButton("chapter-home").disabled=busy;
    drawChoices(s);drawShop(s);
    if(s.phase==="revive" && !find("chapter-revive")) {
      choices.append(addButton(hasForestSoulReturn(s)?"使用星火复活 · 满血并重置技能":"使用星火复活",()=>{world?.revive();choices.replaceChildren();paintWorld();},"chapter-revive"),
        addButton("结束远征",()=>{world?.declineRevival();choices.replaceChildren();paintWorld();}));
    }
    if(carrying){
      if(s.phase==="dead"&&!settling&&!busy&&!forestSettlementError&&!forestLedger?.endless.some(r=>r.id===s.recordId))
        void finishForest(s);
      if(forestSettlementError&&s.phase==="dead"&&!find("chapter-forest-settle-retry"))
        choices.append(addButton("重试保存结算",()=>{void finishForest(s);},"chapter-forest-settle-retry"));
      return;
    }
    const terminal=chapterResult(s);
    if(terminal && !settling && !slot?.progress.results.some(row=>row.id===terminal.id)) {
      settling=true;
      void exclusive(async()=>{
        const before=slot?.progress.results??[];
        await store({kind:"settle",run:s});
        if(feedback&&!document.hidden){
          const cue=chapterSettlementCue(before,slot?.progress.results??[],terminal.id);
          if(cue)feedback.playBatch([cue]);
        }
        say(recurring&&terminal.supportedStop===recurring.stop?seriesLabel+"多轮第"+recurring.cap+"波只结算一次，不改变已获星级。":terminal.supportedStop?"第25波挑战已结算，不改变已获星级。":"本场 "+star(terminal.stars)+" 已结算；返回营地查看解锁。");
      })
        .then(ok=>{if(ok)settling=false;});
    }
  }
  function acceptForestPair(pair:ChapterForestSnapshot){
    slot=pair.campaign;
    forestLedger=pair.continuation;
  }
  async function reloadSlot(){
    if(withForestV2)acceptForestPair(await readChapterForestPair());
    else slot=await readChapterSlot(chapterLane);
  }
  async function store(command:Parameters<typeof updateChapterSlot>[1]) {
    if(!slot)throw Error("尚未读取四关存档。");
    if(withForestV2)acceptForestPair(await updateChapterForestPair(slot.revision,command));
    else slot=await updateChapterSlot(slot.revision,command,chapterLane);
  }
  async function storeForest(command:ForestAction){
    if(!withForestV2||!slot)throw Error("尚未读取森林接续。");
    acceptForestPair(await updateChapterForestPair(slot.revision,command));
  }
  const saveCurrentWorld=(s:Run)=>carrying?storeForest({kind:"save-forest",run:s}):store({kind:"save",run:s});
  async function finishForest(s:Run){
    if(settling||busy||!carrying||world?.s!==s||s.phase!=="dead")return;
    settling=true;scene.paused=true;
    const ok=await exclusive(async()=>{
      await storeForest({kind:"settle-forest",run:s});
      const reward=forestLedger?.endless.find(r=>r.id===s.recordId);
      say("森林无尽已结束。本次额外获得 "+(reward?.dust??0)+" 星尘，不重复计星。");
      find("chapter-forest-settle-retry")?.remove();
    });
    forestSettlementError=!ok;
    settling=false;paintWorld();
  }
  async function exclusive(fn:()=>void|Promise<void>) {
    if(locked())return false;
    busy=true;scene.clearQueuedInput();paintCamp();
    try{await fn();return true;}
    catch(err){say(err instanceof Error?err.message:String(err));return false;}
    finally{busy=false;paintCamp();paintWorld();}
  }
  function returnCamp() {
    music?.leave();feedback?.stopVoices();
    scene.paused=true;scene.showWorld=false;touch.reset();touch.setActive(false);world=undefined;carrying=false;forestSettlementError=false;
    play.hidden=true;camp.hidden=false;paintCamp();
  }
  async function adopt(s:Run,continued=false) {
    music?.leave();feedback?.stopVoices();
    const run=decodeChapterRun(s,chapterLane);
    say("正在准备此关与本局选中的首领素材。");
    await scene.prepareChapterArt(run);
    world=new World(run); carrying=continued;forestSettlementError=false;shopOpen=false; settling=false; lastChoice=""; lastShop=""; choices.replaceChildren();
    if(feedback)world.chapterFeedback=new Set();
    camp.hidden=true;play.hidden=false; refreshSkills(s); touch.reset();
    scene.privateQaRoleArt=s.character;scene.setWorld(world);scene.paused=false;scene.showWorld=true;
    const actualMap=run.environment?.mapId;
    if(music&&isChapterId(actualMap))music.enter(run.recordId,actualMap);
    fitArena();
    say(continued?"从同一局的森林无尽进度继续。":"从已认领的本档进度开始。");
  }
  htmlButton("chapter-standard").onclick=()=>{mode="standard";roundMode=undefined;paintCamp();};
  htmlButton("chapter-endless").onclick=()=>{mode="endless";roundMode=undefined;paintCamp();};
  for(const [key,entry] of [["cavern",CAVERN_MULTI_MODE],["garden",GARDEN_MULTI_MODE],["castle",CASTLE_MULTI_MODE]] as const){
    htmlButton("chapter-"+key+"-multi").onclick=()=>{
      if(locked()||recurringModeFor(chapter,hero,mode)!==entry||!chapterAvailable(slot!.progress,chapter,mode))return;
      roundMode=roundMode===entry?undefined:entry;paintCamp();
    };
  }
  if(forestAccept)forestAccept.onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    await reloadSlot();
    if(!forestInProgress(forestLedger)){
      if(!slot||!canJoinForest(slot,forestLedger))throw Error("当前没有已结算的森林三星远征可继续。");
      await storeForest({kind:"continue-forest"});
    }
    if(!forestLedger?.current||!forestInProgress(forestLedger))throw Error("没有正在进行的森林挑战。");
    await adopt(forestLedger.current,true);
  });};
  htmlButton("chapter-start").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(forestInProgress(forestLedger))return;
    if(slot?.current&&!finished(slot.current)&&!window.confirm("新开将当前对局保留为本档备份。继续吗？"))return;
    const id=crypto.randomUUID().replaceAll("-","");
    await store({kind:"start",chapter,hero,mode,seed:crypto.getRandomValues(new Uint32Array(1))[0],id,roundMode});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-continue").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{await reloadSlot();if(slot?.current&&!finished(slot.current))await adopt(slot.current);});};
  htmlButton("chapter-restore").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(forestInProgress(forestLedger)||!window.confirm("将此档备份恢复为当前对局？原当前档会交换到备份。"))return;
    await store({kind:"restore-backup"});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-save").onclick=()=>{void exclusive(async()=>{
    if(world){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await saveCurrentWorld(world.s);say(carrying?"森林无尽进度已保存。":"本私有四关档已保存。");}
  });};
  htmlButton("chapter-home").onclick=()=>{void exclusive(async()=>{
    if(carrying&&world?.s.phase==="dead"&&!forestLedger?.endless.some(r=>r.id===world?.s.recordId))
      throw Error("请先重试保存本次森林无尽结算。");
    if(world&&!finished(world.s)){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await saveCurrentWorld(world.s);}
    const kept=carrying&&forestInProgress(forestLedger);
    returnCamp(); say(kept?"已回营，森林无尽可随时继续。":"已回营；旧普通与独立夹具档未更改。");
  });};
  scene.onPause=()=>{
    if(!world || busy || finished(world.s) || fenced(world.s))return;
    if(shopOpen)shopOpen=false; scene.paused=!scene.paused;
    if(scene.paused)feedback?.stopVoices();
    scene.clearQueuedInput();paintWorld();
  };
  htmlButton("chapter-pause").onclick=e=>{if(scene.paused)unlockFeedback(e);scene.onPause?.();};
  htmlButton("chapter-shop-toggle").onclick=()=>{
    if(!world||busy||world.s.phase!=="playing"||fenced(world.s))return;
    shopOpen=!shopOpen;scene.paused=shopOpen;if(shopOpen)feedback?.stopVoices();scene.clearQueuedInput();paintWorld();
  };
  find<HTMLSelectElement>("chapter-cast").onchange=e=>{
    scene.settings.desktopCast=(e.target as HTMLSelectElement).value==="indicator"?"indicator":"instant";
    scene.clearQueuedInput();
  };
  let last=0,lastRecurringArt="";
  scene.onFrame=()=>{
    if(feedback&&world?.chapterFeedback)feedback.frame(world.chapterFeedback,!scene.paused&&!busy&&!document.hidden);
    if(timestamp()-last<=120)return;
    last=timestamp();
    const s=world?.s,n=s&&recurringArtOrdinal(s);
    if(s&&n!==undefined){
      const key=s.recordId+":"+n;
      if(key!==lastRecurringArt){
        lastRecurringArt=key;
        void scene.prepareChapterArt(s);
      }
    }
    paintWorld();
  };
  scene.onPrepared=async warnings=>{
    try {
      await reloadSlot();ready=true;paintCamp();
      say(warnings.length?"已开营，部分可选资源使用替代。":withForestV2?
        "已开营（存档 v2）。此前的四关档未改；本版不读取它们。":"已开营。选择角色、关卡和模式。");
    } catch(err){say(String(err));}
  };
  game=new Phaser.Game({type:Phaser.CANVAS,parent:arena,backgroundColor:"#101b38",
    scale:{mode:Phaser.Scale.NONE,width:800,height:420},scene:[scene],
    fps:{target:60,smoothStep:false},audio:{noAudio:true},banner:false});
  const observer=new ResizeObserver(fitArena);
  observer.observe(arena);
  game.events.once(Phaser.Core.Events.DESTROY,()=>{observer.disconnect();music?.close();feedback?.close();});
}
