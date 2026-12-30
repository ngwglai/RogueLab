import { CAVERN_25_FENCE,CAVERN_MULTI_STOP,GARDEN_25_FENCE,GARDEN_MULTI_STOP,CASTLE_25_FENCE,CASTLE_MULTI_STOP } from "../src/core/chapterRules";
import {describe,expect,it} from "vitest";
import {spawn} from "../src/core/director";
import {createChapterRun,freshChapterProgress,chapterResult} from "../src/core/chapterProgress";
import {CHAPTER_FEEDBACK_CUES,chapterSettlementCue,type ChapterFeedbackCue} from "../src/core/chapterFeedbackCues";
import {World} from "../src/core/world";
import {LIMITS,xpNeeded} from "../src/data/content";
import {placeDrop} from "../src/core/drops";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
import {ChapterFeedbackAudio,CHAPTER_VOLUME_KEY,readChapterVolume,writeChapterVolume} from "../src/services/chapterFeedbackAudio";
import type {Run} from "../src/core/types";

const id=(n:number)=>n.toString(16).padStart(32,"0");
const create=(role:"ranger"|"warrior"="ranger",seed=4027)=>
  new World(createChapterRun(freshChapterProgress(),"forest",role,"standard",seed,id(seed)));
const idle={x:0,y:0};
function exactSilentFixture(w:World){
  const s=w.s;
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;
  s.wave!.status="active";
  s.player.weaponTimers.bow=s.player.weaponTimers.blade=600;
}
function mockAudio(){
  const files:string[]=[],started:number[]=[],stopped:number[]=[];
  const count={contexts:0,volume:0,closes:0};
  const ctx={
    currentTime:0,state:"running",destination:{},
    createGain(){const i=++count.volume;return {gain:{value:0},i,connect(){},disconnect(){}};},
    createBufferSource(){
      const id=count.volume;
      return {buffer:undefined as undefined|AudioBuffer,onended:null as null|(()=>void),connect(){},disconnect(){},
        start(){started.push(id);},stop(){stopped.push(id);this.onended?.();}};
    },
    async decodeAudioData(){return {duration:.24};},
    async resume(){},async close(){count.closes++;},
  };
  const control=new ChapterFeedbackAudio(.4,{
    create(){count.contexts++;return ctx as unknown as AudioContext;},
    async read(file){files.push(file);return new ArrayBuffer(320);},
  });
  return {files,started,stopped,count,ctx,control};
}

