import type { ChapterId } from "../core/chapterRules";
import {CHAPTER_MUSIC_GAIN_CEILING,CHAPTER_ORIGINAL_LOOPS} from "../data/chapterOriginalLoops";

export const CHAPTER_MUSIC_VOLUME_KEY="roguelab-private-four-chapters:original-music:v1";
const DEFAULT_VOLUME=.32;
const volumeOf=(value:number)=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
export function readChapterMusicVolume(storage:Pick<Storage,"getItem">){
  try{
    const value=storage.getItem(CHAPTER_MUSIC_VOLUME_KEY);
    if(value!==null&&/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value))return volumeOf(Number(value));
  }catch{/* An unavailable preference must not block the game. */}
  return DEFAULT_VOLUME;
}
export function writeChapterMusicVolume(storage:Pick<Storage,"setItem">,volume:number){
  try{storage.setItem(CHAPTER_MUSIC_VOLUME_KEY,String(volumeOf(volume)));}catch{/* Optional. */}
}

type LoopDefinition=typeof CHAPTER_ORIGINAL_LOOPS[ChapterId];
type ReadLoop=(file:LoopDefinition["file"],signal:AbortSignal)=>Promise<ArrayBuffer>;
const readOriginal:ReadLoop=async(file,signal)=>{
  const url=new URL("./audio/loops/"+file,window.location.href);
  if(url.origin!==window.location.origin)throw Error("Foreign score");
  const response=await fetch(url,{signal,redirect:"error",credentials:"omit"});
  if(!response.ok)throw Error("Missing score");
  return response.arrayBuffer();
};
type Track={id:string;chapter:ChapterId;buffer?:AudioBuffer;pending?:AbortController;failed?:boolean};
type Voice={source:AudioBufferSourceNode;gain:GainNode};

/** Presentation only: one decoded track for the current, already-committed run. */
export class ChapterMusic {
  private ctx?:AudioContext;
  private track?:Track;
  private voice?:Voice;
  private enabled=false;
  private allowed=false;
  private closed=false;
  private volume:number;
  constructor(volume=DEFAULT_VOLUME,private readonly read:ReadLoop=readOriginal){this.volume=volumeOf(volume);}
  get playing(){return !!this.voice;}
  private sync=()=>{
    const {ctx,track}=this;
    if(!ctx||!track||this.closed||!this.enabled||!this.allowed||!this.volume||ctx.state!=="running")return;
    if(track.buffer&&!this.voice&&!track.failed){
      try{
        const source=ctx.createBufferSource(),gain=ctx.createGain();
        gain.gain.value=this.volume*CHAPTER_MUSIC_GAIN_CEILING;
        source.buffer=track.buffer;source.loop=true;source.loopStart=0;source.loopEnd=track.buffer.duration;
        source.connect(gain);gain.connect(ctx.destination);
        const voice={source,gain};
        this.voice=voice;
        source.onended=()=>{if(this.voice===voice)this.stopVoice(false);};
        source.start();
      }catch{this.stopVoice();track.failed=true;}
    }else if(!track.buffer&&!track.pending&&!track.failed){
      const pending=new AbortController();
      track.pending=pending;
      void this.load(ctx,track,pending);
    }
  };
  /** Only the explicit music control supplies a gesture-authorized shared context. */
  setEnabled(enabled:boolean,ctx?:AudioContext){
    if(!enabled){
      this.enabled=false;this.cancel();this.stopVoice();return false;
    }
    if(this.closed||!ctx||ctx.state==="closed")return false;
    if(ctx!==this.ctx){
      this.cancel();this.stopVoice();this.leaveConnection();
      if(this.track){this.track.buffer=undefined;this.track.failed=false;}
      this.ctx=ctx;
      this.ctx.addEventListener("statechange",this.sync);
    }
    this.enabled=true;this.sync();return true;
  }
  enter(id:string|undefined,chapter:ChapterId){
    this.leave();
    if(this.closed||typeof id!=="string"||!/^[0-9a-f]{32}$/.test(id)||!Object.hasOwn(CHAPTER_ORIGINAL_LOOPS,chapter))return;
    this.track={id,chapter};
    this.sync();
  }
  setAudible(allowed:boolean){
    if(allowed===this.allowed)return;
    this.allowed=allowed;
    if(allowed)this.sync();else {this.cancel();this.stopVoice();}
  }
  setVolume(volume:number){
    this.volume=volumeOf(volume);
    if(this.voice)this.voice.gain.gain.value=this.volume*CHAPTER_MUSIC_GAIN_CEILING;
    if(this.volume)this.sync();else {this.cancel();this.stopVoice();}
  }
  leave(){this.cancel();this.stopVoice();this.track=undefined;}
  close(){
    if(this.closed)return;
    this.closed=true;this.leave();this.leaveConnection();
  }
  private leaveConnection(){
    this.ctx?.removeEventListener("statechange",this.sync);this.ctx=undefined;
  }
  private cancel(){
    const track=this.track;
    if(!track?.pending)return;
    const pending=track.pending;
    track.pending=undefined;
    pending.abort();
  }
  private stopVoice(stop=true){
    const voice=this.voice;
    if(!voice)return;
    this.voice=undefined;
    voice.source.onended=null;
    if(stop)try{voice.source.stop();}catch{/* Already finished. */}
    voice.source.disconnect();voice.gain.disconnect();
  }
  private async load(ctx:AudioContext,track:Track,pending:AbortController){
    const asset=CHAPTER_ORIGINAL_LOOPS[track.chapter], signal=pending.signal;
    const same=()=>this.ctx===ctx&&this.track===track&&track.pending===pending;
    const abort=new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(Error("Cancelled score")),{once:true}));
    const timeout=setTimeout(()=>pending.abort(),8000);
    try{
      const buffer=await Promise.race([abort,(async()=>{
        const bytes=await this.read(asset.file,signal);
        if(signal.aborted||bytes.byteLength!==asset.bytes)throw Error("Invalid score bytes");
        const decoded=await ctx.decodeAudioData(bytes);
        if(!Number.isFinite(decoded.duration)||Math.abs(decoded.duration-asset.frames/44100)>.09)
          throw Error("Invalid score duration");
        return decoded;
      })()]);
      if(same()&&!signal.aborted)track.buffer=buffer;
    }catch{if(same())track.failed=true;}
    finally{
      clearTimeout(timeout);
      if(same()){track.pending=undefined;this.sync();}
    }
  }
}
