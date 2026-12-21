import Phaser from "phaser";
import { CHAPTER_C22_BUILD_MODE, CHAPTER_C22_CARD_POOL } from "./core/chapterCardEdition";
import { CAVERN_MULTI_MODE, GARDEN_MULTI_MODE, CASTLE_MULTI_MODE, recurringCapForStop, recurringModeFor, recurringChapter, chapterRecurringState, supportsChapterC22Pool,
  canResumeCross24, isChapterId, chapterCrossState, chapterCrossStop, chapterModeScope, chapterTerminal, type ChapterRoundMode, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES, type ChapterHero, type ChapterId } from "./core/chapterRules";
import { chapterAvailable, chapterBest, chapterResult } from "./core/chapterProgress";
import { chapterSettlementCue } from "./core/chapterFeedbackCues";
import { castleBellStatusText } from "./core/castleBells";
import { feiyeExtraQ } from "./core/forestFeiyeState";
import { forestRRecastLocked, forestTabooStage } from "./core/forestCooldownCards";
import { forestDashReady, forestDashStock } from "./core/forestMobilityCards";
import { hasForestSoulReturn } from "./core/forestRevivalCards";
import { buy, forge, price } from "./core/market";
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
import { cappedChapterRecord, decodeChapterRun, readChapterSlot, updateChapterSlot, type ChapterSlot, type ChapterStorageLane } from "./services/chapterQaStorage";

