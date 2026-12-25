import {twinRelease04} from "../core/cavernTwins";
import type {Effect,Run} from "../core/types";
import {forestProjectile} from "../core/forestCombatState";
import {visualEvents04} from "../core/chapterVisualEvents04";
import {bossMotionFor04} from "../core/chapterBossMotion04";

// Fundamental, pitch ratio, seconds, filtered noise, delayed overtone, accent count.
type Voice = readonly [number,number,number,number,number,number];
const score:Record<string,Voice>={
  bow:[530,.52,.16,.18,2,1],forestCleave:[255,.35,.22,.48,3.8,1],
  liefArrows:[780,.5,.24,.23,2,3],liefVolleyCharge:[360,2,.16,.1,1.5,2],
  liefVolley:[690,.29,.27,.32,2.4,4],liefGust:[310,1.7,.39,.62,1.5,2],
  lunaBeam:[656,.65,.17,.04,2.01,1],lunaEcho:[993,.8,.21,.05,1.5,1],
  lunaFocus:[494,1.88,.36,.06,2,2],lunaAmp:[660,1.5,.39,.03,1.5,3],
  lunaImpact:[178,.27,.63,.25,5.91,1],charge:[493,1.22,.13,.02,1.5,1],
  ember:[132,.42,.19,.68,1.4,1],feiyeBorn:[166,.28,.48,.79,1.48,2],
  feiyeEmber:[112,.42,.24,.7,2.2,1],feiyePulse:[98,.52,.2,.87,1.8,2],
  feiyeDread:[286,.43,.49,.15,1.04,2],feiyeFrenzy:[117,2.35,.47,.55,2.2,3],
  meiluWard:[273,.98,.24,.1,3.11,2],meiluReverse:[440,1.5,.43,.07,2.01,3],
  meiluBloom:[523,1.15,.51,.04,1.5,3],meiluRing:[293,.63,.33,.21,2.7,1],
  meiluCounter:[340,.4,.25,.27,2.13,2],meiluConvert:[880,.75,.2,.04,1.33,1],
  heavyReady:[176,1.9,.23,.36,3.4,1],eirinGuard:[220,.95,.27,.11,3.78,2],
  eirinStorm:[306,.45,.43,.49,3.1,4],forestPackCall:[209,1.7,.48,.32,1.04,2],
  warden:[100,.4,.42,.63,2.7,2],wolfKing:[202,1.7,.64,.22,1.02,1],witch:[568,.47,.35,.07,1.05,2],
  flora:[659,1.25,.4,.12,1.5,3],titan:[92,.32,.57,.49,5.43,2],alice:[315,.7,.34,.16,3.2,2],
  crystalQueen:[739,.91,.56,.04,1.97,4],narlie:[395,.31,.26,.4,2.8,1],noya:[784,1.23,.37,.03,1.51,2],
  mimi:[545,1.5,.32,.03,2,3],pudding:[255,.44,.32,.16,1.51,2],nicole:[410,.93,.27,.19,3.4,3],
  aili:[620,.63,.47,.05,1.49,2],eina:[365,.48,.32,.6,1.43,1],shion:[440,1.04,.51,.05,1.5,3],
  mia:[953,.71,.41,.06,1.93,2],selena:[147,.87,.65,.07,1.5,3],
  swap:[630,1.45,.27,.18,2,2],beam:[280,2.4,.53,.18,2.03,3],
  cross:[415,.59,.26,.38,1.52,2],lance:[170,.38,.23,.65,3.04,1],
  sweep:[385,.32,.32,.66,1.57,2],leap:[111,.36,.33,.47,3.22,1],
  shot:[720,.76,.21,.14,2,3],bind:[489,.87,.44,.08,1.08,3],
  protect:[394,1,.47,.05,2.5,2],phantom:[216,1.55,.33,.37,3,2],
  inhale:[164,1.9,.41,.84,1.37,1],quartz:[986,.67,.28,.09,1.48,3],
  warning:[208,1.4,.22,.2,1.52,2],crackle:[95,.5,.12,.92,2.2,2],
  lief:[165,.31,.1,.64,2,1],meilu:[282,.85,.15,.16,3.35,1],luna:[955,.73,.15,.07,1.9,1],
  feiye:[112,.51,.16,.8,2.1,1],eirin:[222,.42,.13,.36,3.21,1]
};
const boss=new Set("warden wolfKing witch flora titan alice crystalQueen narlie noya mimi pudding nicole aili eina shion mia selena".split(" "));
const tau=2*Math.PI;
export function synth05(ctx:AudioContext,key:string,variant:number){
 const [hz,end,length,air,harmonic,repeats]=score[key];
 const sr=24000,b=ctx.createBuffer(1,Math.ceil(sr*length),sr),data=b.getChannelData(0);
 let seed=171+variant*153,noise=0;
 for(let j=0;j<repeats;j++){
  const start=Math.floor(j*sr*length*.52/repeats),duration=(data.length-start)/sr;
  const f=hz*[1,1.26,1.5,2][j]*(1+variant*.012);
  let phase=0;
  for(let i=start;i<data.length;i++){
   const t=(i-start)/sr,u=t/duration;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   noise+=((seed/2147483648-1)-noise)*(.14+.15*air);
   const howl=key==="wolfKing";
   phase+=tau*f*(1+(end-1)*(howl?Math.sin(u*3):u)+.012*Math.sin(t*41))/sr;
   const attack=Math.min(1,t/(howl?.065:.004)),env=attack*Math.pow(1-u,howl?1:2.8);
   const tone=Math.sin(phase)+.25*Math.sin(phase*2.01);
   const tail=Math.min(1,t*55)*Math.sin(tau*t*f*harmonic)*(key==="lunaImpact"?.63:.24);
   const punch=key==="lunaImpact"?Math.sin(t*440)*Math.exp(-t*21):0;
   data[i]+=env*((1-air)*tone+air*noise*3+tail+punch)*.36/Math.sqrt(repeats);
  }
 }
 return b;
}
export class Score05{
 private cache=new Map<string,AudioBuffer>();
 private sources=new Map<AudioBufferSourceNode,number>();
 private last=new Map<string,number>();
 private seen=new WeakMap<object,string>();
 private run?:Run;
 private variation=0;
 stop(){
  for(const node of this.sources.keys()){node.onended=null;node.stop();node.disconnect();}
  this.sources.clear();this.last.clear();
 }
 frame(ctx:AudioContext,out:GainNode,s:Run,effects:readonly Effect[],cue?:(key:string,group:string,priority:number,pos?:unknown)=>void){
  if(s!==this.run){this.stop();this.run=s;}
  const now=ctx.currentTime;
  const play=(key:string,group:string,gap=.11,gain=.24,priority=1,pos?:unknown)=>{
   if(cue){cue(key,group,priority,pos);return;}
   if(!Object.hasOwn(score,key)||now-(this.last.get(group)??-10)<gap)return;
   if(this.sources.size>=7){
    const victim=[...this.sources].find(([,p])=>p<priority);if(!victim)return;
    victim[0].stop();this.sources.delete(victim[0]);
   }
   this.last.set(group,now);
   const v=this.variation++%3,token=key+v;
   let buffer=this.cache.get(token);
   if(!buffer){buffer=synth05(ctx,key,v);this.cache.set(token,buffer);}
   const src=ctx.createBufferSource(),g=ctx.createGain();
   g.gain.value=gain;src.buffer=buffer;src.connect(g);g.connect(out);
   src.onended=()=>{this.sources.delete(src);src.disconnect();g.disconnect();};
   this.sources.set(src,priority);src.start();
  };
  const changed=(x:object,state="live")=>{
    if(this.seen.get(x)===state)return false;
    this.seen.set(x,state);return true;
  };
  for(const z of s.zones)if(z.enemy&&z.life>0&&boss.has(z.source)){
    const armed=z.delay>0;
    if(changed(z,armed?"tell":"burst"))play(armed?(z.kind==="forestLoneRoar"?"inhale":cue?z.source:"warning"):z.source,armed?"tell":"boss",.16,.38,4,z);
  }
  for(const e of s.enemies)if(e.hp>0&&boss.has(e.kind)){
    if(e.cavernTwin){
      const tell=e.cavernTwin.tell,release=twinRelease04(s,e.id);
      if(tell&&changed(tell))play(e.kind,"twin-tell-"+e.id,.16,.25,4,e);
      if(release&&s.time-release.at<.15&&changed(release))play(release.kind,"twin-"+e.id,.1,.36,4,e);
      continue;
    }
    const stage=bossMotionFor04(s,e)?.stage??((e.cavernQueen?.active??0)>0||e.cavernBoss?.mode==="strike"?"release":
      e.cavernBoss?.mode==="tell"||(e.cavernQueen?.tell??0)>0?"prepare":"idle");
    if(changed(e,stage)){
      if(stage==="release")play(e.kind,"boss",.15,.35,3,e);
      if(stage==="prepare")play(cue?e.kind:e.cavernBoss||e.cavernQueen?"quartz":"warning","tell",.16,.25,4,e);
    }
  }
  const luna=s.forestedCombat?.luna,charge=luna?.r??luna?.q;
  if(charge&&charge.at>s.time)play("charge","charge",Math.min(.27,.07+(charge.at-s.time)*.15),.16,2);
  if(s.forestedCombat?.feiye?.pits.length)play("crackle","flame",.32,.13);
  for(const fx of effects)if(fx.life>0&&Object.hasOwn(score,fx.kind)&&changed(fx)){
    const auto=["lunaBeam","forestCleave","feiyePulse"].includes(fx.kind);
    play(fx.kind,auto?"auto":fx.kind,auto?.13:.1,auto?.18:.34,auto?1:3);
  }
  for(const b of s.bullets)if(b.life>0&&(b.motion?.wait??0)<=0&&changed(b)){
    if(b.enemy){if(boss.has(b.source))play(b.source,"boss",.18,.28,2,b);}
    else{
     const source=forestProjectile(b)?.credit;
     if(source==="lief:auto"||source==="feiye:auto")play(source==="lief:auto"?"bow":"ember","auto",.13,.18);
    }
  }
  for(const event of visualEvents04(s))if(event.kind==="role-contact"&&changed(event))
    play(event.source,"contact",.085,.19);
 }
}
