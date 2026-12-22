import {chapterPreview} from "./core/chapterEdition";
import {fullChapterRanks} from "./core/chapterForestTalents";
import {mountCamp,observeRun,discoveredKill,discoveredCard} from "./ui/starLibrary";
import "./ui/starCamp.css";
import { CHAPTER_COMPLETE_SHORT_QUERY, chapterShortHeight } from "./ui/chapterShortViewport";
import {paintChapterContinuationButton,stageChapterContinuationButton} from "./ui/chapterContinuationButton";
import {freshEndlessRun} from "./services/chapterFreshEndlessPayment";
import {completeChapterEdition} from "./core/chapterEdition";
import {chapterDrawPick} from "./ui/chapterDrawPick";
import { defaultChapterDisplayPrefs, readChapterDisplayPrefs, shouldPauseChapterOnBlur, writeChapterDisplayPrefs } from "./input/chapterDisplayPrefs";
import { CHAPTER_TOUCH_SLOTS, type ChapterTouchLayout, readChapterTouchLayout,
  writeChapterTouchLayout, defaultChapterTouchLayout, chapterTouchSlotOrder,
  placeChapterJoystick } from "./input/chapterTouchLayout";
import { ChapterDesktopKeys, CHAPTER_KEY_ACTIONS, CHAPTER_KEY_OPTIONS, chapterKeyLabel,
  readChapterKeyBindings, writeChapterKeyBindings, plainChapterKeyboard, chapterKeyboardBlocked } from "./input/chapterDesktopKeys";
import { chapterForgeBatchQuote, chapterWeaponToggles, type ChapterShopQuote } from "./core/chapterShopActions";
import { chapterShopCanToggle } from "./ui/chapterShopInput";
import { chapterSkillQuotes } from "./core/chapterSkillGrowth";
import { chapterQQuote } from "./core/chapterSkillTrial";
import {masteryNaturalMode} from "./core/privateMasteryMode";
import type {StarCutScope} from "./core/forestStarCut";
import {paidRoleStageLimit, ROLE_ENDLESS_MAX_WAVE} from "./core/chapterRules";
import {paidChapterTerminal} from "./services/chapterPaidContinuation";
import Phaser from "phaser";
import { CHAPTER_V2_BUILD_MODE } from "./core/chapterCardEdition";
import { CAVERN_MULTI_MODE, GARDEN_MULTI_MODE, CASTLE_MULTI_MODE, recurringCapForStop, recurringModeFor, recurringChapter, chapterRecurringState, supportsChapterForestPool,
  canResumeCross24, isChapterId, chapterCrossState, chapterCrossStop, chapterModeScope, chapterTerminal, type ChapterRoundMode, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES, type ChapterHero, type ChapterId } from "./core/chapterRules";
import { chapterAvailable, chapterBest, chapterResult } from "./core/chapterProgress";
import { chapterResultDetails, paintChapterResultDetails } from "./ui/chapterResultDetails";
import { appendChapterOfferNote, chapterDrawNote, chapterForgeNote, chapterEquippedWeaponNote } from "./ui/chapterOfferNotes";
import { chapterSettlementCue } from "./core/chapterFeedbackCues";
import { castleBellStatusText } from "./core/castleBells";
import { feiyeExtraQ } from "./core/forestFeiyeState";
import { forestRRecastLocked, forestTabooStage } from "./core/forestCooldownCards";
import { forestDashReady, forestDashStock } from "./core/forestMobilityCards";
import { hasForestSoulReturn } from "./core/forestRevivalCards";
import { buy, forge, price } from "./core/market";
import { chapterWeaponClickGuard, chapterWeaponQuotes } from "./core/chapterUniversalShop";
import { chapterRerollQuotes, chapterTalentPath, chapterTalentSpend, CHAPTER_REWRITE_COST, CHAPTER_TALENT_MAX_SPEND, CHAPTER_ARMAMENT_MAX_SPEND, CHAPTER_GUARDIAN_MAX_SPEND, CHAPTER_CONSTELLATION_MAX_SPEND, type ChapterForestTalent,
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
  cappedChapterRecord, settledChapterRecord, decodeChapterRun, readChapterSlot, updateChapterSlot,
  readChapterCavernPair, updateChapterEditionPair, updateChapterGardenPair, updateChapterCastlePair, type ChapterEditionSnapshot, type ChapterSlot, type ChapterStorageLane,
} from "./services/chapterQaStorage";
import { canJoinForest, forestDust, forestInProgress, type ForestAction, type ForestLedger } from "./services/chapterForestContinuation";
import { canJoinCavern, cavernDust, cavernInProgress, type CavernLedger } from "./services/chapterCavernContinuation";
import { canJoinGarden, gardenDust, gardenInProgress, type GardenLedger } from "./services/chapterGardenContinuation";

import { canJoinCastle, castleDust, castleInProgress, type CastleLedger } from "./services/chapterCastleContinuation";

type PaidHost="cavern"|"garden"|"castle";
const paidStageLabel=(host:Parameters<typeof paidRoleStageLimit>[0],s:Run|undefined)=>{
  const max=paidRoleStageLimit(host,s);
  return max===ROLE_ENDLESS_MAX_WAVE?"连续无尽":"本阶段到第"+max+"波";
};
const paidLabel=(host:PaidHost)=>host==="castle"?"城堡":host==="garden"?"庭院":"洞窟";