const find=<T extends HTMLElement=HTMLElement>(id:string)=>document.querySelector<T>("#"+id)!;
const notice=find<HTMLOutputElement>("chapter-notice");
const withC22Pool=import.meta.env.MODE===CHAPTER_C22_BUILD_MODE;
const withChapterAudio=withC22Pool||import.meta.env.MODE===CHAPTER_FEEDBACK_MODE;
const chapterLane:ChapterStorageLane=withC22Pool?"chapters-c22":"chapters";
if(import.meta.env.MODE!=="private-qa"&&!withChapterAudio) {
  find("startup")?.remove();
  find("chapter-camp").hidden=true;
  notice.textContent="此入口仅供独立验收。";
} else {
  const scene=new GameScene();
  let storage:Pick<Storage,"getItem"|"setItem">|undefined;
  if(withChapterAudio)try{
    const prefs=window.localStorage;
    storage=withC22Pool?{getItem:key=>prefs.getItem(key+":c22"),setItem:(key,value)=>prefs.setItem(key+":c22",value)}:prefs;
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
  let game:Phaser.Game|undefined;
  // The camp hides the arena. Phaser's automatic RESIZE mode can otherwise
  // treat that legitimate hidden state as a permanent zero-sized surface.
  const fitArena=()=>{
    const canvas=game?.canvas, width=arena.clientWidth, height=arena.clientHeight;
    if(!canvas || !width || !height || (canvas.width===width && canvas.height===height))return;
    game!.scale.resize(width,height);
  };
  let slot:ChapterSlot|undefined, world:World|undefined, ready=false, busy=false, settling=false;
  let chapter:ChapterId="forest", hero:ChapterHero="ranger", mode:Mode="standard";
  let roundMode:ChapterRoundMode|undefined;
  let shopOpen=false, lastChoice="", lastShop="", lastHealth="", lastProfile=-1;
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
  const maps=new Map(PRIVATE_CHAPTERS.map((id)=>{
    const b=addButton(mapDefinition(id).name,()=>{chapter=id;roundMode=undefined;paintCamp();},"chapter-map-"+id);
    find("chapter-maps").append(b); return [id,b] as const;
  }));
  const heroButtons=new Map(PRIVATE_CHAPTER_HEROES.map((id)=>{
    const b=addButton(name(id),()=>{hero=id;roundMode=undefined;paintCamp();},"chapter-hero-"+id);
    find("chapter-heroes").append(b); return [id,b] as const;
  }));
  function paintCamp() {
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
    start.disabled=locked()||!available;
    start.textContent=roundMode===CAVERN_MULTI_MODE?"从第1波新开洞窟多轮":
      roundMode===GARDEN_MULTI_MODE?"从第1波新开庭院多轮":roundMode===CASTLE_MULTI_MODE?"从第1波新开城堡多轮":"从第1波新开";
    find("chapter-mode-scope").textContent=chapterModeScope(chapter,hero,mode,available,roundMode)+
      (withC22Pool?(supportsChapterC22Pool(chapter,hero)
        ?(available?" C22 独立存档：此森林新局可获得生命溢出、镜面反射、孤注一掷。":" C22 独立存档：按原条件解锁后，此森林新局才可获得三张新牌。")
        :" C22 独立存档：此关或角色沿用原牌池。"):"");
    htmlButton("chapter-continue").disabled=locked()||!slot?.current||finished(slot.current);
    htmlButton("chapter-restore").disabled=locked()||!slot?.backup||finished(slot.backup);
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
  function drawChoices(s:Run) {
    const ids=s.phase==="upgrade"?s.choices:[];
    const key=ids.join(",");
    if(key===lastChoice)return;
    lastChoice=key;
    choices.replaceChildren(...ids.map(id=>addButton(FOREST_CARDS.get(id)?.name??UPGRADES.find(u=>u.id===id)?.name??id,()=>{
      if(world?.choose(id))paintWorld();
    })));
  }
  function drawShop(s:Run) {
    shop.hidden=!shopOpen;
    if(!shopOpen)return;
    const j=s.journey!;
    const key=j.gold+":"+j.offers.map(c=>c.id+"."+c.layers).join(",")+":"+j.changed.join(",");
    if(key===lastShop)return;lastShop=key;
    const tools=j.offers.map((c,i)=>{
      const b=addButton((FOREST_CARDS.get(c.id)?.name??c.id)+" "+c.layers+"层 · "+price(s)+"金",()=>{
        if(forge(s,i)){lastShop="";paintWorld();}
      });
      b.disabled=j.gold<price(s);return b;
    });
    const weapon=forestCharacter(s.character)?.weapon;
    if(weapon){
      const b=addButton("强化职业武器 · "+price(s,weapon)+"金",()=>{if(buy(s,weapon)){lastShop="";paintWorld();}});
      b.disabled=j.gold<price(s,weapon);tools.push(b);
    }
    tools.push(addButton("关闭星铺",()=>{shopOpen=false;scene.paused=false;paintWorld();}));
    shop.replaceChildren(...tools);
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
    const line=mapDefinition(s.environment!.mapId).name+" · "+name(s.character)+roundLabel+" · 第 "+(s.wave?.number??1)+" 波 · "+
      Math.floor(s.time)+"秒 · HP "+Math.ceil(s.player.hp)+" · "+(s.journey?.gold??0)+"金 · 活动首领 "+boss+(bell?" · "+bell:"")+bracket;
    if(lastHealth!==line){lastHealth=line;stats.textContent=line;}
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
  async function store(command:Parameters<typeof updateChapterSlot>[1]) {
    if(!slot)throw Error("尚未读取四关存档。");
    slot=await updateChapterSlot(slot.revision,command,chapterLane);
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
    scene.paused=true;scene.showWorld=false;touch.reset();touch.setActive(false);world=undefined;
    play.hidden=true;camp.hidden=false;paintCamp();
  }
  async function adopt(s:Run) {
    music?.leave();feedback?.stopVoices();
    const run=decodeChapterRun(s,chapterLane);
    say("正在准备此关与本局选中的首领素材。");
    await scene.prepareChapterArt(run);
    world=new World(run); shopOpen=false; settling=false; lastChoice=""; lastShop=""; choices.replaceChildren();
    if(feedback)world.chapterFeedback=new Set();
    camp.hidden=true;play.hidden=false; refreshSkills(s); touch.reset();
    scene.privateQaRoleArt=s.character;scene.setWorld(world);scene.paused=false;scene.showWorld=true;
    const actualMap=run.environment?.mapId;
    if(music&&isChapterId(actualMap))music.enter(run.recordId,actualMap);
    fitArena();
    say("从已认领的本档进度开始。");
  }
  htmlButton("chapter-standard").onclick=()=>{mode="standard";roundMode=undefined;paintCamp();};
  htmlButton("chapter-endless").onclick=()=>{mode="endless";roundMode=undefined;paintCamp();};
  for(const [key,entry] of [["cavern",CAVERN_MULTI_MODE],["garden",GARDEN_MULTI_MODE],["castle",CASTLE_MULTI_MODE]] as const){
    htmlButton("chapter-"+key+"-multi").onclick=()=>{
      if(locked()||recurringModeFor(chapter,hero,mode)!==entry||!chapterAvailable(slot!.progress,chapter,mode))return;
      roundMode=roundMode===entry?undefined:entry;paintCamp();
    };
  }
  htmlButton("chapter-start").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(slot?.current&&!finished(slot.current)&&!window.confirm("新开将当前对局保留为本档备份。继续吗？"))return;
    const id=crypto.randomUUID().replaceAll("-","");
    const cardPool=withC22Pool&&supportsChapterC22Pool(chapter,hero)?CHAPTER_C22_CARD_POOL:undefined;
    await store({kind:"start",chapter,hero,mode,seed:crypto.getRandomValues(new Uint32Array(1))[0],id,roundMode,cardPool});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-continue").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{slot=await readChapterSlot(chapterLane);if(slot.current&&!finished(slot.current))await adopt(slot.current);});};
  htmlButton("chapter-restore").onclick=e=>{unlockFeedback(e);void exclusive(async()=>{
    if(!window.confirm("将此档备份恢复为当前对局？原当前档会交换到备份。"))return;
    await store({kind:"restore-backup"});
    if(slot?.current)await adopt(slot.current);
  });};
  htmlButton("chapter-save").onclick=()=>{void exclusive(async()=>{
    if(world){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await store({kind:"save",run:world.s});say("本私有四关档已保存。");}
  });};
  htmlButton("chapter-home").onclick=()=>{void exclusive(async()=>{
    if(world&&!finished(world.s)){scene.paused=true;music?.setAudible(false);feedback?.stopVoices();await store({kind:"save",run:world.s});}
    returnCamp(); say("已回营；旧普通与独立夹具档未更改。");
  });};
  scene.onPause=()=>{
    if(!world || busy || finished(world.s) || fenced(world.s))return;
    if(shopOpen)shopOpen=false; scene.paused=!scene.paused;
    if(scene.paused)feedback?.stopVoices();
    scene.clearQueuedInput();paintWorld();
  };
  htmlButton("chapter-pause").onclick=e=>{if(scene.paused)unlockFeedback(e);scene.onPause?.();};
  htmlButton("chapter-shop-toggle").onclick=()=>{
    if(!world||world.s.phase!=="playing"||fenced(world.s))return;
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
      slot=await readChapterSlot(chapterLane);ready=true;paintCamp();
      say(warnings.length?"已开营，部分可选资源使用替代。":"已开营。选择角色、关卡和模式。");
    } catch(err){say(String(err));}
  };
  game=new Phaser.Game({type:Phaser.CANVAS,parent:arena,backgroundColor:"#101b38",
    scale:{mode:Phaser.Scale.NONE,width:800,height:420},scene:[scene],
    fps:{target:60,smoothStep:false},audio:{noAudio:true},banner:false});
  const observer=new ResizeObserver(fitArena);
  observer.observe(arena);
  game.events.once(Phaser.Core.Events.DESTROY,()=>{observer.disconnect();music?.close();feedback?.close();});
}
