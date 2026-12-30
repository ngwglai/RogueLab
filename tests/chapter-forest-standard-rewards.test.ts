import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {chapterAvailable,chapterResult} from "../src/core/chapterProgress";
import {PRIVATE_CHAPTER_HEROES,supportsChapterForestPool} from "../src/core/chapterRules";
import {buy,forge,price} from "../src/core/market";
import {ENEMIES} from "../src/data/content";
import {CHAPTER_V2_DATABASE,decodeChapterRun,emptyChapterSlot,readChapterCastlePair,readChapterSharedWallet,updateChapterSlot,updateChapterForestPair} from "../src/services/expeditionStorage";
import {CHAPTER_FOREST_KEY,canJoinForest,decodeForestLedger,type ForestLedger} from "../src/services/chapterForestContinuation";
import type {Input,Run} from "../src/core/types";

const clone=structuredClone,lane="chapters-v2" as const,dt=1/60,seed=2346;
const read=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)),lane);
function mockIDB(){
 const data=new Map<string,unknown>(),opens:string[]=[];
 let fail=false,tail=Promise.resolve(), active:{onversionchange?:()=>void}|undefined;
 vi.stubGlobal("indexedDB",{open(name:string){
  opens.push(name);
  const req={result:{onversionchange:undefined as (()=>void)|undefined,close(){active=undefined;},transaction(_store:string,mode:string){
   const prev=tail;let finish:()=>void=()=>{};
   tail=new Promise<void>(resolve=>{finish=resolve;});
   const reads:{key:string;req:{result:unknown;onsuccess?:()=>void}}[]=[];
   const writes=new Map<string,unknown>();let aborted=false;
   const tx={oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,abort(){aborted=true;},
    objectStore(){return {get(key:string){
      const req={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};reads.push({key,req});return req;
     },put(v:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,clone(v));}};},
   };
   void prev.then(()=>{
    for(const {key,req} of reads){req.result=clone(data.get(key));req.onsuccess?.();}
    if(!aborted&&!fail){for(const [k,v] of writes)data.set(k,v);tx.oncomplete?.();}else tx.onabort?.();
    finish();
   });
   return tx;
  }},onsuccess:undefined as (()=>void)|undefined};
  active=req.result;queueMicrotask(()=>req.onsuccess?.());return req;
 }});
 return {data,opens,reopen:()=>{expect(active?.onversionchange).toBeTypeOf("function");active?.onversionchange?.();}, fail:(v:boolean)=>{fail=v;}, snapshot:()=>new Map([...data].map(([k,v])=>[k,clone(v)])),
  replay:(s:Map<string,unknown>)=>{data.clear();for(const [k,v] of s)data.set(k,clone(v));}};
}


const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]] as const;
const safeRuns=(x:Run)=>["victory","dead"].includes(x.phase);
function inputFor(s:Run,old:Input,step:number):Input {
 const p=s.player;
 if(step%12!==0)return {...old,dash:false,skills:[false,false,false]};
 let aim={x:p.x+p.dx*10,y:p.y+p.dy*10}, near=Infinity, boss=false;
 for(const e of s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget){
   const ds=(p.x-e.x)**2+(p.y-e.y)**2, bossNear=ENEMIES[e.kind].boss&&ds<600**2;
   if((!boss||bossNear)&&(ds<near||bossNear&&!boss)){aim={x:e.x,y:e.y};near=ds;boss=bossNear;}
 }
 const center={x:1800+Math.cos(s.time*.29)*420,y:1800+Math.sin(s.time*.29)*420};
 let score=-Infinity,move:readonly [number,number]=dirs[0];
 for(const d of dirs){
   const n=Math.hypot(...d),x=p.x+d[0]*144/n,y=p.y+d[1]*144/n;
   let cost=Math.hypot(x-center.x,y-center.y)*.09;
   for(const e of s.enemies)if(e.hp>0&&Math.abs(e.x-p.x)<320&&Math.abs(e.y-p.y)<320){
     const gap=Math.hypot(x-e.x,y-e.y)-e.r;
     cost+=Math.max(0,155-gap)*1.7;
   }
   for(const b of s.bullets)if(b.enemy&&Math.abs(b.x-p.x)<250&&Math.abs(b.y-p.y)<250){
     cost+=Math.max(0,76-Math.hypot(x-b.x,y-b.y))*.45;
   }
   if(s.rocks.some(r=>Math.hypot(x-r.x,y-r.y)<r.r+24))cost+=380;
   if(x<320||x>3280||y<320||y>3280)cost+=430;
   if(-cost>score){score=-cost;move=d;}
 }
 return {x:move[0],y:move[1],aim,dash:near<155**2&&p.dashCd<=0,dashAim:{x:p.x+move[0]*150,y:p.y+move[1]*150},
   skills:[near<650**2&&p.cooldowns[0]<=0,(p.hp<p.maxHp*.73||near<240**2)&&p.cooldowns[1]<=0,
       (boss||s.enemies.filter(e=>e.hp>0&&(e.x-p.x)**2+(e.y-p.y)**2<320**2).length>=5)&&p.cooldowns[2]<=0]};
}

