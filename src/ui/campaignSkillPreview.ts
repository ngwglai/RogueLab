import {paintLunaCharge} from "../render/forestLunaVfx";
import {paintForestPlayerVfx} from "../render/forestPlayerVfx";
import {paintAuthoredSkillVfx04} from "../render/v04SkillVfx";
import {previewBrush05} from "./previewBrush05";
import { createChapterRun,freshChapterProgress } from "../core/chapterProgress";
import type { ChapterHero } from "../core/chapterRules";
import { spawn } from "../core/director";

import { World } from "../core/world";

export function createCampaignSkillPreview(hero:ChapterHero,slot:0|1|2){
  const run=createChapterRun(freshChapterProgress(),"forest",hero,"standard",4031,"00000000000000000000000000000001",undefined,undefined,undefined,true);
  const world=new World(run), p=run.player;
  // The fully unlocked development profile starts on a card picker. Only the sandbox chooses.
  if(run.phase==="upgrade"&&run.choices.length)world.choose(run.choices[0]);
  const target=spawn(world,"crawler",{x:p.x+188,y:p.y});
  const origin={x:p.x,y:p.y};
  let frames=0;
  return {run,origin,target,numbers:()=>world.forestNumbers(),effects:()=>world.effects,advance(){
    if(frames>=180)return false;
    world.step(1/60,{x:0,y:0,aim:{x:origin.x+188,y:origin.y},
      skills:[0,1,2].map(i=>i===slot&&frames===0)});
    frames++;
    return true;
  }};
}

export function playCampaignSkillPreview(host:HTMLElement,hero:ChapterHero,slot:0|1|2,sprite?:string){
  const doc=host.ownerDocument,win=doc.defaultView;
  if(!win)return;
  const canvas=doc.createElement("canvas"),label=doc.createElement("p");
  canvas.width=480;canvas.height=220;
  canvas.setAttribute("aria-label","独立练习场技能预览");label.textContent="练习预览，不影响远征或存档。";host.append(canvas,label);
  const g=canvas.getContext("2d");
  if(!g)return;
  const sim=createCampaignSkillPreview(hero,slot),brush=previewBrush05(g);
  const portrait=sprite?doc.createElement("img"):undefined;
  if(portrait&&sprite)portrait.src=sprite;
  const reduced=win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf=0;
  function paint(){
    if(!g)return;
    const {run,origin}=sim;
    g.fillStyle="#1a1630";g.fillRect(0,0,480,220);
    const dot=(x:number,y:number,r:number,color:string)=>{
      g.fillStyle=color;g.beginPath();g.arc(140+(x-origin.x)*.82,110+(y-origin.y)*.82,r,0,Math.PI*2);g.fill();
    };
    const scale=.82, sx=(x:number)=>140/scale+x-origin.x,sy=(y:number)=>110/scale+y-origin.y;
    const screen={width:480/scale,height:220/scale};
    g.save();g.scale(scale,scale);
    paintForestPlayerVfx(brush,run,sim.effects(),sx,sy,"high",screen);
    if(run.forestedCombat?.luna)paintLunaCharge(brush,run,sim.numbers(),sx,sy);
    paintAuthoredSkillVfx04(brush,run,sim.effects(),p=>({x:sx(p.x),y:sy(p.y)}),screen);
    g.restore();
    for(const e of run.enemies)if(e.hp>0)dot(e.x,e.y,Math.max(3,e.r*.55),"#efae80");
    for(const b of run.bullets)if(b.life>0)dot(b.x,b.y,Math.max(2,b.r*.6),b.enemy?"#d7759f":"#9ae7f9");
    if(run.player.shield>0)dot(run.player.x,run.player.y,20,"#6860bd");
    if(portrait?.complete&&portrait.naturalWidth>0){
      const width=76*portrait.naturalWidth/portrait.naturalHeight;
      const x=140+(run.player.x-origin.x)*.82,y=110+(run.player.y-origin.y)*.82;
      if(sprite?.includes("-motion.webp")){
        const f=run.forestedCombat;
        const frame=f?.luna?.r||f?.luna?.q||(f?.volleyAt??0)>run.time?6:
          run.time<.28||sim.effects().some(e=>e.maxLife-e.life<.14)?1:0;
        g.drawImage(portrait,frame%4*384,Math.floor(frame/4)*256,384,256,x-57,y-56,114,76);
      }
      else g.drawImage(portrait,x-width*.5,y-56,width,76);
    }else dot(run.player.x,run.player.y,12,"#f6e5fb");
    g.font="13px sans-serif";g.fillStyle="#f8edfa";
    g.fillText("剩余冷却 "+run.player.cooldowns[slot].toFixed(1)+" 秒 · 练习伤害 "+Math.round(run.stats.damage),12,22);
  }
  if(reduced){for(let i=0;i<48;i++)sim.advance();paint();portrait?.addEventListener("load",paint,{once:true});}
  else {
    let last=0,elapsed=0;
    const step=(now:number)=>{
      if(!host.isConnected||host.closest("[hidden]"))return;
      elapsed+=last?Math.min(now-last,100):1000/60;
      last=now;
      let active=true;
      while(elapsed>=1000/60&&active){active=sim.advance();elapsed-=1000/60;}
      paint();
      if(active)raf=win.requestAnimationFrame(step);
    };
    raf=win.requestAnimationFrame(step);
  }
  return ()=>{win.cancelAnimationFrame(raf);portrait?.removeEventListener("load",paint);};
}
