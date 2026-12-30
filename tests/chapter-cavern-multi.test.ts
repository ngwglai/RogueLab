import { describe,expect,it } from "vitest";
import { CAVERN_25_FENCE,CAVERN_MULTI_MODE,CAVERN_MULTI_STOP,cavernRecurringEligible,chapterModeScope } from "../src/core/chapterRules";
import { chapterAvailable,chapterBest } from "../src/core/chapterProgress";
import { selectEncounter } from "../src/core/endlessEncounterSchedule";
import { cavernMultiRoute } from "../src/core/cavern25Context";
import { admitCavern25 } from "../src/core/cavern25World";
import { spawn } from "../src/core/director";
import { newWave } from "../src/core/waves";
import { World } from "../src/core/world";
import { decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot } from "../src/services/expeditionStorage";
import { validateRun } from "../src/services/storage";
import { decodeCavernQa } from "../src/services/cavernQaStorage";
import { chapterEncounterArtKeys,cross25BodyArt,recurringArtOrdinal } from "../src/render/cross25Art";
import { ENEMIES } from "../src/data/content";
import type { Input,Run } from "../src/core/types";

const seed=158,id="8".repeat(32), input:Input={x:0,y:0,aim:{x:1800,y:1800}};
const dt=1/60;
function unitGate(stars:2|3=3){
 const slot=emptyChapterSlot();
 slot.progress.results=[
  {id:"1".repeat(32),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:1,bosses:0,deaths:1,seconds:797},
  {id:"2".repeat(32),chapter:"cavern",hero:"ranger",mode:"standard",victory:true,stars,bosses:4,deaths:stars===3?0:1,seconds:797},
 ];
 return slot;
}
const start=(s:ChapterSlot,roundMode:typeof CAVERN_MULTI_MODE|undefined=CAVERN_MULTI_MODE)=>
 nextChapterSlot(s,s.revision,{kind:"start",chapter:"cavern",hero:"ranger",mode:"endless",seed,id,roundMode});
const save=(slot:ChapterSlot,run:Run)=>decodeChapterSlot(JSON.parse(JSON.stringify(
 nextChapterSlot(slot,slot.revision,{kind:"save",run}))));
