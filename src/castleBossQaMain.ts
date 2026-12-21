import Phaser from "phaser";
import {GameScene} from "./render/scene";
import {World} from "./core/world";
import {createCastleBossQaRun} from "./core/castleBossQaFixture";
import {ENEMIES} from "./data/content";
import {WEAPONS} from "./data/weapons";
import {SKILLS} from "./data/skills";
import {DEFAULT_SETTINGS} from "./services/storage";
import {decodeCastleBossQa,loadCastleBossQa,saveCastleBossQa} from "./services/castleBossQaStorage";
import type {Run} from "./core/types";
const status=document.querySelector<HTMLOutputElement>("#status")!;
const guide=document.querySelector<HTMLDivElement>("#boss-qa")!;
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>("#nav button"));
if(import.meta.env.MODE!=="castle-boss-qa" && import.meta.env.MODE!=="private-qa"){
 document.querySelector("#startup")?.remove();
 status.textContent="此页只供永夜城堡隔离验收。";
}else{
 const scene=new GameScene();scene.castleBossQaArt=true;
 scene.settings={...DEFAULT_SETTINGS};
 const mount=document.querySelector<HTMLDivElement>("#game")!;
 let w:World|undefined,source="",warning="",guideText="";
 const paint=()=>{
  if(!w){status.textContent="准备就绪"+(warning?" · "+warning:"");return;}
  const s=w.s;
  const alive=s.enemies.filter(e=>e.bossOrdinal!==undefined&&e.hp>0);
  const name=alive.map(e=>ENEMIES[e.kind].name+" "+Math.ceil(e.hp)+"/"+Math.ceil(e.maxHp)).join(" ｜ ");
  status.textContent=[source,"第 "+(s.wave?.number??1)+" 波","HP "+Math.ceil(s.player.hp),scene.paused?"暂停":s.phase,name,warning].filter(Boolean).join(" · ");
  const hints=alive.map(e=>{
   const late=e.castleLate,b=e.castleBoss;
   if(late?.kind==="mia"){
    const g=late.imprint,signature=g.signature?WEAPONS[g.signature.id].name+" "+g.signature.rank+"阶":"未装备";
    return "镜像录制 · 专属："+signature+"；通用："+(g.universals.map(x=>WEAPONS[x.id].name+" "+x.rank+"阶").join("、")||"无")+
     "；Q/E/R："+g.buttons.map(x=>SKILLS[x].name).join(" / ")+(late.phase?" · 破碎的自我":"");
   }
   if(late?.kind==="selena"){
    const stage=late.finale==="chant"?"永夜终曲":(["月之王座","永夜降临","终焉月蚀"] as const)[late.phase];
    return stage+" · 70% / 35% / <10%"+(late.pending?.kind==="mark"?(late.pending.mark==="moon"?" · ☾ 向暗侧 · ":" · ☀ 向亮侧 · ")+Math.max(0,late.pending.at-late.t).toFixed(1)+"秒":"");
   }
   if(b?.kind==="eina")return (b.phase?"双笔 · ":"")+"下一笔： "+({red:"红",blue:"蓝",yellow:"黄"} as const)[b.focus];
   if(b?.kind==="shion")return ({adagio:"缓板",allegro:"快板",rhapsody:"狂想曲",rest:"休止符"} as const)[b.movement]+
    " · 第 "+b.beat+" 拍 · 下一拍 "+Math.max(0,b.tobBeat).toFixed(1)+" 秒";
   return "";
  }).filter(Boolean).join(" ｜ ");
  if(guideText!==hints){guideText=hints;guide.textContent=hints;}
 };
 const select=(s:Run,label:string)=>{
  source=label;w=new World(decodeCastleBossQa(s));scene.setWorld(w);scene.showWorld=true;scene.paused=false;paint();
 };
 scene.onPrepared=missing=>{
  warning=missing.length?"缺少 "+missing.length+" 项可选资源":"";
  for(const b of buttons)b.disabled=false;paint();
 };
 scene.onPause=()=>{if(!w)return;scene.paused=!scene.paused;paint();};
 let last=0;
 scene.onFrame=()=>{if(performance.now()-last>140){last=performance.now();paint();}};
 new Phaser.Game({type:Phaser.CANVAS,parent:mount,backgroundColor:"#111423",
  scale:{mode:Phaser.Scale.RESIZE,width:mount.clientWidth,height:mount.clientHeight},scene:[scene],
  fps:{target:60,smoothStep:false},banner:false});
 for(const b of buttons)if(b.dataset.wave)b.onclick=()=>{
  const wave=Number(b.dataset.wave);select(createCastleBossQaRun(wave),wave?"前波夹具":"新建测试对局");
 };
 document.querySelector<HTMLButtonElement>("#pause")!.onclick=()=>scene.onPause?.();
 document.querySelector<HTMLButtonElement>("#save")!.onclick=async()=>{
  if(!w)return;scene.paused=true;
  try{await saveCastleBossQa(w.s);source="已保存隔离档";paint();}
  catch(e){status.textContent=String(e);}
 };
 for(const id of ["load","backup"])document.querySelector<HTMLButtonElement>("#"+id)!.onclick=async()=>{
  try{const save=await loadCastleBossQa(id==="backup");
   if(save)select(save,id==="backup"?"独立备份":"独立当前档");else status.textContent="没有城堡验收档";
  }catch(e){status.textContent=String(e);}
 };
}
