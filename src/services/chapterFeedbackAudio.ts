import {S13} from "./sound13";
import {Score05} from "./score05";
import type {Run,Effect} from "../core/types";
import { CHAPTER_FEEDBACK_CUES as CUES, type ChapterFeedbackCue } from "../core/chapterFeedbackCues";

export const CHAPTER_FEEDBACK_MODE="chapter-audio-qa";
export const CHAPTER_VOLUME_KEY="roguelab-private-four-chapters:original-sfx:v1";
export const CHAPTER_FEEDBACK_VOICES=5;
const volumeOf=(n:number)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;

export function readChapterVolume(storage:Pick<Storage,"getItem">) {
  try{
    const value=storage.getItem(CHAPTER_VOLUME_KEY);
    if(value!==null&&/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value))return volumeOf(Number(value));
  }catch{/* Storage can be denied. */}
  return .4;
}
export function writeChapterVolume(storage:Pick<Storage,"setItem">,n:number) {
  try{storage.setItem(CHAPTER_VOLUME_KEY,String(volumeOf(n)));}catch{/* The UI remains usable. */}
}

interface Platform {
  create:()=>AudioContext;
  read:(file:string, signal:AbortSignal)=>Promise<ArrayBuffer>;
}
const browserPlatform:Platform={
  create:()=>new AudioContext(),
  async read(file,signal){
    const url=new URL("./audio/sfx/"+file+".mp3",window.location.href);
    if(url.origin!==window.location.origin)throw Error("Cross-origin SFX");
    const r=await fetch(url,{signal,redirect:"error",credentials:"omit"});
    if(!r.ok)throw Error("Missing cue");
    return r.arrayBuffer();
  },
};
type Voice = {source:AudioBufferSourceNode;gain:GainNode;priority:number};

