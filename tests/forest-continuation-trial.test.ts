import {expect,it,vi} from "vitest";
import {World} from "../src/core/world";
import {ENEMIES} from "../src/data/content";
import {spawn} from "../src/core/director";
import {forgeForest,grantForestCard} from "../src/core/forestRewards";
import {growthStats} from "../src/core/forestGrowth";
import {tickRevival} from "../src/core/revival";
import {CHAPTER_V2_DATABASE,CHAPTER_QA_DATABASE} from "../src/services/expeditionStorage";
import {ROGUELAB_DB_NAME} from "../src/services/saveNamespace";
import {FOREST_CONTINUATION_DB,decodeForestContinuation,emptyForestContinuation,
 nextForestContinuation,readForestContinuation,updateForestContinuation,type ForestContinuationSlot} from "../src/services/forestContinuationTrial";

const id="00123456789000123456789000123456",dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}};
const fresh=()=>nextForestContinuation(emptyForestContinuation(),0,{kind:"start",seed:126,id});
const reload=(s:ForestContinuationSlot)=>decodeForestContinuation(JSON.parse(JSON.stringify(s)));
function advance(w:World,done:()=>boolean,limit=60000){
 for(let i=0;i<limit&&!done();i++){
  for(let l=0;l<20&&w.s.phase==="upgrade";l++)expect(w.choose(w.s.choices[0])).toBe(true);
  if(i%20===0)w.heal(w.s.player.maxHp);
  for(const e of w.s.enemies)if(e.hp>0&&!e.behavior?.rewardless&&!e.forestTarget)
   w.damage(e,1e9,"lance",false,w.s.player,{kind:"hit",damageType:"skill",attackId:w.s.nextId++});
  w.step(dt,input);
 }
 expect(done(),JSON.stringify({at:w.s.time,wave:w.s.wave?.number,phase:w.s.phase,bosses:w.s.stats.bosses})).toBe(true);
}
function standard(slot:ForestContinuationSlot){
 const w=new World(structuredClone(slot.current!));
 // Documented controlled build fixture; the transaction, clock, all four bosses and kills remain real.
 expect(grantForestCard(w.s,"golden_rule","positive")).toBe(true);
 expect(forgeForest(w.s,0)).toBe(true);
 advance(w,()=>w.s.phase==="victory");
 expect(w.s.wave!.number).toBe(20);expect(w.s.stats.bosses).toBe(4);expect(w.s.revival?.deaths).toBe(0);
 const {s}=w; const away={x:s.player.x+150,y:s.player.y+50};
 expect(spawn(w,"crawler",away)).toBeDefined();
 w.shoot(away,{x:1,y:0},9,"enemy","crawler",true);
 // Ensure HP reset is not just a no-op by saving a legal, non-full-health qualifying frame.
 s.player.hp=s.player.maxHp-4;
 return w;
}
it("a genuine wave-1 Forest win and a later actual death create only two dust receipts; full-health branch preserves real economy, projectiles and world RNG",()=>{
 const first=fresh(),won=standard(first),victory=won.s;
 const settled=reload(nextForestContinuation(first,first.revision,{kind:"settle",run:victory}));
 expect(settled.standard).toMatchObject({claimId:id+":standard",stars:3,bosses:4});
 expect(settled.dust).toBe(Math.floor(victory.stats.kills/16+4*12)+315);
 expect(nextForestContinuation(settled,first.revision,{kind:"settle",run:victory}).revision).toBe(settled.revision);
 const extended=reload(nextForestContinuation(settled,settled.revision,{kind:"continue"})),r=extended.current!;
 expect(extended.dust).toBe(settled.dust);expect(r.player.hp).toBe(r.player.maxHp);
 const original=structuredClone(victory),continued=structuredClone(r);
 original.journey!.paidKills=continued.journey!.paidKills;
 original.journey!.paidBosses=continued.journey!.paidBosses;
 original.player.hp=continued.player.hp;
 original.phase="playing";original.mode="endless";
 expect(continued).toEqual(original);
 expect(growthStats(r)?.power).toBe(growthStats(victory)?.power);
 expect(r.journey?.rolls).toBe(1);expect(r.bullets.some(x=>x.enemy)).toBe(true);
 expect(()=>nextForestContinuation(extended,extended.revision,{kind:"continue"})).toThrow();
 const world=new World(structuredClone(r));
 advance(world,()=>world.s.stats.bosses===5);
 expect(world.s.wave!.number).toBe(25);
 while(world.s.phase==="upgrade")expect(world.choose(world.s.choices[0])).toBe(true);
 world.s.player.invincible=0;world.hurt(1e9);
 for(let i=0;i<150&&world.s.phase==="dying";i++)tickRevival(world.s,dt);
 if(world.s.phase==="revive")world.declineRevival();
 expect(world.s.phase).toBe("dead");
 const end=reload(nextForestContinuation(extended,extended.revision,{kind:"settle",run:world.s}));
 const delta=Math.floor((world.s.stats.kills-victory.stats.kills)/16+12);
 expect(end.endless).toMatchObject({claimId:id+":endless",dust:delta,stars:0});
 expect(end.dust).toBe(settled.dust+delta);
 expect(nextForestContinuation(end,extended.revision,{kind:"settle",run:world.s}).dust).toBe(end.dust);
 expect(()=>nextForestContinuation(end,end.revision,{kind:"settle",run:victory})).toThrow();
 const forged=structuredClone(end);forged.dust++;
 expect(()=>decodeForestContinuation(forged)).toThrow();
});
it("refuses an unearned three-star assertion and malformed prior receipts",()=>{
 const f=fresh(),bad=structuredClone(f.current!);
 Object.assign(bad,{phase:"victory",victoryClaimed:true});bad.stats.bosses=4;bad.stats.kills=4;
 expect(()=>nextForestContinuation(f,f.revision,{kind:"settle",run:bad})).toThrow();
 expect(()=>nextForestContinuation(f,f.revision,{kind:"continue"})).toThrow();
 expect(()=>nextForestContinuation(f,0,{kind:"save",run:f.current!})).toThrow();
 expect(()=>decodeForestContinuation({...f,dust:314})).toThrow();
});
it("isolated IDB transaction serializes one start, rolls back a simulated write failure and never opens old DBs",async()=>{
 const protectedNames=[ROGUELAB_DB_NAME,CHAPTER_QA_DATABASE,CHAPTER_V2_DATABASE,"roguelab-private-four-chapters-c22-v1"],opens:string[]=[];
 const old=new Map(protectedNames.map(name=>[name,{sentinel:name}]));
 let stored:ForestContinuationSlot|undefined,fail=false,created=false;
 let tail=Promise.resolve();
 vi.stubGlobal("indexedDB",{open(name:string,version:number){
  expect(version).toBe(1);opens.push(name);expect(name).toBe(FOREST_CONTINUATION_DB);
  const result={createObjectStore(n:string){expect(n).toBe("continuation");},transaction(n:string,mode:string){
   expect(n).toBe("continuation");
   let pending:ForestContinuationSlot|undefined,aborted=false,done:()=>void=()=>{};
   const predecessor=tail;tail=new Promise<void>(resolve=>{done=resolve;});
   const tx={
    oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,
    abort(){aborted=true;},
    objectStore(which:string){expect(which).toBe("continuation");return{
     get(key:string){
      expect(key).toBe("trial");
      const r={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};
      void predecessor.then(()=>{r.result=structuredClone(stored);r.onsuccess?.();queueMicrotask(()=>{
       if(!aborted&&!fail){if(pending)stored=structuredClone(pending);tx.oncomplete?.();}
       else tx.onabort?.();
       done();
      });});
      return r;
     },
     put(value:ForestContinuationSlot,key:string){expect(mode).toBe("readwrite");expect(key).toBe("trial");pending=structuredClone(value);},
    };},
   };
   return tx;
  }};
  const req={result,onsuccess:undefined as (()=>void)|undefined,onupgradeneeded:undefined as (()=>void)|undefined};
  queueMicrotask(()=>{if(!created){created=true;req.onupgradeneeded?.();}req.onsuccess?.();});
  return req;
 }});
 try{
  expect(await readForestContinuation()).toEqual(emptyForestContinuation());
  fail=true;
  await expect(updateForestContinuation(0,{kind:"start",seed:126,id})).rejects.toThrow();
  fail=false;
  expect(await readForestContinuation()).toEqual(emptyForestContinuation());
  const action={kind:"start" as const,seed:126,id},answers=await Promise.allSettled([
   updateForestContinuation(0,action),updateForestContinuation(0,action),
  ]);
  expect(answers.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const live=await readForestContinuation();
  expect(live.current?.recordId).toBe(id);
  const result=standard(live).s;
  fail=true;
  await expect(updateForestContinuation(live.revision,{kind:"settle",run:result})).rejects.toThrow();
  fail=false;
  expect(await readForestContinuation()).toEqual(live);
  const paid=await updateForestContinuation(live.revision,{kind:"settle",run:result});
  expect(paid.dust).toBeGreaterThan(315);
  expect(await readForestContinuation()).toEqual(paid);
  fail=true;
  await expect(updateForestContinuation(paid.revision,{kind:"continue"})).rejects.toThrow();
  fail=false;
  expect(await readForestContinuation()).toEqual(paid);
  const joins=await Promise.allSettled([updateForestContinuation(paid.revision,{kind:"continue"}),updateForestContinuation(paid.revision,{kind:"continue"})]);
  expect(joins.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
  const open=await readForestContinuation();
  expect(open.current?.mode).toBe("endless");expect(open.dust).toBe(paid.dust);
  expect(open.backup?.phase).toBe("victory");
  expect(opens).toEqual([FOREST_CONTINUATION_DB]);
  for(const [name,x] of old)expect(x.sentinel).toBe(name);
 }finally{vi.unstubAllGlobals();}
});