describe("isolated four-chapter audio, with no game state ownership",()=>{
  it("creates no context on construction, untrusted events or mute; requests only the eight exact samples",async()=>{
    const {control,count,ctx,files,started,stopped}=mockAudio();
    expect(control.unlock(false)).toBe(false);expect(count.contexts).toBe(0);
    control.setVolume(0);expect(control.unlock(true)).toBe(false);
    expect(files).toEqual([]);
    control.setVolume(.4);expect(control.unlock(true)).toBe(true);
    await control.ready();
    expect(count.contexts).toBe(1);
    expect(files.sort()).toEqual(Object.values(CHAPTER_FEEDBACK_CUES).map(x=>x.file).sort());
    control.playBatch(["attackBow","attackBow","attackBlade","hurt"]); // coalesced attack family
    expect(started).toHaveLength(2);
    ctx.currentTime=1;control.setVolume(0);expect(stopped).toHaveLength(2);
    const hidden=new Set<ChapterFeedbackCue>(["victory"]);
    control.frame(hidden,false);expect(hidden.size).toBe(0);
    control.playBatch(["hurt"]);expect(started).toHaveLength(2);
    control.setVolume(.2);control.playBatch(hidden);expect(started).toHaveLength(2);
    control.close();expect(count.closes).toBe(1);expect(control.unlock(true)).toBe(false);
  });
  it("uses at most five voices and a committed settlement supersedes low-priority sound",async()=>{
    const {control,started,stopped}=mockAudio();expect(control.unlock(true)).toBe(true);await control.ready();
    control.playBatch(["attackBlade","hurt","pickup","level","dangerArmed"]);
    expect(control.activeVoices).toBe(5);
    control.playBatch(["victory"]);
    expect(started).toHaveLength(6);expect(stopped).toHaveLength(1);expect(control.activeVoices).toBe(5);
    control.playBatch(["failure"]);expect(started).toHaveLength(6); // same timeline family
    control.stopVoices();expect(control.activeVoices).toBe(0);
  });
  it("uses a separate bounded preference, not the released settings or any stored chapter slot",()=>{
    const saved=new Map<string,string>([["settings","old"],["volume","ordinary"]]);
    const prefs={getItem:(k:string)=>saved.get(k)??null,setItem:(k:string,v:string)=>{saved.set(k,v);}};
    expect(readChapterVolume(prefs)).toBe(.4);
    writeChapterVolume(prefs,.2);expect(readChapterVolume(prefs)).toBe(.2);
    expect(saved.get(CHAPTER_VOLUME_KEY)).toBe("0.2");
    expect(saved.get("settings")).toBe("old");expect(saved.get("volume")).toBe("ordinary");
    saved.set(CHAPTER_VOLUME_KEY,"Infinity");expect(readChapterVolume(prefs)).toBe(.4);
    writeChapterVolume(prefs,-9);expect(readChapterVolume(prefs)).toBe(0);
  });
  it("only emits bow after real successful release; shield-only and rejected volleys are silent",()=>{
    const w=create(),s=w.s,p=s.player;
    w.chapterFeedback=new Set();
    const aim={x:p.x+150,y:p.y};
    for(let i=0;i<LIMITS.bullets;i++)expect(w.shoot(p,{x:1,y:0},1,"bow","neutral")).toBe(true);
    expect(w.cast(0,aim)).toBe(false);
    expect(w.chapterFeedback.has("attackBow")).toBe(false);
    s.bullets.length=0;expect(w.cast(0,aim)).toBe(true);
    expect(s.bullets.length).toBe(7);expect(w.chapterFeedback.has("attackBow")).toBe(true);
    p.shield=100;p.invincible=0;w.hurt(12);expect(w.chapterFeedback.has("hurt")).toBe(false);
    const hp=p.hp;p.shield=0;p.invincible=0;w.hurt(12);
    expect(p.hp).toBeLessThan(hp);expect(w.chapterFeedback.has("hurt")).toBe(true);
  });
  it("authorizes blade, pickup, level and danger by native actions, not a key or a generic warning",()=>{
    const w=create("warrior"),s=w.s,p=s.player;
    w.chapterFeedback=new Set();exactSilentFixture(w);
    const e=spawn(w,"crawler",{x:p.x+60,y:p.y})!;e.freeze=2;
    w.grid.rebuild(s.enemies);
    expect(w.cast(0,e)).toBe(true); // winds up, not yet a swing
    expect(w.chapterFeedback.has("attackBlade")).toBe(false);
    expect(w.cast(2,e)).toBe(true);
    expect(w.chapterFeedback.has("attackBlade")).toBe(true);
    const deck=s.deck!;
    placeDrop(s,p,"positive",1);
    s.gems.push({x:p.x,y:p.y,value:xpNeeded(1)+1});
    w.step(1/60,idle);expect(deck.earned.positive).toBe(1);
    expect(w.chapterFeedback.has("pickup")).toBe(true);
    // A queued actual drop interrupts level processing until this real choice.
    expect(w.choose(s.choices[0])).toBe(true);
    if(!w.chapterFeedback.has("level"))w.step(1/60,idle);
    expect(s.player.level).toBeGreaterThan(1);expect(w.chapterFeedback.has("level")).toBe(true);
    w.sound("warning");w.zone(p,52,0,"harmless",true,.5);
    w.zone(p,52,20,"instant",true,0);expect(w.chapterFeedback.has("dangerArmed")).toBe(false);
    expect(w.zone(p,52,20,"delayed",true,.5)).toBeDefined();
    expect(w.chapterFeedback.has("dangerArmed")).toBe(true);
    w.chapterFeedback.clear();
    expect(w.shoot(p,{x:1,y:0},12,"enemy","test",true,
      {motion:{wait:.5,turn:0,track:0,bounces:0,owner:e.id}})).toBe(true);
    expect(w.chapterFeedback.has("dangerArmed")).toBe(true);
  });
  it("never changes the live snapshot; terminal notification requires a newly committed real slot result",()=>{
    const w=create("ranger"),s=w.s,old=new World(decodeChapterRun(s));
    w.chapterFeedback=new Set();
    for(let i=0;i<300;i++){
      const input={x:i%106<52?1:-1,y:i%88<44?1:0,aim:{x:2000,y:1900},skills:[i%65===0,i%175===0,false]};
      w.step(1/60,input);old.step(1/60,input);
      expect(w.s).toEqual(old.s);
    }
    const start=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:12,id:id(1)});
    const authored=new World(decodeChapterRun(start.current!));
    authored.s.player.invincible=0;
    authored.hurt(1e8);
    for(let i=0;i<20&&authored.s.phase==="dying";i++)authored.advancePresentation(.12);
    expect(authored.s.phase).toBe("dead");
    const terminal=chapterResult(authored.s)!;
    expect(chapterSettlementCue(start.progress.results,start.progress.results,terminal.id)).toBeUndefined();
    const done=nextChapterSlot(start,1,{kind:"settle",run:authored.s});
    expect(chapterSettlementCue(start.progress.results,done.progress.results,terminal.id)).toBe("failure");
    expect(chapterSettlementCue(done.progress.results,done.progress.results,terminal.id)).toBeUndefined();
  });
});


it("uses a success cue only for a newly committed supported stop on its actual map",()=>{
  const id="b".repeat(32);
  for(const [chapter,supportedStop] of [
    ["cavern",CAVERN_25_FENCE],["cavern",CAVERN_MULTI_STOP],["garden",GARDEN_25_FENCE],
    ["garden",GARDEN_MULTI_STOP],["castle",CASTLE_25_FENCE],["castle",CASTLE_MULTI_STOP],
  ] as const){
    const result={id,chapter,supportedStop,victory:false,stars:0};
    const original=JSON.stringify(result);
    expect(chapterSettlementCue([], [result], id)).toBe("victory");
    expect(chapterSettlementCue([result],[result],id)).toBeUndefined();
    expect(chapterSettlementCue([],[],id)).toBeUndefined();
    expect(chapterSettlementCue([], [result], "c".repeat(32))).toBeUndefined();
    expect(chapterSettlementCue([], [{...result,chapter:"forest"}], id)).toBe("failure");
    expect(JSON.stringify(result)).toBe(original);
  }
  expect(chapterSettlementCue([], [{id,chapter:"garden",victory:false}], id)).toBe("failure");
});
