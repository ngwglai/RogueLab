import type {ChapterId} from "../core/chapterRules";
import {MAP_PLAYLISTS,MUSIC_GAINS,type MusicTrackId} from "../data/audio";
import {resourceUrl} from "./resourceUrl";

// The local chapter build has the original twelve tracks. The castle inherits
// the final area playlist. No audio data is requested until music is enabled.
export class ChapterPlaylist06{
 private audio?:HTMLAudioElement;
 private allowed=false;
 private enabled=false;
 private queue:readonly MusicTrackId[]=[];
 private index=0;
 private errors=0;
 private run?:string;
 constructor(private volume:number){}
 get playing(){return !!this.audio&&!this.audio.paused;}
 setEnabled(on:boolean,ctx?:AudioContext){
  this.enabled=!!(on&&ctx&&ctx.state!=="closed");
  this.errors=0;
  this.sync();return this.enabled;
 }
 setVolume(n:number){this.volume=Number.isFinite(n)?Math.max(0,Math.min(n,1)):0;this.sync();}
 setAudible(on:boolean){if(this.allowed!==on){this.allowed=on;this.sync();}}
 private stop(){
  const a=this.audio;if(!a)return;
  this.audio=undefined;a.onended=a.onerror=null;a.pause();a.removeAttribute("src");a.load();
 }
 private sync(){
  if(!this.allowed||!this.enabled||!this.queue.length||!this.volume){this.audio?.pause();return;}
  if(this.errors>=this.queue.length)return;
  const id=this.queue[this.index];
  if(!this.audio){
   const a=this.audio=new Audio();
   const next=(failed:boolean)=>{
    if(this.audio!==a)return;
    this.stop();this.errors=failed?this.errors+1:0;
    this.index=(this.index+1)%this.queue.length;this.sync();
   };
   a.onended=()=>next(false);a.onerror=()=>next(true);
   a.src=resourceUrl("audio/battle-"+id+".mp3");
  }
  const a=this.audio;a.volume=this.volume*MUSIC_GAINS[id];
  if(a.paused)void a.play().catch(()=>{/* User gestures and visibility changes retry playback. */});
 }
 enter(run:string|undefined,map:ChapterId){
  if(!run||this.run!==run){this.leave();if(!run)return;}
  this.run=run;this.queue=MAP_PLAYLISTS[map==="castle"?"eclipse":map];this.sync();
 }
 leave(){this.stop();this.queue=[];this.index=0;this.errors=0;this.run=undefined;}
 close(){this.enabled=false;this.leave();}
}
