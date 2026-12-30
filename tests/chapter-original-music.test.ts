import {describe,expect,it} from "vitest";
import {isChapterId,type ChapterId} from "../src/core/chapterRules";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {CHAPTER_MUSIC_GAIN_CEILING,CHAPTER_ORIGINAL_LOOPS} from "../src/data/chapterOriginalLoops";
import {World} from "../src/core/world";
import {ChapterFeedbackAudio,CHAPTER_VOLUME_KEY} from "../src/services/chapterFeedbackAudio";
import {ChapterMusic,CHAPTER_MUSIC_VOLUME_KEY,readChapterMusicVolume,writeChapterMusicVolume} from "../src/services/chapterMusic";
import {decodeChapterRun} from "../src/services/expeditionStorage";

const list=Object.entries(CHAPTER_ORIGINAL_LOOPS);
const id=(n:number)=>n.toString(16).padStart(32,"0");
const fill=(file:string)=>{
  const at=list.findIndex(([,d])=>d.file===file);
  const bytes=new Uint8Array(at<0?320:list[at][1].bytes);
  bytes[0]=at+1;
  return bytes.buffer;
};
async function flush(){for(let i=0;i<12;i++)await Promise.resolve();}
function out(){
  let sourceId=0;
  const started:{id:number;loop:boolean;duration:number;until:number}[]=[],stopped:number[]=[],gains:number[]=[];
  const ctx=Object.assign(new EventTarget(),{
    currentTime:0,state:"running",destination:{},closes:0,
    createGain(){
      return { gain:{set value(n:number){gains.push(n);}},connect(){},disconnect(){} };
    },
    createBufferSource(){
      const id=++sourceId;
      return {
        loop:false,loopStart:0,loopEnd:0,
        buffer:undefined as undefined|{duration:number},onended:null as null|(()=>void),
        connect(){},disconnect(){},
        start(){if(!this.buffer)throw Error("No buffer"); started.push({id,loop:this.loop,duration:this.buffer.duration,until:this.loopEnd});},
        stop(){stopped.push(id);this.onended?.();},
      };
    },
    async decodeAudioData(bytes:ArrayBuffer){
      const marker=new Uint8Array(bytes)[0];
      return {duration:marker ? list[marker-1][1].frames/44100 : .24};
    },
    async resume(){},async close(){this.closes++;}
  });
  return {ctx,context:ctx as unknown as AudioContext,started,stopped,gains};
}