const id=(x:string)=>x.repeat(32);
const start=(x:string,hero="ranger",mode:"standard"|"endless"="standard")=>({kind:"start" as const,chapter:"forest" as const,hero,mode,id:id(x),seed});
async function plain(w:World,onDying?:(v:Run)=>void,save?:()=>Promise<World>){
 let cmd:Input={x:0,y:0,aim:{x:1800,y:1800}},steps=0,buys=0,forges=0;
 for(let f=0;f<45000&&!safeRuns(w.s);f++){
  const s=w.s;
  if(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);continue;}
  if(s.phase==="revive"){expect(w.revive()).toBe(true);continue;}
  if(s.phase==="dying"||s.phase==="reviving"){w.advancePresentation(dt);continue;}
  if(steps%15===0){
   if(buys<2&&s.journey!.gold>=price(s,"bow")&&buy(s,"bow"))buys++;
   if(forges<10&&s.journey!.gold>=price(s)&&forge(s,0))forges++;
  }
  cmd=inputFor(s,cmd,steps);
  const prior=onDying&&s.player.hp<32&&s.wave?.number===7?clone(s):undefined;
  w.step(dt,cmd);steps++;
  if(prior&&w.s.phase==="dying")onDying?.(prior);
  if(steps===720&&w.s.phase==="playing"&&save)w=await save();
 }
 expect(safeRuns(w.s)).toBe(true);return w;
}
function until(w:World,end:()=>boolean,omitLast=false,before?: (s:Run)=>void,shop?:{buy:number,forge:number}) {
 const input={x:0,y:0,aim:{x:1800,y:1800}};
 for(let i=0;i<60000&&!end();i++){
   const s=w.s;
   if(s.phase==="upgrade"){expect(w.choose(s.choices[0])).toBe(true);continue;}
   expect(s.phase).toBe("playing");
   if(shop&&i%15===0){
     if(!shop.buy&&s.journey!.gold>=price(s,"bow")&&buy(s,"bow"))shop.buy++;
     if(!shop.forge&&s.journey!.gold>=price(s)&&forge(s,0))shop.forge++;
   }
   if(i%30===0)w.heal(s.player.maxHp);
   for(const e of s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget&&!(omitLast&&e.kind==="flora"))
     w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
   if(s.wave?.number===20&&s.wave.startedAt+s.wave.duration-s.time<.1)before?.(s);
   w.step(dt,input);
 }
 expect(end()).toBe(true);
}
function die(w:World,revive:boolean){
 while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
 for(let i=0;i<600&&w.s.player.invincible>0;i++)w.step(dt,{x:0,y:0,aim:{x:1800,y:1800}});
 expect(w.s.player.invincible).toBeLessThanOrEqual(0);
 w.hurt(1e9);
 for(let i=0;i<200&&w.s.phase==="dying";i++)w.advancePresentation(dt);
 if(revive){
  expect(w.s.phase).toBe("revive");expect(w.revive()).toBe(true);
  for(let i=0;i<200&&w.s.phase==="reviving";i++)w.advancePresentation(dt);
  expect(w.s.phase).toBe("playing");
 }else{
  if(w.s.phase==="revive")w.declineRevival();
  expect(w.s.phase).toBe("dead");
 }
}
const base=(s:Run)=>Math.floor(s.stats.kills/16+s.stats.bosses*12);
const last=(l:ForestLedger)=>l.standard.at(-1)!;