/** Private chapter output only. Never plays HTML media, loads music, or changes a run. */
export class ChapterFeedbackAudio {
  private ctx?:AudioContext;
  private master?:GainNode;
  private volume:number;
  private pending?:Promise<void>;
  private readonly abort=new AbortController();
  private stopped=false;
  private readonly samples = new Map<ChapterFeedbackCue,AudioBuffer>();
  private readonly voices:Voice[]=[];
  private readonly last=new Map<string,number>();
  constructor(volume=.4,private readonly platform:Platform=browserPlatform,private readonly expanded=false){
    this.volume=volumeOf(volume);
  }
  get activeVoices(){return this.expanded?S13.metrics().voices:this.voices.length;}
  reward(kind:string,n=0){if(this.expanded)try{S13.reward(kind,n);}catch{/* Audio must not interrupt a committed action. */}}
  event(kind:string){if(this.expanded)try{S13.event(kind);}catch{/* Audio must not interrupt combat. */}}
  /** Both independent buses share a browser gesture/context, not a gain. */
  musicContext(trusted:boolean):AudioContext|undefined {
    if(!trusted||this.stopped)return;
    try{
      this.ctx??=this.platform.create();
      void this.ctx.resume().catch(()=>{});
      return this.ctx;
    }catch{return;}
  }
  /** Invoked synchronously in the chapter button's trusted browser input. */
  unlock(trusted:boolean) {
    if(this.volume<=0)return false;
    const ctx=this.musicContext(trusted);
    if(!ctx)return false;
    try{
      if(!this.master){
        const gain=ctx.createGain();
        gain.gain.value=this.volume;
        gain.connect(ctx.destination);
        this.master=gain;
        if(this.expanded){S13.init(this);this.pending=Promise.resolve();}
        else this.pending=this.prepare(ctx);
      }
      return true;
    }catch{return false;}
  }
  ready(){return this.pending??Promise.resolve();}
  private async prepare(ctx:AudioContext){
    await Promise.all(Object.entries(CUES).map(async([key,def])=>{
      let timer:ReturnType<typeof setTimeout>|undefined;
      try{
        const data=await Promise.race([
          (async()=>{
            const bytes=await this.platform.read(def.file,this.abort.signal);
            if(!bytes.byteLength||bytes.byteLength>16000)throw Error("Unexpected short sample length");
            const buffer=await ctx.decodeAudioData(bytes);
            if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>.8)throw Error("Unexpected cue duration");
            return buffer;
          })(),
          new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error("Cue timed out")),8000);}),
        ]);
        if(!this.stopped)this.samples.set(key as ChapterFeedbackCue,data);
      }catch{/* Missing sound is silent, never substitutes borrowed media. */}
      finally{clearTimeout(timer);}
    }));
  }
  setVolume(n:number){
    const next=volumeOf(n);
    if(next===this.volume)return;
    this.volume=next;
    if(this.master)this.master.gain.value=next;
    if(!next)this.stopVoices();
  }
  private release(v:Voice){
    const index=this.voices.indexOf(v);
    if(index<0)return;
    this.voices.splice(index,1);
    v.source.disconnect();v.gain.disconnect();
  }
  private stop(v:Voice){
    this.release(v);
    try{v.source.stop();}catch{/* Already finished. */}
  }
  private score=new Score05();
  combatFrame(s:Run,effects:readonly Effect[],active:boolean){
    if(this.expanded){
      if(!this.stopped&&this.volume>0&&this.ctx?.state==="running"&&this.master){
        try{S13.frame(s,active);S13.effects(s,effects);if(active&&s.phase==="playing")this.score.frame(this.ctx,this.master,s,effects,S13.cue);else this.score.stop();}
        catch{/* A missing/unsupported audio node never stops the game. */}
      }
      return;
    }
    if(!active||!s.chapterTerrain04||s.phase!=="playing"){this.score.stop();return;}
    if(!this.stopped&&this.volume>0&&this.ctx?.state==="running"&&this.master)this.score.frame(this.ctx,this.master,s,effects);
  }
  stopVoices(){if(this.expanded)try{S13.stop(true);}catch{/* Already stopped. */}this.score.stop();for(const v of [...this.voices])this.stop(v);}
  close(){
    if(this.stopped)return;
    this.stopped=true;this.abort.abort();this.stopVoices();this.samples.clear();
    if(this.ctx)void this.ctx.close().catch(()=>{});
  }
  playBatch(events:Iterable<ChapterFeedbackCue>){
    if(this.expanded){if(!this.stopped)try{S13.batch(events);}catch{/* Presentation only. */}return;}
    if(this.stopped||this.volume<=0||this.ctx?.state!=="running"||!this.master)return;
    const unique=new Set([...events].filter(cue=>Object.hasOwn(CUES,cue)));
    if(unique.has("failure"))unique.delete("hurt");
    for(const cue of [...unique].sort((a,b)=>CUES[b].priority-CUES[a].priority)){
      const def=CUES[cue],buffer=this.samples.get(cue),now=this.ctx.currentTime;
      if(!buffer||now-(this.last.get(def.group)??-Infinity)<def.gap)continue;
      if(this.voices.length>=CHAPTER_FEEDBACK_VOICES){
        const victim=this.voices.reduce((a,b)=>a.priority<=b.priority?a:b);
        if(victim.priority>=def.priority)continue;
        this.stop(victim);
      }
      const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
      gain.gain.value=def.gain;source.buffer=buffer;
      source.connect(gain);gain.connect(this.master);
      const voice={source,gain,priority:def.priority};
      this.voices.push(voice);
      source.onended=()=>this.release(voice);
      try{source.start();this.last.set(def.group,now);}catch{this.release(voice);}
    }
  }
  frame(cues:Set<ChapterFeedbackCue>,active:boolean){
    if(active&&cues.size)this.playBatch(cues);
    // No delayed replay after mute, inactivity, a new chapter, or late decode.
    cues.clear();
  }
}