describe("private current-map original music",()=>{
  it("cannot start or fetch without an explicit gesture context and an admitted active run",async()=>{
    const {context,started,stopped}=out(),files:string[]=[];
    const music=new ChapterMusic(.4,async file=>{files.push(file);return fill(file);});
    music.setAudible(true);music.enter(id(1),"forest");
    expect(music.setEnabled(true,undefined)).toBe(false);
    await flush();expect(files).toEqual([]);expect(started).toEqual([]);
    music.leave();expect(music.setEnabled(true,context)).toBe(true);
    music.enter("forged","forest");music.enter(id(2),"eclipse" as ChapterId);
    await flush();expect(files).toEqual([]);
    music.enter(id(1),"forest");
    await flush();
    expect(files).toEqual([CHAPTER_ORIGINAL_LOOPS.forest.file]);expect(music.playing).toBe(true);
    expect(started).toEqual([{id:1,loop:true,duration:588000/44100,until:588000/44100}]);
    music.close();expect(stopped).toEqual([1]);
    music.enter(id(2),"garden");expect(music.setEnabled(true,context)).toBe(false);
    await flush();expect(files).toHaveLength(1);
  });
  it("uses one selected track, aborts stale work on replacement or camp and never replays old decoded work",async()=>{
    const {context,started,stopped}=out();
    const reads:{file:string;signal:AbortSignal;finish:(bytes:ArrayBuffer)=>void}[]=[];
    const music=new ChapterMusic(.32,(file,signal)=>new Promise(finish=>reads.push({file,signal,finish})));
    music.setEnabled(true,context);music.setAudible(true);music.enter(id(1),"forest");
    music.enter(id(2),"cavern");
    expect(reads.map(r=>r.file)).toEqual([CHAPTER_ORIGINAL_LOOPS.forest.file,CHAPTER_ORIGINAL_LOOPS.cavern.file]);
    expect(reads[0].signal.aborted).toBe(true);
    reads[0].finish(fill(reads[0].file));await flush();expect(started).toEqual([]);
    reads[1].finish(fill(reads[1].file));await flush();expect(started.map(x=>x.duration)).toEqual([18]);
    music.enter(id(3),"garden");
    expect(stopped).toEqual([1]);
    music.leave();expect(reads[2].signal.aborted).toBe(true);
    reads[2].finish(fill(reads[2].file));await flush();expect(started).toHaveLength(1);
    music.enter(id(4),"castle");reads[3].finish(fill(reads[3].file));await flush();
    expect(reads[3].file).toBe(CHAPTER_ORIGINAL_LOOPS.castle.file);expect(started).toHaveLength(2);
    music.close();expect(stopped).toEqual([1,2]);
  });
  it("rejects incorrect payloads without an unrelated track, and waits for a running shared context",async()=>{
    const {context,ctx,started}=out();ctx.state="suspended";
    const files:string[]=[];
    const music=new ChapterMusic(.32,async file=>{files.push(file);return new ArrayBuffer(44);});
    music.setEnabled(true,context);music.setAudible(true);music.enter(id(1),"garden");
    await flush();expect(files).toEqual([]);
    ctx.state="running";ctx.dispatchEvent(new Event("statechange"));await flush();
    expect(files).toEqual([CHAPTER_ORIGINAL_LOOPS.garden.file]);expect(started).toEqual([]);
    music.setAudible(false);music.setAudible(true);music.setVolume(.63);
    await flush();expect(files).toHaveLength(1);music.close();
  });
  it("independently mutes SFX and music, pauses on hide, and never closes the common context from the music bus",async()=>{
    const {context,ctx,started,stopped,gains}=out(),effects:string[]=[],files:string[]=[];
    const sfx=new ChapterFeedbackAudio(0,{create:()=>context,read:async file=>{effects.push(file);return fill(file);}});
    const music=new ChapterMusic(1,async file=>{files.push(file);return fill(file);});
    expect(sfx.unlock(true)).toBe(false);expect(sfx.musicContext(false)).toBeUndefined();
    music.setEnabled(true,sfx.musicContext(true));music.setAudible(true);music.enter(id(1),"garden");
    await flush();expect(effects).toEqual([]);expect(files).toEqual([CHAPTER_ORIGINAL_LOOPS.garden.file]);
    expect(gains[0]).toBe(CHAPTER_MUSIC_GAIN_CEILING);
    sfx.setVolume(.4);sfx.unlock(true);await sfx.ready();sfx.playBatch(["hurt"]);
    expect(effects).toHaveLength(8);expect(started.map(x=>x.loop)).toEqual([true,false]);
    music.setVolume(0);expect(stopped).toEqual([1]);expect(sfx.activeVoices).toBe(1);
    music.setVolume(.5);expect(started.map(x=>x.loop)).toEqual([true,false,true]);expect(files).toHaveLength(1);
    music.setAudible(false);expect(stopped).toEqual([1,3]);expect(sfx.activeVoices).toBe(1);
    music.setAudible(true);expect(started).toHaveLength(4);
    music.close();expect(stopped).toEqual([1,3,4]);expect(ctx.closes).toBe(0);
    sfx.close();expect(ctx.closes).toBe(1);
  });
  it("does not share a mute/volume key with SFX or old settings, and emits no gameplay mutation",async()=>{
    const kv=new Map<string,string>([["settings","unchanged"],[CHAPTER_VOLUME_KEY,"0.7"]]);
    const pref={getItem:(key:string)=>kv.get(key)??null,setItem:(key:string,val:string)=>void kv.set(key,val)};
    expect(readChapterMusicVolume(pref)).toBe(.32);
    writeChapterMusicVolume(pref,-2);expect(readChapterMusicVolume(pref)).toBe(0);
    writeChapterMusicVolume(pref,.27);expect(kv.get(CHAPTER_MUSIC_VOLUME_KEY)).toBe("0.27");
    expect(kv.get(CHAPTER_VOLUME_KEY)).toBe("0.7");expect(kv.get("settings")).toBe("unchanged");
    const w=new World(createChapterRun(freshChapterProgress(),"forest","ranger","standard",4027,id(1)));
    const silent=new World(decodeChapterRun(w.s));
    const {context}=out(),music=new ChapterMusic(.32,async file=>fill(file));
    w.chapterFeedback=new Set();music.setEnabled(true,context);
    const actual=w.s.environment?.mapId;
    if(!isChapterId(actual))throw Error("Invalid actual map");
    music.setAudible(true);music.enter(w.s.recordId,actual);
    await flush();expect(music.playing).toBe(true);
    for(let i=0;i<360;i++){
      const input={x:i%130<65?1:-1,y:i%100<50?0:1,aim:{x:2100,y:1900},skills:[i%85===0,false,false]};
      w.step(1/60,input);silent.step(1/60,input);expect(w.s).toEqual(silent.s);
    }
    music.close();
  });
});
