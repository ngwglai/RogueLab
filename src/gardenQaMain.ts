import Phaser from "phaser";
import {GameScene} from "./render/scene";
import {World} from "./core/world";
import {createGardenQaRun} from "./core/gardenWorld";
import {newWave} from "./core/waves";
import {DEFAULT_SETTINGS} from "./services/storage";
import {decodeGardenQa,loadGardenQaRun,saveGardenQaRun} from "./services/gardenQaStorage";
import {ENEMIES} from "./data/content";
import type {Run} from "./core/types";
const ui=document.querySelector<HTMLOutputElement>("#status")!;
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>("#nav button"));
if(import.meta.env.MODE!=="garden-qa" && import.meta.env.MODE!=="private-qa"){
  document.querySelector("#startup")?.remove();
  ui.textContent="此页仅限专用庭院测试构建，正式入口不可使用。";
}
else {
  const scene=new GameScene();
  scene.settings={...DEFAULT_SETTINGS};
  scene.gardenQaArt=true;
  const game=document.querySelector<HTMLDivElement>("#game")!;
  let current:World|undefined,warning="", source="未启动";
  const paint=()=>{
    if(!current){ui.textContent="准备就绪 · "+warning;return;}
    const s=current.s;
    const bosses=s.enemies.filter(e=>e.hp>0&&e.bossOrdinal!==undefined).map(e=>{
      const boss=e.gardenBoss,n=e.gardenNicole,a=e.gardenAili;
      return ENEMIES[e.kind].name+" "+Math.ceil(e.hp)+"/"+Math.ceil(e.maxHp)+
       (boss?.kind==="mimi"?(boss.move==="feast"?"（甜蜜盛宴）":boss.move==="reverse"?"（反转）":"（糖果 "+boss.drops.length+"）"):
        boss?.kind==="pudding"?"（饱食 "+Math.floor(boss.fullness)+(boss.move==="stuffed"?" · 吃撑":"")+"）":
        n?"（发条 "+Math.floor(n.power)+(n.mode==="wind"?" · 上发条":"")+"）":
        a?"（人偶 "+a.puppets.filter(p=>p.hp>0).length+(a.possess?" · 宿主 "+a.possess:"")+(a.mode==="finale"?" · 谢幕":"")+"）":"");
    });
    ui.textContent=`${source} · 第 ${s.wave?.number??1} 波 · HP ${Math.ceil(s.player.hp)} · ${scene.paused?"暂停":s.phase} · ${bosses.join(" ｜ ")}`;
  };
  const set=(s:Run,label:string)=>{
    source=label;current=new World(decodeGardenQa(s));scene.setWorld(current);scene.paused=false;
    scene.showWorld=true;paint();
  };
  scene.onPrepared=warnings=>{
    warning=warnings.length?`缺少 ${warnings.length} 项可选资源`:"";
    for(const b of buttons)b.disabled=false;paint();
  };
  scene.onPause=()=>{if(current){scene.paused=!scene.paused;paint();}};
  let last=0;
  scene.onFrame=()=>{if(performance.now()-last>=150){last=performance.now();paint();}};
  new Phaser.Game({type:Phaser.CANVAS,parent:game,backgroundColor:"#101b38",
    scale:{mode:Phaser.Scale.RESIZE,width:game.clientWidth,height:game.clientHeight},
    scene:[scene],fps:{target:60,smoothStep:false},audio:{noAudio:true},banner:false});
  for(const b of buttons)if(b.dataset.wave)b.onclick=()=>{
    const s=createGardenQaRun(4027),n=Number(b.dataset.wave);
    if(n>0){
      s.wave=newWave(n-1,0);s.wave.processed=s.wave.budget;s.wave.spawned=s.wave.budget;
      s.wave.status="active";s.wave.announced=true;
      s.time=s.wave.duration-.12;s.bossIndex=n/5-1;s.nextEvent=s.time+500;
    }
    set(s,n?"前波夹具":"新建测试对局");
  };
  document.querySelector<HTMLButtonElement>("#pause")!.onclick=()=>scene.onPause?.();
  document.querySelector<HTMLButtonElement>("#save")!.onclick=async()=>{
    if(!current)return;
    scene.paused=true;
    try{await saveGardenQaRun(current.s);source="已保存隔离档";paint();}
    catch(e){ui.textContent=String(e);}
  };
  for(const id of ["load","backup"])document.querySelector<HTMLButtonElement>("#"+id)!.onclick=async()=>{
    try{const saved=await loadGardenQaRun(id==="backup");if(saved)set(saved,id==="backup"?"独立备份":"独立当前档");else ui.textContent="没有隔离档";}
    catch(e){ui.textContent=String(e);}
  };
}