it("pays the unassisted 266-kill W7 death once and every genuine low/high standard, but only a qualifying current three-star may continue",async()=>{
 const db=mockIDB();
 try{
  const contracts=[];
  for(const [index,hero] of PRIVATE_CHAPTER_HEROES.entries()){
   const entry=await updateChapterSlot(0,start(String(index+1),hero),lane);
   const d=await readChapterCastlePair();
   expect(d.continuation.eligible).toBe(entry.current!.recordId);
   expect(entry.current!.character).toBe(hero);
   expect(!!entry.current!.chapterCardPool).toBe(supportsChapterForestPool("forest",hero));
   await expect(updateChapterSlot(entry.revision,{kind:"settle",run:entry.current!},lane)).rejects.toThrow();
   expect(d.continuation.standard).toEqual([]);
   contracts.push({hero,cardPool:entry.current!.chapterCardPool??null,enrolled:true});
   db.replay(new Map());
  }
  const immediate=await updateChapterSlot(0,start("0"),lane);
  const genuineZero=new World(read(immediate.current!));
  die(genuineZero,false);
  const emptyDeath=await updateChapterSlot(immediate.revision,{kind:"settle",run:genuineZero.s},lane);
  expect(last((await readChapterCastlePair()).continuation)).toEqual({id:id("0"),kills:0,bosses:0,starGain:0,dust:0});
  expect(await updateChapterSlot(emptyDeath.revision,{kind:"settle",run:genuineZero.s},lane)).toEqual(emptyDeath);
  db.replay(new Map());
  let begun=await updateChapterSlot(0,start("b"),lane);
  let ordinary=new World(read(begun.current!));
  ordinary=await plain(ordinary,undefined,async()=>{
   begun=await updateChapterSlot(begun.revision,{kind:"save",run:ordinary.s},lane);
   db.reopen();
   expect((await readChapterCastlePair()).campaign).toEqual(begun);
   return new World(read(begun.current!));
  });
  expect(ordinary.s.wave?.number).toBe(7);expect(ordinary.s.stats.kills).toBe(266);
  expect(chapterResult(ordinary.s)).toMatchObject({victory:false,stars:0,bosses:0,deaths:1});
  const open=db.snapshot();
  db.data.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
  const historical=await updateChapterSlot(begun.revision,{kind:"settle",run:ordinary.s},lane);
  expect(await readChapterSharedWallet()).toMatchObject({forest:0,balance:0});
  expect(historical.progress.results).toHaveLength(1);
  expect((await readChapterCastlePair()).continuation.standard).toEqual([]);
  db.replay(open);
  const forged=clone(ordinary.s);forged.player.hp=1;
  await expect(updateChapterSlot(begun.revision,{kind:"settle",run:forged},lane)).rejects.toThrow();
  expect(db.snapshot()).toEqual(open);
  db.fail(true);
  await expect(updateChapterSlot(begun.revision,{kind:"settle",run:ordinary.s},lane)).rejects.toThrow();
  expect(db.snapshot()).toEqual(open);
  db.fail(false);
  const race=await Promise.allSettled([1,2].map(()=>updateChapterSlot(begun.revision,{kind:"settle",run:ordinary.s},lane)));
  expect(race.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  let scene=await readChapterCastlePair();
  expect(last(scene.continuation)).toEqual({id:id("b"),kills:266,bosses:0,starGain:0,dust:16});
  await expect(updateChapterForestPair(scene.campaign.revision,{kind:"continue-forest"})).rejects.toThrow();
  const w7=clone(last(scene.continuation)),controls=[];
  for(const [tag,stars,oldBest] of [["c",1,0],["d",2,1],["e",3,2],["f",3,3]] as const){
   const fresh=await updateChapterSlot(scene.campaign.revision,start(tag),lane);
   const w=new World(read(fresh.current!)),shop={buy:0,forge:0};
   if(stars<3){until(w,()=>w.s.stats.bosses===1,false,undefined,shop);die(w,true);}
   until(w,()=>w.s.phase==="victory",stars===1,undefined,shop);
   const r=chapterResult(w.s)!;
   expect(r).toMatchObject({victory:true,stars,bosses:stars===1?3:4,deaths:stars===3?0:1});
   const before=await readChapterSharedWallet();
   const end=await updateChapterSlot(fresh.revision,{kind:"settle",run:w.s},lane);
   db.reopen();
   scene=await readChapterCastlePair();
   expect(scene.campaign).toEqual(end);
   const receipt=last(scene.continuation),starGain=stars-oldBest;
   expect(receipt).toEqual({id:r.id,kills:w.s.stats.kills,bosses:r.bosses,starGain,dust:base(w.s)+45+90*starGain});
   expect(await readChapterSharedWallet()).toMatchObject({forest:before.forest+receipt.dust,cavern:0,garden:0,castle:0,balance:before.balance+receipt.dust});
   expect(chapterAvailable(end.progress,"cavern","standard")).toBe(true);
   expect(canJoinForest(end,scene.continuation)).toBe(stars===3);
   if(stars<3)await expect(updateChapterForestPair(end.revision,{kind:"continue-forest"})).rejects.toThrow();
   const bad=clone(scene.continuation);bad.standard.at(-1)!.dust++;
   db.data.set(CHAPTER_FOREST_KEY,bad);
   await expect(readChapterSharedWallet()).rejects.toThrow();
   db.data.set(CHAPTER_FOREST_KEY,scene.continuation);
   const preRepeat=db.snapshot();
   expect(await updateChapterSlot(end.revision,{kind:"settle",run:w.s},lane)).toEqual(end);
   expect(db.snapshot()).toEqual(preRepeat);
   controls.push({outcome:r,receipt,base:base(w.s),priorBest:oldBest});
  }
  const settled=scene;
  const joined=await updateChapterForestPair(settled.campaign.revision,{kind:"continue-forest"});
  await expect(updateChapterForestPair(joined.campaign.revision,{kind:"continue-forest"})).rejects.toThrow();
  expect(joined.campaign).toEqual({...settled.campaign,revision:settled.campaign.revision+1});
  const renewed=new World(read(joined.continuation.current!)),b=last(joined.continuation);
  expect(renewed.s.recordId).toBe(b.id);
  expect(renewed.s.player.hp).toBe(renewed.s.player.maxHp);
  expect(renewed.s.journey).toMatchObject({paidKills:b.kills,paidBosses:b.bosses});
  until(renewed,()=>renewed.s.wave?.number===21);
  const save=await updateChapterForestPair(joined.campaign.revision,{kind:"save-forest",run:renewed.s});
  until(renewed,()=>renewed.s.stats.bosses===5);
  die(renewed,false);
  const finish=await updateChapterForestPair(save.campaign.revision,{kind:"settle-forest",run:renewed.s});
  const delta=finish.continuation.endless.at(-1)!;
  expect(delta).toMatchObject({starGain:0,dust:Math.floor((delta.kills-b.kills)/16+(delta.bosses-b.bosses)*12)});
  await expect(updateChapterForestPair(finish.campaign.revision,{kind:"settle-forest",run:renewed.s})).rejects.toThrow();
  db.reopen();expect((await readChapterCastlePair()).continuation).toEqual(finish.continuation);
  const available=await readChapterSharedWallet();
  const separate=await updateChapterSlot(finish.campaign.revision,start("9","ranger","endless"),lane);
  expect(separate.current?.mode).toBe("endless");
  expect((await readChapterCastlePair()).continuation.eligible).toBeUndefined();
  expect(await readChapterSharedWallet()).toMatchObject({...available,revision:separate.revision});
  expect(new Set(db.opens)).toEqual(new Set([CHAPTER_V2_DATABASE]));
  console.info("FOREST_STANDARD_RECEIPTS",JSON.stringify({contracts,W7:w7,standards:controls,continuation:delta,available}));
 }finally{vi.unstubAllGlobals();}
},120000);

it("keeps the authentic historical seed4061 three-star 494 receipt without importing a historical Run",()=>{
 const known="00000000000000000000000000000001";
 // Receipt-only witness from 506839c: forest-talents-earned.forest-4061.earned.json.
 const slot=emptyChapterSlot();
 slot.progress.results.push({id:known,chapter:"forest",hero:"ranger",mode:"standard",victory:true,
   stars:3,bosses:4,deaths:0,seconds:796.2666666662711});
 const historical={version:1,standard:[{id:known,kills:2111,bosses:4,starGain:3,dust:494}],endless:[]};
 const decoded=decodeForestLedger(slot,historical,()=>{throw Error("must not import an historical Run");});
 expect(decoded).toEqual(historical);
 expect(canJoinForest(slot,decoded)).toBe(false);
});
