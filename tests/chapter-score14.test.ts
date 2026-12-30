import {describe,it,expect,vi,afterEach} from "vitest";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {ChapterScore14,scorePool,MENU_SCORE,type ScoreState} from "../src/services/chapterScore14";
import type {Run} from "../src/core/types";
import type {ChapterId} from "../src/core/chapterRules";
import metadata from "../docs/ost-v1.14-metadata.json";
const maps:ChapterId[]=["forest","cavern","garden","castle"];
let state:ScoreState={zone:"forest",wave:1,boss:false,win:false,endless:false,run:true,menu:1};
afterEach(()=>vi.unstubAllGlobals());
describe("original OST 1.14",()=>{
 it("checks all 24 original user-supplied MP3s byte-for-byte",()=>{
   expect(readdirSync("media/ost").sort()).toEqual(metadata.map(x=>x.file).sort());
   expect(metadata).toHaveLength(24);
   for(const x of metadata){const b=readFileSync("media/ost/"+x.file);expect(b.length).toBe(x.bytes);expect(createHash("sha256").update(b).digest("hex")).toBe(x.sha256);}
 });
 it("maps menu and actual waves/boss presence, including twins and finale",()=>{
   expect(Object.values(MENU_SCORE)).toContain(6);
   for(const [z,zone] of maps.entries()){
     const base={...state,zone};const pool=(wave:number,boss=false,win=false,endless=false)=>scorePool({...base,wave,boss,win,endless},"original",[],false).ids;
     expect(pool(1)).toEqual([7+z*3]);expect(pool(5,true)).toEqual([19+z]);expect(pool(5)).toEqual([7+z*3]);
     expect(pool(6)).toEqual([8+z*3]);expect(pool(10,true)).toEqual([19+z]);expect(pool(11)).toEqual([8+z*3]);
     expect(pool(16)).toEqual([9+z*3]);expect(pool(20,true)).toEqual([z===3?23:19+z]);expect(pool(20,false,true)).toEqual([24]);
     expect(pool(21,false,false,true)).toEqual([7+z*3,8+z*3,9+z*3]);
   }
 });
 it("keeps public selection distinct from local classic without broken public paths",()=>{
   expect(scorePool(state,"random",[],false).ids).toHaveLength(24);
   expect(scorePool(state,"classic",[],false).ids).toEqual([]);
   expect(scorePool(state,"mix",[],false).ids).toEqual([7]);
   expect(scorePool(state,"custom",[1,101,1,99,24],false).ids).toEqual([1,24]);
   expect(scorePool(state,"random",[],true).ids).toHaveLength(36);
   expect(scorePool(state,"classic",[],true).ids).toEqual([111,110,104]);
   expect(scorePool(state,"mix",[],true).ids).toEqual([7,111,110,104]);
   expect(scorePool(state,"off",[],true).ids).toEqual([]);
 });
 it("crossfades, resumes the correct position, skips broken files and respects pause/visibility",()=>{
   class AudioFake {
     currentTime=0;paused=true;duration=120;readyState=4;ended=false;src="";volume=0;preload="";
     onended:(()=>void)|null=null;onerror:(()=>void)|null=null;
     play(){this.paused=false;return Promise.resolve();} pause(){this.paused=true;} removeAttribute(){this.src="";} load(){}
   }
   vi.stubGlobal("Audio",AudioFake);const document={hidden:false};vi.stubGlobal("document",document);
   const m=new ChapterScore14(.5,undefined,undefined);
   const inner=m as any;
   m.setEnabled(true,{state:"running"} as AudioContext);expect(m.track).toBe(1);
   m.enter("run","forest");expect(m.track).toBe(7);
   const s={recordId:"run",enemies:[],wave:{number:1},phase:"playing",mode:"standard"} as unknown as Run;
   inner.current.a.currentTime=31;
   (s.wave as any).number=5;(s.enemies as any[]).push({hp:100,bossOrdinal:1});
   m.update(s,false);expect(m.track).toBe(19);
   for(let i=0;i<15;i++)inner.tick();expect(inner.live).toHaveLength(1);
   s.enemies=[];m.update(s,false);expect(m.track).toBe(7);expect(inner.current.a.currentTime).toBe(31);
   (s.wave as any).number=6;m.update(s,false);expect(m.track).toBe(8);
   m.setAudible(false);expect(m.playing).toBe(false);m.setAudible(true);expect(m.playing).toBe(true);
   s.phase="victory";m.update(s,false);expect(m.track).toBe(24);m.setAudible(false);expect(m.playing).toBe(true);
   document.hidden=true;inner.sync();expect(m.playing).toBe(false);document.hidden=false;
   inner.mode="custom";inner.selected=[1,3];m.setAudible(true);inner.sync(true);const id=m.track;inner.current.a.onerror();expect(m.track).not.toBe(id);
   inner.mode="off";inner.sync();expect(m.playing).toBe(false);expect(inner.live).toHaveLength(0);m.close();
 });
});