const read=(run:unknown)=>decodeChapterRun(JSON.parse(JSON.stringify(run)));
const choose=(w:World)=>{
  for(let n=0;w.s.phase==="upgrade";n++){
    expect(n).toBeLessThan(20);
    expect(w.choose(w.s.choices[0])).toBe(true);
  }
};
function before24(run:Run){
 const w=run.wave=newWave(24,0);
 w.status="active";w.announced=true;w.processed=w.spawned=w.budget;
 run.time=w.duration-.12;run.bossIndex=4;run.stats.bosses=4;
 run.player.weaponTimers.bow=1000;
 return run;
}
function hit(w:World,id:number){
 const e=w.s.enemies.find(e=>e.id===id)!;
 expect(e?.hp).toBeGreaterThan(0);
 w.damage(e,1e8,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
}
function seekFirst(w:World){
 for(let k=0;k<700&&!w.s.cavernMulti?.schedule.active&&!w.s.cavern25?.schedule.active;k++)w.step(dt,input);
}

describe("private Cave recurring, controlled checkpoints plus actual World authority",()=>{
  it("requires the real chapter rank and explicit new Ranger rule without making earlier modes inherit it",()=>{
   expect(chapterAvailable(unitGate(2).progress,"cavern","endless")).toBe(false);
   expect(()=>start(unitGate(2))).toThrow();
   expect(cavernRecurringEligible("cavern","ranger","endless")).toBe(true);
   expect(chapterModeScope("cavern","ranger","endless",true,CAVERN_MULTI_MODE)).toContain("每5波");
   for(const [chapter,hero,mode] of [["garden","ranger","endless"],["cavern","warrior","endless"],["cavern","ranger","standard"]] as const)
    expect(()=>nextChapterSlot(unitGate(),0,{kind:"start",chapter,hero,mode,seed,id,roundMode:CAVERN_MULTI_MODE})).toThrow();
   const good=start(unitGate()),plain=nextChapterSlot(unitGate(),0,{kind:"start",chapter:"cavern",hero:"ranger",mode:"endless",seed,id});
   expect(good.current?.chapterRoundMode).toBe(CAVERN_MULTI_MODE);
   expect(good.current?.wave?.number).toBe(1);
   expect(good.current?.cavernMulti).toBeUndefined();
   expect(()=>save(plain,good.current!)).toThrow();
   expect(()=>save(good,plain.current!)).toThrow();
   expect(()=>validateRun(good.current)).toThrow();expect(()=>decodeCavernQa(good.current)).toThrow();
   const a=new World(read(good.current)),b=new World(read(plain.current));
   for(let n=0;n<100;n++){a.step(dt,input);b.step(dt,input);}
   const {chapterRoundMode:_,...rest}=a.s;
   expect(rest).toEqual(b.s);
  });

  it("does not reopen the already settled single-wave save as a recurring campaign",()=>{
   const slot=nextChapterSlot(unitGate(),0,{kind:"start",chapter:"cavern",hero:"ranger",mode:"endless",seed,id});
   const w=new World(before24(read(slot.current)));
   seekFirst(w);
   expect(w.s.cavern25?.schedule.active?.encounter).toBe("warden");
   expect(w.s.cavernMulti).toBeUndefined();
   const checkpoint=save(slot,w.s);
   hit(w,w.s.cavern25!.schedule.active!.actors[0].id);w.step(dt,input);choose(w);
   w.s.time=w.s.wave!.startedAt+w.s.wave!.duration;w.step(dt,input);
   const sealed=decodeChapterSlot(nextChapterSlot(checkpoint,checkpoint.revision,{kind:"settle",run:w.s}));
   expect(sealed.current?.chapterFence).toBe(CAVERN_25_FENCE);
   const altered=structuredClone(sealed.current!);
   altered.chapterRoundMode=CAVERN_MULTI_MODE;
   expect(()=>read(altered)).toThrow();
   expect(()=>save(sealed,altered)).toThrow();
   const original=structuredClone(sealed.current!);
   const closed=new World(read(original));for(let n=0;n<15;n++)closed.step(dt,input);
   expect(closed.s.time).toBe(original.time);expect(closed.s.wave?.number).toBe(25);
  });

  it("keeps a blocked real reservation, never rolls another draw and restores original terrain safely",()=>{
   const w=new World(before24(read(start(unitGate()).current)));
   const real=w.s.rocks.slice(),p=w.s.player;
   w.s.rocks.push(...Array.from({length:16},(_,i)=>({x:p.x+Math.cos(i*Math.PI/8)*490,y:p.y+Math.sin(i*Math.PI/8)*490,r:85})));
   for(let i=0;i<700&&w.s.wave?.number!==25;i++)w.step(dt,input);
   expect(w.s.cavernMulti?.waiting).toBe("placement");
   const before={rng:w.s.rng,id:w.s.nextId,ordinal:w.s.bossIndex};
   for(let i=0;i<5;i++)admitCavern25(w,spawn);
   expect({rng:w.s.rng,id:w.s.nextId,ordinal:w.s.bossIndex}).toEqual(before);
   w.s.rocks=real;admitCavern25(w,spawn);
   expect(w.s.cavernMulti?.schedule.active?.encounter).toBe("warden");
   expect(read(w.s).cavernMulti?.schedule.active).toEqual(w.s.cavernMulti?.schedule.active);
  });

  it("proves 25/30/35, half twins, ordinary Wave53 and two compactions with only the real World clock after opening",()=>{
   let slot=start(unitGate()), w=new World(before24(read(slot.current)));
   const actual:Array<{ordinal:number;members:number[];encounter:string}>=[];
   let partial=false,regular=false;
   for(let i=0;i<160000&&!w.s.chapterFence;i++){
    const s=w.s;
    w.heal(s.player.maxHp);
    choose(w);
    if(s.cavernMulti&&s.wave?.number===53&&!regular){
     regular=true;slot=save(slot,s);w=new World(read(slot.current));
    }
    const q=w.s.cavernMulti?.schedule.active;
    if(q&&!actual.some(x=>x.ordinal===q.ordinal)){
     const seen={ordinal:q.ordinal,members:q.actors.map(e=>e.id),encounter:q.encounter};
     actual.push(seen);
     expect(cavernMultiRoute(w.s)).toBe(true);
     expect(selectEncounter("cavern","endless",seed,q.ordinal)?.encounter.id).toBe(seen.encounter);
     expect(recurringArtOrdinal(w.s)).toBe(q.ordinal);
     const assets=chapterEncounterArtKeys(w.s);
     for(const e of w.s.enemies.filter(e=>seen.members.includes(e.id))){
      expect(cross25BodyArt(w.s,e,id=>assets.includes(id))).toBeTruthy();
      expect(cross25BodyArt(w.s,{...e,id:e.id+654321},()=>true)).toBeUndefined();
     }
     slot=save(slot,w.s);
     w=new World(read(slot.current));
     const prize=w.s.stats.bosses;
     hit(w,seen.members[0]);w.step(dt,input);choose(w);
     if(q.actors.length===2){
      expect(w.s.stats.bosses).toBe(prize);
      expect(w.s.cavernMulti?.defeated).toEqual([seen.members[0]]);
      slot=save(slot,w.s);w=new World(read(slot.current));
      expect(w.s.cavernMulti?.defeated).toEqual([seen.members[0]]);
      hit(w,seen.members[1]);w.step(dt,input);choose(w);partial=true;
     }
     expect(w.s.stats.bosses).toBe(prize+1);
     expect(w.s.rocks.some(x=>x.cavernObstacle&&seen.members.includes(x.cavernObstacle.owner))).toBe(false);
     slot=save(slot,w.s);w=new World(read(slot.current));
    }
    // Controlled unit burden reducer, NOT part of the unassisted long-run receipt.
    for(const e of w.s.enemies)if(!ENEMIES[e.kind].boss&&e.hp>0)
      w.damage(e,1e8,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
    w.step(.05,input);
   }
   expect(partial).toBe(true);expect(regular).toBe(true);
   expect(actual.map(x=>x.ordinal)).toEqual([5,6,7,8,9,10,11,12,13,14]);
   expect(actual.slice(0,3).map(x=>x.encounter)).toEqual(["warden","twins","crystalQueen"]);
   expect(new Set(actual.flatMap(x=>x.members)).size).toBe(actual.flatMap(x=>x.members).length);
   const s=w.s,m=s.cavernMulti!;
   expect(s.wave?.number).toBe(70);expect(s.chapterFence).toBe(CAVERN_MULTI_STOP);
   expect(m.history.map(x=>x.receipt.ordinal)).toEqual([7,8,9,10,11,12,13,14]);
   expect(m.compacted).toEqual({ordinal:6,highActorId:actual[1].members.at(-1)});
   expect(m.cleared).toBeUndefined();
   for(const corruption of [
    (r:Run)=>{delete r.cavernMulti!.compacted;},
    (r:Run)=>{r.cavernMulti!.history.splice(2,1);},
    (r:Run)=>{r.cavernMulti!.history[0].receipt.actors[0].id=r.cavernMulti!.compacted!.highActorId;},
    (r:Run)=>{r.cavernMulti!.history[1].receipt.actors[0].id=r.cavernMulti!.history[0].receipt.actors[0].id;},
    (r:Run)=>{r.stats.bosses--;}
   ]){
    const copy=structuredClone(s);corruption(copy);expect(()=>read(copy)).toThrow();
   }
   const sealed=decodeChapterSlot(nextChapterSlot(slot,slot.revision,{kind:"settle",run:s}));
   expect(chapterBest(sealed.progress,"cavern")).toBe(3);
   expect(sealed.progress.results.at(-1)).toMatchObject({supportedStop:CAVERN_MULTI_STOP,stars:0,bosses:14});
   expect(nextChapterSlot(sealed,sealed.revision,{kind:"settle",run:s})).toBe(sealed);
   expect(()=>nextChapterSlot(sealed,sealed.revision,{kind:"restore-backup"})).toThrow();
   const raw=JSON.stringify(w.s);
   for(let i=0;i<120;i++)w.step(dt,input);
   expect(JSON.stringify(w.s)).toBe(raw);
  },90000);
});