const find=<T extends HTMLElement=HTMLElement>(id:string)=>document.querySelector<T>("#"+id)!;
const notice=find<HTMLOutputElement>("chapter-notice");
const naturalMastery=masteryNaturalMode();
const withForestV2=naturalMastery||import.meta.env.MODE===CHAPTER_V2_BUILD_MODE;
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
    storage=withForestV2?{getItem:key=>prefs.getItem(key+(completeChapterEdition()?":chapters-complete-v1":naturalMastery?":mastery-natural-qa":":forest-v2")),setItem:(key,value)=>prefs.setItem(key+(completeChapterEdition()?":chapters-complete-v1":naturalMastery?":mastery-natural-qa":":forest-v2"),value)}:prefs;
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
  let displayPrefs=readChapterDisplayPrefs(completeChapterEdition()?storage:undefined);
  scene.settings={...DEFAULT_SETTINGS,shake:displayPrefs.shake};
  const arena=find("chapter-game"), camp=find("chapter-camp"), play=find("chapter-play");
  const schools=find("chapter-skills"), choices=find("chapter-choice"), shop=find("chapter-shop"), stats=find("chapter-runtime");
  const shortHud=find("chapter-short-hud");
  const campResult=find<HTMLDetailsElement>("chapter-camp-result"),liveResult=find("chapter-live-result");
  let lastCampResult="",lastLiveResult="";
  function showCampResult(){
    const key=String(slot?.revision??"");
    if(key===lastCampResult)return;
    lastCampResult=key;
    const latest=chapterResultDetails(slot,forestLedger,undefined,false,{ledger:caveLedger},{ledger:gardenLedger},{ledger:castleLedger});
    campResult.hidden=!latest;
    paintChapterResultDetails(find("chapter-camp-result-body"),latest);
  }
  function showLiveResult(s?:Run){
    const key=s&&finished(s)?[s.recordId,s.mode,s.phase,slot?.revision,carrying,caveCarrying,gardenCarrying,castleCarrying].join(":"):"";
    if(key===lastLiveResult)return;
    lastLiveResult=key;
    paintChapterResultDetails(liveResult,key?chapterResultDetails(slot,forestLedger,s,carrying,{ledger:caveLedger,carrying:caveCarrying},{ledger:gardenLedger,carrying:gardenCarrying},{ledger:castleLedger,carrying:castleCarrying}):undefined);
  }
  const shortMedia=completeChapterEdition()?window.matchMedia(CHAPTER_COMPLETE_SHORT_QUERY):undefined;
  const updateShortViewport=()=>{
    const height=chapterShortHeight(shortMedia?.matches??false,window.visualViewport?.height??window.innerHeight);
    const root=document.documentElement;
    root.classList.toggle("chapter-complete-short",height!==undefined);
    if(height===undefined)root.style.removeProperty("--chapter-short-height");
    else if(root.style.getPropertyValue("--chapter-short-height")!==height+"px")
      root.style.setProperty("--chapter-short-height",height+"px");
  };
  if(shortMedia){
    updateShortViewport();
    shortMedia.addEventListener("change",updateShortViewport);
    window.addEventListener("resize",updateShortViewport);
    window.visualViewport?.addEventListener("resize",updateShortViewport);
  }
  let game:Phaser.Game|undefined;
  // The camp hides the arena. Phaser's automatic RESIZE mode can otherwise
  // treat that legitimate hidden state as a permanent zero-sized surface.
  const fitArena=()=>{
    const canvas=game?.canvas, width=arena.clientWidth, height=arena.clientHeight;
    if(withForestV2&&width&&height)applyTouchPlacement(width,height);
    if(!canvas || !width || !height || (canvas.width===width && canvas.height===height))return;
    game!.scale.resize(width,height);
  };
  let slot:ChapterSlot|undefined, world:World|undefined, ready=false, busy=false, settling=false;
  let forestLedger:ForestLedger|undefined, caveLedger:CavernLedger|undefined;
  let carrying=false, forestSettlementError=false;
  let caveCarrying=false, caveStandard=false, gardenCarrying=false, gardenStandard=false, castleCarrying=false, castleStandard=false;
  let caveSettlementError=false;
  let gardenLedger:GardenLedger|undefined;
  const activeGarden=()=>!!gardenLedger&&gardenInProgress(gardenLedger);
  let castleLedger:CastleLedger|undefined;
  const activeCastle=()=>!!castleLedger&&castleInProgress(castleLedger);
  const paidCarrying=()=>caveCarrying||gardenCarrying||castleCarrying;
  const thisPaidTerminal=(s:Run)=>paidCarrying()?paidChapterTerminal(s):chapterTerminal(s);
  const paidStandard=()=>caveStandard||gardenStandard||castleStandard;
  const runPaidHost=(s:Run):PaidHost=>s.environment?.mapId==="castle"?"castle":s.environment?.mapId==="garden"?"garden":"cavern";
  const paidLedger=(host:PaidHost)=>host==="castle"?castleLedger:host==="garden"?gardenLedger:caveLedger;
  let failedFreshSettlementId:string|undefined;
  const freshReceipt=(s:Run)=>(s.environment?.mapId==="forest"?forestLedger:paidLedger(runPaidHost(s)))?.fresh?.find(r=>r.id===s.recordId);
  const activePaid=(host:PaidHost)=>host==="castle"?activeCastle():host==="garden"?activeGarden():activeCave();
  const hasPaidActive=()=>activeCave()||activeGarden()||activeCastle();
  const canJoinPaid=(host:PaidHost)=>host==="castle"?canJoinCastle(slot,castleLedger):
    host==="garden"?canJoinGarden(slot,gardenLedger):canJoinCavern(slot,caveLedger);
  const activeCave=()=>!!caveLedger&&cavernInProgress(caveLedger);
  let chapter:ChapterId="forest", hero:ChapterHero="ranger", mode:Mode="standard";
  let roundMode:ChapterRoundMode|undefined;
  let shopOpen=false, lastChoice="", lastShop="", lastHealth="", lastProfile=-1;
  const buyUniversal=chapterWeaponClickGuard();
  const grade=["","一阶","二阶","三阶"] as const;
  const touch=new TouchControls(()=>world?.s,()=>scene.game?.canvas,
    ()=>({x:scene.scale.width,y:scene.scale.height}),()=>{});
  scene.touch=touch; touch.configure();
  let touchLayout=readChapterTouchLayout(completeChapterEdition()?storage:undefined), placementKey="";
  const touchField=find("chapter-field"),joyButton=find("chapter-joy");
  function applyTouchPlacement(width:number,height:number){
    const wantsCustom=touchLayout.stick!=="near"||touchLayout.size!=="normal";
    const geometry=wantsCustom?placeChapterJoystick(width,height,touchLayout):undefined;
    const key=geometry?geometry.left+":"+geometry.bottom+":"+geometry.size:"default";
    if(key===placementKey)return;
    placementKey=key;touch.reset();
    if(geometry){
      joyButton.style.setProperty("--chapter-stick-left",geometry.left+"px");
      joyButton.style.setProperty("--chapter-stick-bottom",geometry.bottom+"px");
      joyButton.style.setProperty("--chapter-stick-size",geometry.size+"px");
    }else for(const prop of ["left","bottom","size"])joyButton.style.removeProperty("--chapter-stick-"+prop);
    touchField.classList.toggle("chapter-custom-stick",!!geometry);
    // The edge-warning renderer observes these class changes and reads real control rectangles.
    touchField.classList.toggle("chapter-touch-inset-wide",!!geometry&&touchLayout.stick==="wide");
    touchField.classList.toggle("chapter-touch-inset-right",!!geometry&&touchLayout.stick==="right");
  }
  function applyTouchOrder(){
    schools.classList.toggle("chapter-touch-large",touchLayout.size==="large");
    schools.classList.toggle("chapter-touch-compact",touchLayout.size==="compact");
    const buttons=CHAPTER_TOUCH_SLOTS.map((slot,i)=>schools.querySelector(slot==="dash"?"[data-dash]":"[data-skill-slot='"+i+"']"));
    const desired=(touch.enabled?touchLayout.order:CHAPTER_TOUCH_SLOTS).map(slot=>buttons[CHAPTER_TOUCH_SLOTS.indexOf(slot)]);
    if(desired.every((b):b is Element=>!!b)&&desired.some((b,i)=>schools.children[i]!==b))
      schools.append(...desired);
  }
  const htmlButton=(id:string)=>find<HTMLButtonElement>(id);
  const say=(message:string)=>{ notice.textContent=message; };
  const locked=()=>!ready || !slot || busy;
  const finished=(s:Run|undefined)=>!!s&&(thisPaidTerminal(s)||cappedChapterRecord(slot,s));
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
  const caveCamp=withForestV2?document.createElement("section"):undefined;
  const caveMessage=withForestV2?document.createElement("p"):undefined;
  let caveAccept:HTMLButtonElement|undefined;
  const gardenCamp=withForestV2?document.createElement("section"):undefined;
  const gardenMessage=withForestV2?document.createElement("p"):undefined;
  let gardenAccept:HTMLButtonElement|undefined;
  const castleCamp=withForestV2?document.createElement("section"):undefined;
  const castleMessage=withForestV2?document.createElement("p"):undefined;
  let castleAccept:HTMLButtonElement|undefined;
  const talentSection=find<HTMLDetailsElement>("chapter-talents");
  type TalentChoice={revision:number;focus:string}&
    ({kind:"train";key:ChapterForestTalent;rank:number;fee:number}|{kind:"reset";refund:number});
  let talentConfirm:TalentChoice|undefined;
  let talentPaintKey="";
  if(withForestV2)talentSection.hidden=false;
  function chooseTalent(choice:TalentChoice){
    talentConfirm=choice;
    paintCamp();htmlButton("chapter-talent-cancel").focus({preventScroll:true});
  }
  function paintTalents(){
    if(!withForestV2||!slot||!forestLedger)return;
    const forestEarned=forestDust(forestLedger), caveEarned=caveLedger?cavernDust(caveLedger):0;
    const gardenEarned=gardenLedger?gardenDust(gardenLedger):0;
    const castleEarned=castleLedger?castleDust(castleLedger):0;
    const earned=forestEarned+caveEarned+gardenEarned+castleEarned, spent=chapterTalentSpend(forestLedger.talents??{});
    const ranks=chapterPreview()?fullChapterRanks():forestLedger.talents??{};
    const expeditionRows=chapterTalentPath(ranks,earned);
    const armamentRows=chapterTalentPath(ranks,earned,"armament");
    const guardianRows=chapterTalentPath(ranks,earned,"guardian");
    const key=[slot.revision,busy,talentConfirm?.kind,talentConfirm?.kind==="train"?talentConfirm.key:"",
      !!world].join(":");
    if(key===talentPaintKey)return;
    talentPaintKey=key;
    const unavailable=()=>locked()||hasPaidActive()||!!world;
    find("chapter-talent-balance").textContent="可用星尘 "+(earned-spent)+" · 累计获得 "+earned+"（森林 "+forestEarned+"，洞窟 "+caveEarned+(gardenEarned>0?"，庭院 "+gardenEarned:"")+(castleEarned>0?"，城堡 "+castleEarned:"")+"）"+(spent?" · 已投入 "+spent:"");
    find("chapter-talent-scope").textContent="四关新开局生效；已开局和同局续战保留原天赋。命运改写最短 "+CHAPTER_REWRITE_COST+
      " 星尘；远征全满 "+CHAPTER_TALENT_MAX_SPEND+"，武装 "+CHAPTER_ARMAMENT_MAX_SPEND+"，守护 "+CHAPTER_GUARDIAN_MAX_SPEND+
      "，总计 "+CHAPTER_CONSTELLATION_MAX_SPEND+" 星尘。";
    if(chapterPreview()){
      find("chapter-talent-balance").textContent="开发版 · 全部天赋已满级";
      find("chapter-talent-scope").textContent="新开局自动生效，不消耗星尘。";
    }
    const item=(row:typeof expeditionRows[number])=>{
      const li=document.createElement("li"), effect=document.createElement("small");
      const id="chapter-talent-"+row.key;
      const offer=row.state==="learned"?"已满级":"下一级 "+row.fee+" 星尘"+
        (row.state==="locked"?" · 先点亮「"+row.previous+"」1 级":row.state==="unfunded"?" · 星尘不足":"");
      const button=addButton(row.name+" · "+row.rank+"/"+row.max+" 级 · "+offer,()=>{
        if(unavailable()||talentConfirm||row.state!=="ready"||!slot)return;
        chooseTalent({kind:"train",key:row.key,rank:row.rank+1,fee:row.fee,revision:slot.revision,focus:id});
      },id);
      button.disabled=unavailable()||!!talentConfirm||row.state!=="ready";
      li.dataset.track=row.branch;
      effect.textContent=row.branch+" · "+(row.max>1?"每级：":"")+row.effect;li.append(button,effect);return li;
    };
    find("chapter-talent-list").replaceChildren(...expeditionRows.map(item));
    find("chapter-talent-armament-list").replaceChildren(...armamentRows.map(item));
    find("chapter-talent-guardian-list").replaceChildren(...guardianRows.map(item));
    const reset=htmlButton("chapter-talent-reset");
    reset.hidden=chapterPreview();
    reset.textContent=spent?"免费洗点 · 返还 "+spent+" 星尘":"免费洗点 · 暂无投入";
    reset.disabled=unavailable()||!!talentConfirm||!spent;
    reset.onclick=()=>{
      if(unavailable()||talentConfirm||!spent||!slot)return;
      chooseTalent({kind:"reset",refund:spent,revision:slot.revision,focus:reset.id});
    };
    const confirm=find("chapter-talent-confirmation"), pending=talentConfirm;
    const target=pending?.kind==="train"?[...expeditionRows,...armamentRows,...guardianRows].find(row=>row.key===pending.key):undefined;
    confirm.hidden=!pending||pending.kind==="train"&&!target;
    confirm.replaceChildren();
    if(!pending||confirm.hidden)return;
    const accept=addButton(pending.kind==="reset"?"确认洗点":"确认点亮",()=>{void exclusive(async()=>{
      if(talentConfirm!==pending||slot?.revision!==pending.revision||world||hasPaidActive())
        throw Error("确认已失效，请重新选择。");
      try{
        const command=pending.kind==="reset"?{kind:"reset-forest-talents" as const}:
          {kind:"train-forest-talent" as const,talent:pending.key};
        acceptEdition(await updateChapterEditionPair(pending.revision,command));
      }catch(err){
        talentConfirm=undefined;
        await reloadSlot();throw err;
      }
      talentConfirm=undefined;
      say(pending.kind==="reset"?"已返还 "+pending.refund+" 星尘，已开局不受影响。":
        "「"+target!.name+"」已升至 "+pending.rank+" 级，下一场四关新局生效。");
    }).then(ok=>{if(ok)talentSection.querySelector<HTMLElement>("summary")?.focus({preventScroll:true});});},"chapter-talent-confirm");
    const cancel=addButton("取消",()=>{
      if(busy||talentConfirm!==pending)return;
      talentConfirm=undefined;paintCamp();htmlButton(pending.focus).focus({preventScroll:true});
    },"chapter-talent-cancel");
    accept.disabled=cancel.disabled=unavailable();
    const message=document.createElement("p");
    message.textContent=pending.kind==="reset"?"免费洗点并返还 "+pending.refund+" 星尘？不会改动已开局或战绩。":
      "花 "+pending.fee+" 星尘将「"+target!.name+"」升至 "+pending.rank+" 级？";
    confirm.append(message,accept,cancel);
  }
  if(forestCamp&&forestMessage){
    forestCamp.setAttribute("aria-label","森林三星接续");
    forestMessage.id="chapter-forest-status";forestMessage.setAttribute("aria-live","polite");
    forestAccept=addButton("继续挑战",()=>{},"chapter-forest-continue");
    stageChapterContinuationButton(forestAccept);
    forestAccept.setAttribute("aria-describedby",forestMessage.id);
    forestCamp.append(forestMessage,forestAccept);
    htmlButton("chapter-start").parentElement?.after(forestCamp);
  }
  if(caveCamp&&caveMessage){
    caveCamp.setAttribute("aria-label","洞窟同局无尽接续");
    caveMessage.id="chapter-cavern-status";caveMessage.setAttribute("aria-live","polite");
    caveAccept=addButton("同局满血继续",()=>{},"chapter-cavern-continue");
    stageChapterContinuationButton(caveAccept);
    caveAccept.setAttribute("aria-describedby",caveMessage.id);
    caveCamp.append(caveMessage,caveAccept);
    (forestCamp??htmlButton("chapter-start").parentElement)?.after(caveCamp);
  }
  if(gardenCamp&&gardenMessage){
    gardenCamp.setAttribute("aria-label","庭院同局无尽接续");
    gardenMessage.id="chapter-garden-status";gardenMessage.setAttribute("aria-live","polite");
    gardenAccept=addButton("同局满血继续",()=>{},"chapter-garden-continue");
    stageChapterContinuationButton(gardenAccept);
    gardenAccept.setAttribute("aria-describedby",gardenMessage.id);
    gardenCamp.append(gardenMessage,gardenAccept);
    (caveCamp??forestCamp??htmlButton("chapter-start").parentElement)?.after(gardenCamp);
  }
  if(castleCamp&&castleMessage){
    castleCamp.setAttribute("aria-label","城堡同局无尽接续");
    castleMessage.id="chapter-castle-status";castleMessage.setAttribute("aria-live","polite");
    castleAccept=addButton("同局满血继续",()=>{},"chapter-castle-continue");
    stageChapterContinuationButton(castleAccept);
    castleAccept.setAttribute("aria-describedby",castleMessage.id);
    castleCamp.append(castleMessage,castleAccept);
    (gardenCamp??caveCamp??forestCamp??htmlButton("chapter-start").parentElement)?.after(castleCamp);
  }
  const maps=new Map(PRIVATE_CHAPTERS.map((id)=>{
    const b=addButton(mapDefinition(id).name,()=>{chapter=id;roundMode=undefined;paintCamp();},"chapter-map-"+id);
    find("chapter-maps").append(b); return [id,b] as const;
  }));
  const heroButtons=new Map(PRIVATE_CHAPTER_HEROES.map((id)=>{
    const b=addButton(name(id),()=>{hero=id;roundMode=undefined;paintCamp();},"chapter-hero-"+id);
    find("chapter-heroes").append(b); return [id,b] as const;
  }));
  const updateCamp=completeChapterEdition()?mountCamp(camp):undefined;
  function paintCamp() {
    updateCamp?.(hero,chapter,slot?.progress);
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
    const caveActive=activeCave(), gardenActive=activeGarden(), castleActive=activeCastle(), paidActive=caveActive||gardenActive||castleActive;
    start.disabled=locked()||!available||forestActive||paidActive||!!talentConfirm;
    start.textContent=roundMode===CAVERN_MULTI_MODE?"从第1波新开洞窟多轮":
      roundMode===GARDEN_MULTI_MODE?"从第1波新开庭院多轮":roundMode===CASTLE_MULTI_MODE?"从第1波新开城堡多轮":updateCamp?"✦  开始冒险  ✦":"从第1波新开";
    find("chapter-mode-scope").textContent=chapterModeScope(chapter,hero,mode,available,roundMode)+
      (withForestV2?(" 存档 v2：从新档开始，不读取或改动旧版存档。"+
        (supportsChapterForestPool(chapter,hero)?(available?
          " 此森林新局可获得歼灭模式、双重奏及生命系列三张牌。":" 按原星级条件解锁后，森林新局可获得本版两张新牌。"):
          " 此关或角色的牌池不变。")):"");
    htmlButton("chapter-continue").disabled=locked()||paidActive||!!talentConfirm||!slot?.current||finished(slot.current);
    htmlButton("chapter-restore").disabled=locked()||!!talentConfirm||forestActive||paidActive||!slot?.backup||finished(slot.backup)||settledChapterRecord(slot,slot.backup);
    if(forestMessage&&forestAccept){
      const canJoin=!!slot&&canJoinForest(slot,forestLedger);
      paintChapterContinuationButton(forestAccept,{ready:ready&&!!slot,eligible:canJoin,active:forestActive,blocked:locked()||paidActive||!!talentConfirm,
        label:forestActive?"继续森林无尽":"同一局继续挑战"});
      const reward=forestLedger?.endless.at(-1);
      forestMessage.textContent=forestLedger?
        "森林星尘："+forestDust(forestLedger)+(forestActive?
        "。接续进度已保留；请先完成此挑战，再新开或恢复其他档。":canJoin?
        "。本局已获三星；可保留角色、装备、金币与进度并满血进入无尽。":
        reward?"。上一次接续额外获得 "+reward.dust+"，不重复计星。":"。仅新开的森林标准局可获得接续资格。"):"";
    }
    if(caveCamp&&caveMessage&&caveAccept){
      const eligible=canJoinCavern(slot,caveLedger), receipt=caveLedger?.receipts.at(-1);
      const standard=caveLedger?.standard.find(r=>r.id===slot?.current?.recordId);
      caveCamp.hidden=!eligible&&!caveActive&&!receipt&&!standard;
      paintChapterContinuationButton(caveAccept,{ready:ready&&!!slot,eligible:eligible,active:caveActive,blocked:locked()||!!talentConfirm||forestActive||gardenActive||castleActive,
        label:caveActive?"继续洞窟无尽":"同局满血继续"});
      caveMessage.textContent=caveActive?"洞窟接续已保留（"+paidStageLabel("cavern",caveLedger?.current)+"）。可随时继续；结束前不能新开或恢复其他档。":
        receipt&&receipt.id===standard?.id?"洞窟无尽已结算。本次额外星尘 +"+receipt.dust+"，不重复计星。":
        standard?"洞窟标准已结算。本局星尘 +"+standard.dust+(eligible?"；可保留装备与进度，满血进入同局无尽（"+paidStageLabel("cavern",slot?.current)+"）。":"。"):
        receipt?"上次洞窟无尽获得额外星尘 +"+receipt.dust+"。":"";
    }
    if(gardenCamp&&gardenMessage&&gardenAccept){
      const eligible=canJoinGarden(slot,gardenLedger), receipt=gardenLedger?.receipts.at(-1);
      const standard=gardenLedger?.standard.find(r=>r.id===slot?.current?.recordId);
      gardenCamp.hidden=!eligible&&!gardenActive&&!receipt&&!standard;
      paintChapterContinuationButton(gardenAccept,{ready:ready&&!!slot,eligible:eligible,active:gardenActive,blocked:locked()||!!talentConfirm||forestActive||caveActive||castleActive,
        label:gardenActive?"继续庭院无尽":"同局满血继续"});
      gardenMessage.textContent=gardenActive?"庭院接续已保留。可随时继续；结束前不能新开或恢复其他档。":
        receipt&&receipt.id===standard?.id?"庭院无尽已结算。本次额外星尘 +"+receipt.dust+"，不重复计星。":
        standard?"庭院标准已结算。本局星尘 +"+standard.dust+(eligible?"；可保留装备与进度，满血进入同局无尽（"+paidStageLabel("garden",slot?.current)+"）。":"。"):
        receipt?"上次庭院无尽获得额外星尘 +"+receipt.dust+"。":"";
    }
    if(castleCamp&&castleMessage&&castleAccept){
      const eligible=canJoinCastle(slot,castleLedger), receipt=castleLedger?.receipts.at(-1);
      const standard=castleLedger?.standard.find(r=>r.id===slot?.current?.recordId);
      castleCamp.hidden=!eligible&&!castleActive&&!receipt&&!standard;
      paintChapterContinuationButton(castleAccept,{ready:ready&&!!slot,eligible:eligible,active:castleActive,blocked:locked()||!!talentConfirm||forestActive||caveActive||gardenActive,
        label:castleActive?"继续城堡无尽":"同局满血继续"});
      castleMessage.textContent=castleActive?"城堡接续已保留（"+paidStageLabel("castle",castleLedger?.current)+"）。可随时继续；结束前不能新开或恢复其他档。":
        receipt&&receipt.id===standard?.id?"城堡无尽已结算。本次额外星尘 +"+receipt.dust+"，不重复计星。":
        standard?"城堡标准已结算。本局星尘 +"+standard.dust+(eligible?"；可保留装备与进度，满血进入同局无尽（"+paidStageLabel("castle",slot?.current)+"）。":"。"):
        receipt?"上次城堡无尽获得额外星尘 +"+receipt.dust+"。":"";
    }
    paintTalents();
    showCampResult();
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
      b.append(key+(skill?" · "+skill.name+(skill.level>1?" "+skill.level+"级":""):""));
      const cd=document.createElement("b");cd.id="chapter-cd-"+i;b.append(cd); return b;
    }));
    if(completeChapterEdition())applyTouchOrder();
  }
  function rerollOption(s:Run,quote:ChapterRerollQuote,button:HTMLButtonElement){
    if(!withForestV2||!slot||busy||world?.s!==s||finished(s)||fenced(s)||
      (quote.kind==="forge"?(!shopOpen||!scene.paused):shopOpen))return;
    const returnFocus=document.activeElement===button,revision=slot.revision;
    const owner=castleCarrying?"castle":gardenCarrying?"garden":caveCarrying?"cavern":carrying?"continuation":"campaign";
    void exclusive(async()=>{
      const next=await updateChapterEditionPair(revision,{kind:"reroll-chapter",run:s,quote});
      const committed=next[owner].current;
      if(!committed?.journey||committed.recordId!==s.recordId)throw Error("重抽存档没有返回当前对局。");
      acceptEdition(next);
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
  let openNaturalStarCut:((index:number)=>Promise<boolean>)|undefined;
  function drawChoices(s:Run) {
    const ids=s.phase==="upgrade"?s.choices:[];
    const key=ids.length?ids.join(",")+":"+s.journey?.rerolled.join(",")+":"+s.rng:"";
    if(key===lastChoice)return;
    lastChoice=key;
    const redraw=withForestV2&&ids.length?chapterRerollQuotes(s,"draw"):[];
    const scroll=choices.scrollTop;
    choices.replaceChildren(...ids.map((id,i)=>{
      const pick=chapterDrawPick(s,id,i,()=>({
        busy,current:world?.s,choose:option=>{const ok=world?.choose(option)??false;if(ok&&updateCamp)discoveredCard(option);return ok;},paint:paintWorld,
        preview:naturalMastery?openNaturalStarCut:undefined,
      }));
      const b=addButton(FOREST_CARDS.get(id)?.name??UPGRADES.find(u=>u.id===id)?.name??id,()=>{void pick();},"chapter-draw-pick-"+i);
      appendChapterOfferNote(b,chapterDrawNote(s,id));
      return redraw[i]?rerollRow(s,b,redraw[i]):b;
    }));
    choices.scrollTop=scroll;
  }
  function commitShopAction(s:Run,quote:ChapterShopQuote,focusId:string){
    if(!completeChapterEdition()||!slot||busy||world?.s!==s||!shopOpen||!scene.paused||finished(s)||fenced(s))return;
    const owner=castleCarrying?"castle":gardenCarrying?"garden":caveCarrying?"cavern":carrying?"continuation":"campaign";
    const revision=slot.revision, keepFocus=document.activeElement?.id===focusId;
    void exclusive(async()=>{
      const next=await updateChapterEditionPair(revision,{kind:"chapter-shop",run:s,quote});
      const committed=next[owner].current;
      if(!committed?.journey||committed.recordId!==s.recordId)throw Error("星铺操作未返回当前对局。");
      acceptEdition(next);
      // Install only shop-owned state; preserve active combat objects and the scene.
      const forged=committed.journey.rolls-s.journey!.rolls;
      s.journey=committed.journey;s.player=committed.player;s.rng=committed.rng;s.deck=committed.deck;
      lastShop="";say(quote.kind==="forge-batch"?"本次完成 "+forged+" 次锻体并保存。":"通用武器配置已保存。");paintWorld();
    }).then(ok=>{if(ok&&keepFocus){
      const target=htmlButton(focusId);
      (target&&!target.disabled?target:htmlButton("chapter-shop-toggle"))?.focus({preventScroll:true});
    }});
  }
  function drawShop(s:Run) {
    shop.hidden=!shopOpen;
    if(!shopOpen)return;
    const j=s.journey!, universal=chapterWeaponQuotes(s), q=chapterQQuote(s), trialSkills=chapterSkillQuotes(s);
    const toggles=completeChapterEdition()?chapterWeaponToggles(s):[];
    const key=toggles.map(x=>x.quote.id+"."+x.quote.enabled+"."+x.ready).join(",")+":"+j.gold+":"+j.offers.map(c=>c.id+"."+c.layers).join(",")+":"+j.changed.join(",")+":"+s.rng+":"+
      universal.map(x=>x.id+"."+x.tier+"."+x.cost).join(",")+":"+(q?.cost??"")+":"+trialSkills.map(x=>x.stage+"."+x.from).join(",");
    if(key===lastShop)return;lastShop=key;
    const redraw=withForestV2?chapterRerollQuotes(s,"forge"):[];
    const tools:HTMLElement[]=j.offers.map((c,i)=>{
      const b=addButton((FOREST_CARDS.get(c.id)?.name??c.id)+" "+c.layers+"层 · "+price(s)+"金",()=>{
        if(!busy&&shopOpen&&scene.paused&&world?.s===s&&forge(s,i)){lastShop="";paintWorld();}
      },"chapter-forge-pick-"+i);
      appendChapterOfferNote(b,chapterForgeNote(s,i));
      b.disabled=j.gold<price(s);return redraw[i]?rerollRow(s,b,redraw[i]):b;
    });
    const weapon=forestCharacter(s.character)?.weapon;
    if(weapon){
      const b=addButton("强化职业武器 · "+price(s,weapon)+"金",()=>{if(!busy&&shopOpen&&scene.paused&&world?.s===s&&buy(s,weapon)){lastShop="";paintWorld();}});
      b.disabled=j.gold<price(s,weapon);tools.push(b);
    }
    const content:HTMLElement[]=[...tools];
    const batch=completeChapterEdition()?chapterForgeBatchQuote(s):undefined;
    if(batch){
      const id="chapter-forge-batch";
      const b=addButton("连续锻体（最多 5 次）",()=>commitShopAction(s,batch.quote,id),id);
      appendChapterOfferNote(b,"每次取层数最高的一张；同层取左侧。每次单独扣费，负担不起或无法获得时停止。");
      b.disabled=!batch.ready||busy;content.push(b);
    }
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
        b.append(label,priceLine);
        appendChapterOfferNote(b,chapterEquippedWeaponNote(quote.id,quote.cost!==null),label.textContent+"，"+priceLine.textContent);
        b.disabled=!quote.affordable;shelf.append(b);
      }
      content.push(shelf);
    }
    if(toggles.length){
      const rack=document.createElement("section"),heading=document.createElement("h3");
      rack.className="chapter-universal-shelf";heading.textContent="通用武器配置（停用保留阶级）";rack.append(heading);
      for(const {quote,name,ready} of toggles){
        const id="chapter-toggle-"+quote.id;
        const label=quote.enabled?"启用":"停用";
        const b=addButton(label+" "+name+" · "+grade[quote.tier]+(ready?"":"（栏位已满）"),
          ()=>commitShopAction(s,quote,id),id);
        b.disabled=!ready||busy;rack.append(b);
      }
      content.push(rack);
    }
    if(withForestV2&&q){
      const b=addButton("试行招式 · "+forestSkill(s,0)?.name+" 1 → 2 · "+q.cost+" 金",()=>{
        if(!slot||!shopOpen||!scene.paused||busy||world?.s!==s||paidCarrying()||fenced(s))return;
        const revision=slot.revision;
        const hadFocus=document.activeElement===b;
        void exclusive(async()=>{
          const next=await updateChapterEditionPair(revision,{kind:"buy-chapter-q",run:s,quote:q});
          const committed=next.campaign.current;
          if(!committed?.journey||committed.recordId!==s.recordId)throw Error("未找到已保存的招式强化。");
          acceptEdition(next);
          s.player.skillLevels[s.player.skills[0]]=committed.player.skillLevels[s.player.skills[0]];
          s.journey!.gold=committed.journey.gold;
          lastShop="";refreshSkills(s);say("Q 已强化至二级，已保存。");
        }).then(ok=>{if(ok&&hadFocus)find("chapter-shop-toggle")?.focus({preventScroll:true});});
      },"chapter-q-trial-buy");
      b.disabled=busy||j.gold<q.cost;
      appendChapterOfferNote(b,"仅本局一次；已发射或已蓄势的招式仍按原等级结算。");
      content.push(b);
    }
    if(withForestV2)for(const quote of trialSkills){
      const stage=quote.stage, id="chapter-skill-trial-"+stage;
      const label=stage==="advance"?"试行进阶 · "+quote.name:
        "试行招式 · "+["Q","E","R"][stage]+" "+quote.name+" "+quote.from+" → "+(quote.from+1);
      const b=addButton(label+" · "+quote.cost+" 金",()=>{
        if(!slot||!shopOpen||!scene.paused||busy||world?.s!==s||paidCarrying()||fenced(s))return;
        const revision=slot.revision, hadFocus=document.activeElement===b;
        void exclusive(async()=>{
          const next=await updateChapterEditionPair(revision,{kind:"buy-chapter-skill",run:s,quote});
          const committed=next.campaign.current;
          if(!committed?.journey||!committed.forestedCombat||!s.forestedCombat||committed.recordId!==s.recordId)
            throw Error("未找到已保存的招式成长。");
          acceptEdition(next);
          s.forestedCombat.advanced=committed.forestedCombat.advanced;
          if(stage!=="advance")s.player.skillLevels[s.player.skills[stage]]=committed.player.skillLevels[committed.player.skills[stage]];
          s.journey!.gold=committed.journey.gold;
          lastShop="";refreshSkills(s);say(label+" 已保存。");
        }).then(ok=>{if(ok&&hadFocus)find("chapter-shop-toggle")?.focus({preventScroll:true});});
      },id);
      b.disabled=busy||j.gold<quote.cost;
      appendChapterOfferNote(b,stage==="advance"?"本局一次，原型进阶参数待平衡。":"只影响后续施放，已发射或已蓄势的招式不变。");
      content.push(b);
    }
    content.push(addButton("关闭星铺",()=>{if(!busy){shopOpen=false;scene.paused=false;paintWorld();}}));
    const scroll=shop.scrollTop;
    shop.replaceChildren(...content);shop.scrollTop=scroll;
  }
  function paintWorld() {
    const s=world?.s;
    if(!s)return;
    if(updateCamp)observeRun(s);
    const inFence=fenced(s);
    music?.setAudible(!document.hidden&&!scene.paused&&!inFence&&!finished(s));
    const playing=!busy&&!scene.paused&&!inFence&&s.phase==="playing";
    touch.setActive(playing);
    const boss=s.enemies.filter(e=>e.hp>0&&e.bossOrdinal!==undefined).length;
    const bell=castleBellStatusText(s);
    const crossState=chapterCrossState(s), pending=crossState?.waiting;
    const bracket=pending==="placement"?" · 首领等待开阔位置":pending==="capacity"?" · 首领等待场内空位":crossState?.cleared?" · 跨图首领已击败":"";
    const recurring=recurringChapter(s),series=chapterRecurringState(s);
    const roundLabel=recurring?(recurring.cap===ROLE_ENDLESS_MAX_WAVE?" · 连续无尽":" · 多轮第1–"+recurring.cap+"波")+(series?" · 跨图已击败 "+(s.stats.bosses-4):""):"";
    const seriesLabel=recurring?.host==="garden"?"庭院":recurring?.host==="castle"?"城堡":"洞窟";
    const wave=s.wave?.number??1, hp=Math.ceil(s.player.hp);
    const line=mapDefinition(s.environment!.mapId).name+" · "+name(s.character)+roundLabel+" · 第 "+wave+" 波 · "+
      Math.floor(s.time)+"秒 · HP "+hp+" · "+(s.journey?.gold??0)+"金 · 活动首领 "+boss+(bell?" · "+bell:"")+bracket;
    if(lastHealth!==line){lastHealth=line;stats.textContent=line;shortHud.textContent="第 "+wave+" 波 · HP "+hp;}
    if(!paidCarrying()&&recurring&&chapterCrossStop(s)===recurring.stop)
      say(seriesLabel+"多轮挑战已完成；第"+recurring.cap+"波结算一次、不计星，第"+(recurring.cap+1)+"波及之后未开放。");
    else if(!paidCarrying()&&chapterCrossStop(s))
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
    drawChoices(s);drawShop(s);showLiveResult(s);
    if(paidCarrying()||paidStandard()){
      if(thisPaidTerminal(s)){
        paintPaidTerminal(s);
        return;
      }
    }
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
    if(terminal&&freshEndlessRun(s)&&failedFreshSettlementId===terminal.id){
      const retryId="chapter-fresh-settle-retry";
      if(!find(retryId))choices.append(addButton("重试保存结算",()=>{
        failedFreshSettlementId=undefined;find(retryId)?.remove();paintWorld();
      },retryId));
      return;
    }
    if(terminal && !settling && !slot?.progress.results.some(row=>row.id===terminal.id)) {
      settling=true;
      void exclusive(async()=>{
        const before=slot?.progress.results??[];
        await store({kind:"settle",run:s});
        if(feedback&&!document.hidden){
          const cue=chapterSettlementCue(before,slot?.progress.results??[],terminal.id);
          if(cue)feedback.playBatch([cue]);
        }
        const fresh=freshReceipt(s);
        say(fresh?"独立无尽已结算：星尘 +"+fresh.dust+"，不增加星级。":
          recurring&&terminal.supportedStop===recurring.stop?seriesLabel+"多轮第"+recurring.cap+"波只结算一次，不改变已获星级。":terminal.supportedStop?"第25波挑战已结算，不改变已获星级。":"本场 "+star(terminal.stars)+" 已结算；返回营地查看解锁。");
      })
        .then(ok=>{if(!ok&&freshEndlessRun(s))failedFreshSettlementId=terminal.id;if(ok||freshEndlessRun(s))settling=false;});
    }
  }
  function acceptEdition(pair:ChapterEditionSnapshot){
    slot=pair.campaign;forestLedger=pair.continuation;caveLedger=pair.cavern;gardenLedger=pair.garden;castleLedger=pair.castle;
  }
  async function reloadSlot(){
    if(withForestV2)acceptEdition(await readChapterCavernPair());
    else slot=await readChapterSlot(chapterLane);
  }
  async function store(command:Parameters<typeof updateChapterSlot>[1]) {
    if(!slot)throw Error("尚未读取四关存档。");
    if(withForestV2)acceptEdition(await updateChapterEditionPair(slot.revision,command));
    else slot=await updateChapterSlot(slot.revision,command,chapterLane);
  }
  async function storeForest(command:ForestAction){
    if(!withForestV2||!slot)throw Error("尚未读取森林接续。");
    acceptEdition(await updateChapterEditionPair(slot.revision,command));
  }
  async function storeCave(command:Parameters<typeof updateChapterEditionPair>[1]){
    if(!withForestV2||!slot)throw Error("尚未读取洞窟接续。");
    acceptEdition(await updateChapterEditionPair(slot.revision,command));
  }
  async function storeGarden(command:Parameters<typeof updateChapterGardenPair>[1]){
    if(!withForestV2||!slot)throw Error("尚未读取庭院接续。");
    acceptEdition(await updateChapterGardenPair(slot.revision,command));
  }
  async function storeCastle(command:Parameters<typeof updateChapterCastlePair>[1]){
    if(!withForestV2||!slot)throw Error("尚未读取城堡接续。");
    acceptEdition(await updateChapterCastlePair(slot.revision,command));
  }
  const saveCurrentWorld=(s:Run)=>castleCarrying?storeCastle({kind:"save-castle",run:s}):gardenCarrying?storeGarden({kind:"save-garden",run:s}):caveCarrying?storeCave({kind:"save-cavern",run:s}):
    carrying?storeForest({kind:"save-forest",run:s}):store({kind:"save",run:s});
  function paidReceipt(s:Run){
    const ledger=paidLedger(runPaidHost(s));
    return (paidCarrying()?ledger?.receipts:ledger?.standard)?.find(r=>r.id===s.recordId);
  }
  function paintPaidTerminal(s:Run){
    const host=runPaidHost(s), label=paidLabel(host), target="chapter-"+host;
    const paid=paidReceipt(s);
    if(!paid&&!settling&&!busy&&!caveSettlementError)void finishPaid(s);
    htmlButton("chapter-home").disabled=busy||!paid;
    let box=find<HTMLElement>(target+"-result");
    const retry=!paid&&caveSettlementError;
    const title=paid?(paidCarrying()?(paid.reason==="wave24"?label+"本阶段第24波已结束":paid.reason==="wave25"?label+"本阶段第25波已结束":paid.reason==="wave30"?label+"本阶段第30波已结束":paid.reason==="wave35"?label+"第35波挑战完成":paid.reason==="wave70"?label+"第70波挑战完成":label+"无尽已结束"):
      label+"标准 · "+star(chapterResult(s)?.stars??0)):label+"结算";
    const detail=paid?(paidCarrying()?"本次额外星尘 +":"本局标准星尘 +")+paid.dust+
      (paidCarrying()?" · 仅结算本段新增击杀，零新增星。":"。"):retry?"结算尚未写入，请重试保存。":"正在保存结算…";
    const join=!!paid&&!paidCarrying()&&canJoinPaid(host);
    const version=[title,detail,join,busy].join(":");
    if(box?.dataset.result===version)return;
    box ??=document.createElement("section");
    box.id=target+"-result";box.setAttribute("aria-label",label+"结算");
    box.dataset.result=version;
    const header=document.createElement("strong"), text=document.createElement("p");
    header.textContent=title;
    text.textContent=detail+(join?" 保留装备、金币与进度，满血继续。"+paidStageLabel(host,s)+"。":"");
    text.setAttribute("aria-live","polite");
    box.replaceChildren(header,text);
    if(join){
      const joinBtn=addButton("同局满血继续",()=>{},target+"-result-continue");
      joinBtn.onclick=e=>{unlockFeedback(e);void beginPaid(host);};
      joinBtn.disabled=busy;box.append(joinBtn);
    }
    if(retry)box.append(addButton("重试保存结算",()=>{void finishPaid(s);},target+"-settle-retry"));
    // One scrollable field hosts both the common result and its paid-map actions.
    // A second #chapter-choice overlay would cover this panel and the short HUD.
    if(!box.isConnected)liveResult.append(box);
    liveResult.hidden=false;
  }
  async function finishPaid(s:Run){
    if(settling||busy||world?.s!==s||!thisPaidTerminal(s)||paidReceipt(s))return;
    settling=true;scene.paused=true;
    const ok=await exclusive(async()=>{
      const results=slot?.progress.results??[];
      if(!paidReceipt(s)){
        try{
          if(castleCarrying)await storeCastle({kind:"settle-castle",run:s});
          else if(gardenCarrying)await storeGarden({kind:"settle-garden",run:s});
          else if(caveCarrying)await storeCave({kind:"settle-cavern",run:s});
          else{
            await store({kind:"settle",run:s});
            const cue=chapterSettlementCue(results,slot?.progress.results??[],s.recordId??"");
            if(cue&&feedback&&!document.hidden)feedback.playBatch([cue]);
          }
        }catch(err){
          // If another tab has actually settled it, show that receipt. Otherwise do not auto-submit
          // with a refreshed revision; leave the result screen and explicit retry available.
          await reloadSlot();
          if(!paidReceipt(s))throw err;
        }
      }
      const paid=paidReceipt(s);
      if(!paid)throw Error("当前档没有本局的接续结算回执。");
      say((paidCarrying()?"本次额外星尘 +":"本局标准星尘 +")+paid.dust+"。");
    });
    caveSettlementError=!ok;settling=false;paintWorld();
  }
  function beginPaid(host:PaidHost){
    return exclusive(async()=>{
      await reloadSlot();
      if(forestInProgress(forestLedger))throw Error("请先结束当前森林无尽。");
      const other=(["cavern","garden","castle"] as const).find(map=>map!==host&&activePaid(map));
      if(other)throw Error("请先结束当前"+paidLabel(other)+"无尽。");
      if(!activePaid(host)){
        if(!canJoinPaid(host))throw Error("当前没有合格的"+paidLabel(host)+"三星远征可继续。");
        if(host==="castle")await storeCastle({kind:"continue-castle"});
        else if(host==="garden")await storeGarden({kind:"continue-garden"});
        else await storeCave({kind:"continue-cavern"});
      }
      const current=paidLedger(host)?.current;
      if(!activePaid(host)||!current)throw Error("没有正在进行的"+paidLabel(host)+"挑战。");
      await adopt(current,false,host);
    });
  }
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
    if(naturalMastery){const tray=find("mastery-qa-tray");if(tray)tray.hidden=true;}
    music?.leave();feedback?.stopVoices();
    scene.paused=true;scene.showWorld=false;touch.reset();touch.setActive(false);world=undefined;carrying=false;caveCarrying=false;caveStandard=false;gardenCarrying=false;gardenStandard=false;castleCarrying=false;castleStandard=false;forestSettlementError=false;caveSettlementError=false;
    showLiveResult();play.hidden=true;camp.hidden=false;paintCamp();
  }
  async function adopt(s:Run,continued=false,paidMap?:PaidHost) {
    if(naturalMastery){const tray=find("mastery-qa-tray");if(tray)tray.hidden=true;}
    music?.leave();feedback?.stopVoices();
    const run=decodeChapterRun(s,chapterLane);
    say("正在准备此关与本局选中的首领素材。");
    await scene.prepareChapterArt(run);
    world=new World(run); carrying=continued;caveCarrying=paidMap==="cavern";gardenCarrying=paidMap==="garden";castleCarrying=paidMap==="castle";
    if(updateCamp&&!chapterPreview())world.onEnemyDefeated=discoveredKill;
    castleStandard=!!castleLedger?.enrolled&&castleLedger.enrolled===run.recordId&&run.mode==="standard";
    gardenStandard=!!gardenLedger?.enrolled&&gardenLedger.enrolled===run.recordId&&run.mode==="standard";
    caveStandard=!!caveLedger?.enrolled&&caveLedger.enrolled===run.recordId&&run.mode==="standard";
    forestSettlementError=false;caveSettlementError=false;shopOpen=false; settling=false; lastChoice=""; lastShop=""; choices.replaceChildren();
    if(feedback)world.chapterFeedback=new Set();
    showLiveResult();camp.hidden=true;play.hidden=false; refreshSkills(s); touch.reset();
    scene.privateQaRoleArt=s.character;scene.setWorld(world);scene.paused=false;scene.showWorld=true;
    const actualMap=run.environment?.mapId;
    if(music&&isChapterId(actualMap))music.enter(run.recordId,actualMap);
    fitArena();
    say(run.journey?.growth?.offers?.source==="talent"?"星兆 · 开局额外效果抽选。":
      paidMap?"从同一局的"+paidLabel(paidMap)+"无尽进度继续。":continued?"从同一局的森林无尽进度继续。":"从已认领的本档进度开始。");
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
    if(hasPaidActive())throw Error("请先结束当前"+paidLabel(activeCastle()?"castle":activeGarden()?"garden":"cavern")+"无尽。");
    if(!forestInProgress(forestLedger)){
      if(!slot||!canJoinForest(slot,forestLedger))throw Error("当前没有已结算的森林三星远征可继续。");
      await storeForest({kind:"continue-forest"});
    }
    if(!forestLedger?.current||!forestInProgress(forestLedger))throw Error("没有正在进行的森林挑战。");
    await adopt(forestLedger.current,true);
  });};
  if(caveAccept)caveAccept.onclick=e=>{unlockFeedback(e);void beginPaid("cavern");};
  if(gardenAccept)gardenAccept.onclick=e=>{unlockFeedback(e);void beginPaid("garden");};
  if(castleAccept)castleAccept.onclick=e=>{unlockFeedback(e);void beginPaid("castle");};
  htmlButton("chapter-start").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(forestInProgress(forestLedger)||hasPaidActive())return;
    if(slot?.current&&!finished(slot.current)&&!window.confirm("新开将当前对局保留为本档备份。继续吗？"))return;
    const id=crypto.randomUUID().replaceAll("-","");
    await store({kind:"start",chapter,hero,mode,seed:crypto.getRandomValues(new Uint32Array(1))[0],id,roundMode});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-continue").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{await reloadSlot();if(!hasPaidActive()&&slot?.current&&!finished(slot.current))await adopt(slot.current);});};
  htmlButton("chapter-restore").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(forestInProgress(forestLedger)||hasPaidActive()||!window.confirm("将此档备份恢复为当前对局？原当前档会交换到备份。"))return;
    await store({kind:"restore-backup"});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-save").onclick=()=>{void exclusive(async()=>{
    if(world){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await saveCurrentWorld(world.s);say(castleCarrying?"城堡无尽进度已保存。":gardenCarrying?"庭院无尽进度已保存。":caveCarrying?"洞窟无尽进度已保存。":carrying?"森林无尽进度已保存。":"本私有四关档已保存。");}
  });};
  htmlButton("chapter-home").onclick=()=>{void exclusive(async()=>{
    if(world&&freshEndlessRun(world.s)&&chapterTerminal(world.s)&&!freshReceipt(world.s))throw Error("请先重试保存本次独立无尽结算。");
    if(world&&thisPaidTerminal(world.s)&&(paidCarrying()||paidStandard())&&!paidReceipt(world.s))
      throw Error("请先重试保存本次"+paidLabel(runPaidHost(world.s))+"结算。");
    if(carrying&&world?.s.phase==="dead"&&!forestLedger?.endless.some(r=>r.id===world?.s.recordId))
      throw Error("请先重试保存本次森林无尽结算。");
    if(world&&!finished(world.s)){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await saveCurrentWorld(world.s);}
    const kept=carrying&&forestInProgress(forestLedger), keptCave=caveCarrying&&activeCave(), keptGarden=gardenCarrying&&activeGarden(), keptCastle=castleCarrying&&activeCastle();
    returnCamp(); say(keptCastle?"已回营，城堡同局无尽可随时继续。":keptGarden?"已回营，庭院同局无尽可随时继续。":keptCave?"已回营，洞窟同局无尽可随时继续。":kept?"已回营，森林无尽可随时继续。":"已回营；旧普通与独立夹具档未更改。");
  });};
  scene.onPause=()=>{
    if(!world || busy || finished(world.s) || fenced(world.s))return;
    if(naturalMastery){const tray=find("mastery-qa-tray");if(tray)tray.hidden=true;}
    if(shopOpen)shopOpen=false; scene.paused=!scene.paused;
    if(scene.paused)feedback?.stopVoices();
    scene.clearQueuedInput();paintWorld();
  };
  htmlButton("chapter-pause").onclick=e=>{if(scene.paused)unlockFeedback(e);scene.onPause?.();};
  const toggleShop=()=>{
    if(!chapterShopCanToggle(world?.s,busy,scene.paused,shopOpen,
      !!world&&fenced(world.s)||!!document.querySelector("dialog[open],[aria-modal=true]:not([hidden])")))return false;
    shopOpen=!shopOpen;scene.paused=shopOpen;if(shopOpen)feedback?.stopVoices();scene.clearQueuedInput();paintWorld();
    return true;
  };
  htmlButton("chapter-shop-toggle").onclick=()=>{toggleShop();};
  const desktop=completeChapterEdition()?new ChapterDesktopKeys(readChapterKeyBindings(storage)):undefined;
  if(desktop)scene.chapterDesktop=desktop;
  const desktopBlocked=()=>!!document.querySelector("dialog[open],[aria-modal=true]:not([hidden])");
  const desktopDown=(e:KeyboardEvent)=>{
    if(!desktop)return;
    if(e.repeat||!plainChapterKeyboard(e)||busy||desktopBlocked())return;
    const action=desktop.action(e.code);
    if(!action)return;
    if(action==="shop"){if(toggleShop())e.preventDefault();return;}
    if(!world||world.s.phase!=="playing"||fenced(world.s))return;
    if(!scene.paused)desktop.down(e.code);
    if(scene.chapterKeyAction(action,true))e.preventDefault();
  };
  const desktopUp=(e:KeyboardEvent)=>{
    const action=desktop?.up(e.code);
    if(!action)return;
    if(!plainChapterKeyboard(e)||busy||desktopBlocked()){scene.clearQueuedInput();return;}
    if(world?.s.phase==="playing"&&!fenced(world.s)&&scene.chapterKeyAction(action,false))e.preventDefault();
  };
  const resetKeyHolds=()=>{if(desktop)scene.clearQueuedInput();};
  const onFocusLost=()=>{
    resetKeyHolds();
    if(completeChapterEdition()&&shouldPauseChapterOnBlur(displayPrefs,world?.s.phase,scene.paused,busy,
      !!world&&(finished(world.s)||fenced(world.s))))scene.onPause?.();
  };
  const onVisibility=()=>{if(document.hidden)onFocusLost();else resetKeyHolds();};
  const focusKeyHolds=(e:FocusEvent)=>{if(chapterKeyboardBlocked(e.target))resetKeyHolds();};
  document.addEventListener("keydown",desktopDown);
  document.addEventListener("keyup",desktopUp);
  document.addEventListener("focusin",focusKeyHolds);
  document.addEventListener("visibilitychange",onVisibility);
  window.addEventListener("blur",onFocusLost);
  if(desktop){
    const labels={up:"向上",down:"向下",left:"向左",right:"向右",q:"技能 Q",e:"技能 E",r:"技能 R",dash:"冲刺",pause:"暂停 / 继续",shop:"星铺"};
    const panel=find<HTMLDetailsElement>("chapter-desktop-keyboard"),rows=find("chapter-key-bindings");
    const renderKeys=()=>{
      rows.replaceChildren(...CHAPTER_KEY_ACTIONS.map(action=>{
        const label=document.createElement("label"), select=document.createElement("select");
        const current=desktop.bindings[action];
        label.textContent=labels[action]+" ";select.id="chapter-key-"+action;
        for(const code of CHAPTER_KEY_OPTIONS){
          const option=document.createElement("option");option.value=code;
          option.textContent=chapterKeyLabel(code);option.selected=code===current;
          option.disabled=CHAPTER_KEY_ACTIONS.some(other=>other!==action&&desktop.bindings[other]===code);
          select.append(option);
        }
        select.onchange=()=>{
          if(!desktop.assign(action,select.value)){select.value=current;return;}
          scene.clearQueuedInput();
          say(writeChapterKeyBindings(storage,desktop.bindings)?"桌面键位已保存。":"桌面键位本次有效，浏览器未允许保存。");
          renderKeys();find("chapter-key-"+action).focus({preventScroll:true});
        };
        label.append(select);return label;
      }));
    };
    htmlButton("chapter-key-reset").onclick=()=>{
      desktop.reset();scene.clearQueuedInput();
      say(writeChapterKeyBindings(storage,desktop.bindings)?"已恢复默认键位。":"已恢复本次默认键位，浏览器未允许保存。");
      renderKeys();
    };
    renderKeys();panel.hidden=false;
  }
  find<HTMLSelectElement>("chapter-cast").onchange=e=>{
    scene.settings.desktopCast=(e.target as HTMLSelectElement).value==="indicator"?"indicator":"instant";
    scene.clearQueuedInput();
  };
  if(naturalMastery)void import("./ui/chapterMasteryQa").then(({masteryPanel})=>{
    const tray=document.createElement("section");
    tray.id="mastery-qa-tray";tray.hidden=true;
    tray.setAttribute("aria-label","精通与星轨裁剪");
    tray.style.cssText="position:absolute;inset:.5rem;z-index:15;overflow:auto;padding:.65rem;border:1px solid #8299ba;border-radius:.6rem;background:#132343;color:#fff;touch-action:pan-y";
    find("chapter-field").append(tray);
    const showMastery=(index:number)=>exclusive(async()=>{
      if(!world||!tray.hidden||finished(world.s)||fenced(world.s))return;
      if(index<0?world.s.phase!=="playing":world.s.phase!=="upgrade"||world.s.choices[index]!=="star_cut")return;
      const source=world;
      const paid=castleCarrying?"castle":gardenCarrying?"garden":caveCarrying?"cavern":undefined;
      const forest=carrying;
      const scope:StarCutScope=paid?`${paid}-active`:forest?"forest-active":"ordinary";
      scene.paused=true;tray.hidden=true;
      await saveCurrentWorld(source.s);
      const current=paid==="castle"?castleLedger?.current:paid==="garden"?gardenLedger?.current:paid==="cavern"?caveLedger?.current:
        forest?forestLedger?.current:slot?.current;
      if(!slot||!current||world!==source)return;
      masteryPanel(tray,{...slot,current},commit=>{void exclusive(async()=>{
        if(world!==source||!scene.paused||tray.hidden)throw Error("试验预览已过期。");
        const checked=await commit();
        if(!checked.current)throw Error("已提交试验效果后没有读回。");
        await reloadSlot();
        if(slot?.revision!==checked.revision)throw Error("另一标签已更新，回营重新读取。");
        if(updateCamp&&index>=0)discoveredCard("star_cut");
        await adopt(checked.current,forest,paid);
        scene.paused=true;tray.hidden=true;paintWorld();
      });},scope,index);
      tray.prepend(addButton("关闭并保留当前选择",()=>{tray.hidden=true;},"mastery-qa-close"));
      tray.hidden=false;
    });
    openNaturalStarCut=showMastery;
    const open=addButton("持牌与精通",()=>showMastery(-1),"mastery-qa-open");
    htmlButton("chapter-shop-toggle").before(open);
  });
  const touchMedia=completeChapterEdition()?window.matchMedia?.("(any-pointer: coarse)"):undefined;
  const refreshTouchMedia=()=>{if(completeChapterEdition()){touch.reset();applyTouchOrder();fitArena();}};
  touchMedia?.addEventListener("change",refreshTouchMedia);
  if(completeChapterEdition()){
    const panel=find("chapter-touch-settings"), order=find("chapter-touch-order");
    const size=find<HTMLSelectElement>("chapter-touch-size"),stick=find<HTMLSelectElement>("chapter-touch-stick");
    const names={q:"Q",e:"E",r:"R",dash:"冲刺"};
    const renderTouchLayout=()=>{
      size.value=touchLayout.size;stick.value=touchLayout.stick;
      order.replaceChildren(...CHAPTER_TOUCH_SLOTS.map(slot=>{
        const label=document.createElement("label"),select=document.createElement("select");
        select.id="chapter-touch-position-"+slot;label.textContent=names[slot]+" 位置 ";
        for(let n=0;n<4;n++){
          const o=document.createElement("option");o.value=String(n);o.textContent="第 "+(n+1)+" 格";
          o.selected=touchLayout.order[n]===slot;select.append(o);
        }
        select.onchange=()=>{
          saveTouchLayout(chapterTouchSlotOrder(touchLayout,slot,Number(select.value)));
          find("chapter-touch-position-"+slot).focus({preventScroll:true});
        };
        label.append(select);return label;
      }));
    };
    const saveTouchLayout=(next:ChapterTouchLayout)=>{
      touchLayout=next;touch.reset();applyTouchOrder();fitArena();
      say(writeChapterTouchLayout(storage,touchLayout)?"触屏布局已保存。":"触屏布局本次有效，浏览器未允许保存。");
      renderTouchLayout();
    };
    size.onchange=()=>saveTouchLayout({...touchLayout,size:size.value as ChapterTouchLayout["size"]});
    stick.onchange=()=>saveTouchLayout({...touchLayout,stick:stick.value as ChapterTouchLayout["stick"]});
    htmlButton("chapter-touch-reset").onclick=()=>saveTouchLayout(defaultChapterTouchLayout());
    renderTouchLayout();panel.hidden=false;
  }
  if(completeChapterEdition()){
    const panel=find("chapter-display-settings"), shake=find<HTMLInputElement>("chapter-display-shake"),
      auto=find<HTMLInputElement>("chapter-display-auto-pause");
    const opacity=find<HTMLInputElement>("chapter-display-opacity"),damage=find<HTMLInputElement>("chapter-display-damage"),
      flash=find<HTMLInputElement>("chapter-display-flash"),particles=find<HTMLInputElement>("chapter-display-particles");
    const bullets=find<HTMLInputElement>("chapter-display-bullets"),hitPoint=find<HTMLInputElement>("chapter-display-hitpoint");
    const apply=()=>{
      bullets.checked=displayPrefs.hostileContrast;hitPoint.checked=displayPrefs.hitPoint;
      opacity.value=String(Math.round(displayPrefs.ownOpacity*100));
      find("chapter-display-opacity-value").textContent=opacity.value+"%";
      damage.checked=displayPrefs.damageNumbers;flash.checked=displayPrefs.flash;particles.checked=displayPrefs.particles;
      scene.chapterDisplay=displayPrefs;
      shake.checked=displayPrefs.shake;auto.checked=displayPrefs.autoPause;
      scene.settings.shake=displayPrefs.shake;
    };
    const save=()=>{
      apply();
      say(writeChapterDisplayPrefs(storage,displayPrefs)?"画面与辅助设置已保存。":"设置本次有效，浏览器未允许保存。");
    };
    shake.onchange=()=>{displayPrefs={...displayPrefs,shake:shake.checked};save();};
    auto.onchange=()=>{displayPrefs={...displayPrefs,autoPause:auto.checked};save();};
    opacity.oninput=()=>{displayPrefs={...displayPrefs,ownOpacity:Number(opacity.value)/100};save();};
    damage.onchange=()=>{displayPrefs={...displayPrefs,damageNumbers:damage.checked};save();};
    flash.onchange=()=>{displayPrefs={...displayPrefs,flash:flash.checked};save();};
    particles.onchange=()=>{displayPrefs={...displayPrefs,particles:particles.checked};save();};
    bullets.onchange=()=>{displayPrefs={...displayPrefs,hostileContrast:bullets.checked};save();};
    hitPoint.onchange=()=>{displayPrefs={...displayPrefs,hitPoint:hitPoint.checked};save();};
    htmlButton("chapter-display-reset").onclick=()=>{displayPrefs=defaultChapterDisplayPrefs();save();};
    apply();panel.hidden=false;
  }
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
      say(warnings.length?"已开营，部分可选资源使用替代。":completeChapterEdition()?"已开营。选择角色与关卡，开始冒险。":withForestV2?
        "已开营（存档 v2）。此前的四关档未改；本版不读取它们。":"已开营。选择角色、关卡和模式。");
    } catch(err){say(String(err));}
  };
  game=new Phaser.Game({type:Phaser.CANVAS,parent:arena,backgroundColor:"#101b38",
    scale:{mode:Phaser.Scale.NONE,width:800,height:420},scene:[scene],
    fps:{target:60,smoothStep:false},audio:{noAudio:true},banner:false});
  const observer=new ResizeObserver(fitArena);
  observer.observe(arena);
  game.events.once(Phaser.Core.Events.DESTROY,()=>{document.removeEventListener("keydown",desktopDown);document.removeEventListener("keyup",desktopUp);
    document.removeEventListener("focusin",focusKeyHolds);document.removeEventListener("visibilitychange",onVisibility);
    window.removeEventListener("blur",onFocusLost);touchMedia?.removeEventListener("change",refreshTouchMedia);shortMedia?.removeEventListener("change",updateShortViewport);
    window.removeEventListener("resize",updateShortViewport);window.visualViewport?.removeEventListener("resize",updateShortViewport);
    observer.disconnect();music?.close();feedback?.close();});
}

