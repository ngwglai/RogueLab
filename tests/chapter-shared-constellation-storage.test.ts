import {expect,it,vi} from "vitest";
import {chapterRerollQuotes,CHAPTER_TALENT_ROUTE,type ChapterRerollKind} from "../src/core/chapterForestTalents";
import {PRIVATE_CHAPTERS,type ChapterId} from "../src/core/chapterRules";
import {ensureDeck} from "../src/core/deckState";
import {checkForestLevel} from "../src/core/forestProgression";
import {newWave} from "../src/core/waves";
import {World} from "../src/core/world";
import type {Run} from "../src/core/types";
import {CHAPTER_V2_DATABASE,decodeChapterRun,readChapterCastlePair,readChapterSharedWallet,updateChapterEditionPair,
  updateChapterForestPair,updateChapterCavernPair,updateChapterGardenPair,updateChapterCastlePair,
  type ChapterEditionSnapshot} from "../src/services/expeditionStorage";
import {CHAPTER_FOREST_KEY} from "../src/services/chapterForestContinuation";

const clone=structuredClone,lane="chapters-v2" as const,dt=1/60;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const view=(s:Run,kind:ChapterRerollKind)=>kind==="draw"?s.choices:s.journey!.offers;
const spent=(s:Run,kind:ChapterRerollKind)=>kind==="draw"?s.journey!.rerolled:s.journey!.changed;
const route=(map:ChapterId)=>map==="forest"?"continuation":map;
function serialIDB(){
  const disk=new Map<string,unknown>(),openned=new Set<string>();
  let onclose:(()=>void)|undefined, tail=Promise.resolve(), fail=false;
  vi.stubGlobal("indexedDB",{open(name:string){
    openned.add(name);
    const req={onsuccess:undefined as (()=>void)|undefined,result:{
      onversionchange:undefined as (()=>void)|undefined,close(){},
      transaction(_store:string,mode:string){
        const prior=tail;let release!:()=>void;
        tail=new Promise<void>(ok=>release=ok);
        const reads:(()=>void)[]=[],writes=new Map<string,unknown>();
        let aborted=false;
        const tx={oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,
          abort(){aborted=true;},objectStore(){return {
            get(key:string){const get={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};
              reads.push(()=>{get.result=clone(disk.get(key));get.onsuccess?.();});return get;},
            put(value:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,clone(value));},
          };}};
        void prior.then(()=>{
          for(const read of reads)read();
          if(aborted||fail)tx.onabort?.();
          else{for(const [key,value] of writes)disk.set(key,value);tx.oncomplete?.();}
          release();
        });
        return tx;
      },
    }};
    onclose=()=>req.result.onversionchange?.();
    queueMicrotask(()=>req.onsuccess?.());return req;
  }});
  return {disk,openned,reopen:()=>onclose?.(),fail:(on:boolean)=>{fail=on;},snapshot:()=>clone(disk)};
}
const finishStandard=(run:Run)=>{
  const w=new World(run),s=w.s;
  const settleChoice=()=>{
    let hops=0;
    while(s.phase==="upgrade"&&hops++<200){
      const offers=s.choices.filter(id=>id!=="star_cut");
      expect(offers.some(id=>!["one_life","life_overflow","glass_cannon","life_barrier"].includes(id)&&w.choose(id))||offers.some(id=>w.choose(id))).toBe(true);
    }
    expect(s.phase).toBe("playing");
  };
  // Test-only bounded wave anchors; native director must admit all four encounters and
  // native Combat must claim each reward/kill before the normal W20 terminal.
  for(let i=s.bossIndex;i<4;i++){
    settleChoice();
    s.time=[144,343,542,741][i];s.wave=newWave((i+1)*5,s.time);
    w.step(dt,{x:0,y:0});
    expect(s.bossIndex).toBe(i+1);
    const bodily=s.enemies.filter(e=>e.bossOrdinal===i+1);
    expect(bodily.length>=1).toBe(true);
    for(const e of bodily)w.damage(e,1e9,"reroll-storage-test",false,s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
    w["settleDeaths"]();expect(s.stats.bosses).toBe(i+1);
    settleChoice();
  }
  s.time=s.wave!.startedAt+s.wave!.duration-dt/2;
  w.step(dt,{x:0,y:0});
  expect(s.phase).toBe("victory");
  expect(s.revival?.deaths).toBe(0);
  return s;
};

it("atomically rerolls actual chapter campaign and all four continuation owners without changing another slot or the wallet",async()=>{
  const db=serialIDB();
  try{
    for(const [i,map] of PRIVATE_CHAPTERS.entries()){
      db.disk.clear();
      // Bounded historical prerequisite/credit fixture, not player currency. Only the
      // pre-existing Forest receipt carries dust; the paid continuations below are real transitions.
      const results=PRIVATE_CHAPTERS.slice(0,Math.max(1,i)).map((chapter,j)=>({
        id:id(31+j),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3,
      }));
      db.disk.set("campaign",{version:1,revision:10,progress:{version:1,results}});
      db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[{id:id(31),kills:2192,bosses:4,dust:500,starGain:3}],endless:[]});
      let state=await readChapterCastlePair();
      expect((await readChapterSharedWallet()).balance).toBe(500);
      for(const talent of CHAPTER_TALENT_ROUTE)
        state=await updateChapterEditionPair(state.campaign.revision,{kind:"train-forest-talent",talent});
      expect((await readChapterSharedWallet()).balance).toBe(20);
      const rankProfile=clone(state.continuation.talents);
      const start={kind:"start" as const,chapter:map,hero:"ranger",mode:"standard" as const,seed:31,id:id(100+i)};
      state=await updateChapterEditionPair(state.campaign.revision,start);
      let run=decodeChapterRun(clone(state.campaign.current),lane);
      expect(run.journey?.ranks).toEqual(rankProfile);
      // Install a same-run backup through the real save API.
      state=await updateChapterEditionPair(state.campaign.revision,{kind:"save",run});
      const fq=chapterRerollQuotes(run,"forge")[1];
      const changes=async (snap:ChapterEditionSnapshot,r:Run,kind:ChapterRerollKind)=>{
        const q=chapterRerollQuotes(r,kind)[1];expect(q.available).toBe(true);expect(q.used).toBe(false);
        const cmd={kind:"reroll-chapter",run:r,quote:q.quote} as const;
        const first=snap.campaign.revision,old=db.snapshot(),beforeMoney=await readChapterSharedWallet();
        db.fail(true);
        await expect(updateChapterEditionPair(first,cmd)).rejects.toThrow();
        expect(db.disk).toEqual(old);
        db.fail(false);
        const results=await Promise.allSettled([updateChapterEditionPair(first,cmd),updateChapterEditionPair(first,cmd)]);
        expect(results.map(r=>r.status)).toEqual(["fulfilled","rejected"]);
        const committed=await readChapterCastlePair();
        expect(await readChapterSharedWallet()).toEqual({...beforeMoney,revision:first+1});
        return {cmd,committed};
      };
      expect(fq.available).toBe(true);
      const ordinary=await changes(state,run,"forge");
      state=ordinary.committed;
      const initialForge=view(run,"forge");
      run=decodeChapterRun(clone(state.campaign.current),lane);
      expect(view(run,"forge").filter((_,j)=>j!==1)).toEqual(initialForge.filter((_,j)=>j!==1));
      expect(view(run,"forge")[1]).not.toEqual(initialForge[1]);
      expect(spent(run,"forge")).toEqual([1]);
      expect(state.campaign.backup).toEqual(state.campaign.current);
      const oldReroll=ordinary.cmd, afterOrdinary=db.snapshot();
      await expect(updateChapterEditionPair(state.campaign.revision,oldReroll)).rejects.toThrow();
      expect(db.disk).toEqual(afterOrdinary);

      const won=finishStandard(run);
      state=await updateChapterEditionPair(state.campaign.revision,{kind:"settle",run:won});
      const terminal=clone(state.campaign), key=route(map);
      state=map==="castle"?await updateChapterCastlePair(state.campaign.revision,{kind:"continue-castle"}):
        map==="garden"?await updateChapterGardenPair(state.campaign.revision,{kind:"continue-garden"}):
        map==="cavern"?await updateChapterCavernPair(state.campaign.revision,{kind:"continue-cavern"}):
          {...state,...await updateChapterForestPair(state.campaign.revision,{kind:"continue-forest"})};
      run=decodeChapterRun(clone(state[key].current),lane);
      expect(run.recordId).toBe(state.campaign.current?.recordId);
      expect(run.mode).toBe("endless");
      expect(run.journey?.ranks).toEqual(rankProfile);
      expect(run.player.hp).toBe(run.player.maxHp);
      const other=(x:ChapterEditionSnapshot)=>({
        progress:x.campaign.progress,current:x.campaign.current,backup:x.campaign.backup,
        ledgers:PRIVATE_CHAPTERS.filter(host=>host!==map).map(host=>x[route(host)]),
        receipts:map==="forest"?x.continuation.endless:x[map].receipts,
      });
      expect(state.campaign.current).toEqual(terminal.current);
      const carryBaseline=other(state);
      const beforeCollision=db.snapshot();
      await expect(updateChapterEditionPair(state.campaign.revision,oldReroll)).rejects.toThrow(); // same ID, wrong mode/ledger
      expect(db.disk).toEqual(beforeCollision);
      for(const polarity of ["positive","negative"] as const){
        ensureDeck(run).pending[polarity]++;
        checkForestLevel(run);
        expect(run.journey!.growth?.offers?.polarity).toBe(polarity);
        const old=clone(run.choices);
        const changed=await changes(state,run,"draw");
        state=changed.committed;
        expect(other(state)).toEqual(carryBaseline);
        db.reopen();state=await readChapterCastlePair();
        run=decodeChapterRun(clone(state[key].current),lane);
        expect(run.choices.filter((_,j)=>j!==1)).toEqual(old.filter((_,j)=>j!==1));
        expect(run.choices[1]).not.toBe(old[1]);
        expect(spent(run,"draw")).toEqual([1]);
        await expect(updateChapterEditionPair(state.campaign.revision,changed.cmd)).rejects.toThrow();
        expect(new World(run).choose(run.choices[0])).toBe(true);
      }
      // Enter the next native wave, making a new forge group. The same-run
      // continuation retains its original rank snapshot, not the current wallet.
      run.time=run.wave!.startedAt+run.wave!.duration+.01;
      const onward=new World(run);onward.step(dt,{x:0,y:0});
      expect(run.wave?.number).toBe(21);expect(run.journey?.ranks).toEqual(rankProfile);
      const after=await changes(state,run,"forge");
      expect(other(after.committed)).toEqual(carryBaseline);
      expect(after.committed[key].current!.journey!.changed).toEqual([1]);
      expect(after.committed[key].current!.journey!.ranks).toEqual(rankProfile);
    }
    expect(db.openned).toEqual(new Set([CHAPTER_V2_DATABASE]));
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},30000);

it("Q trial uses actual W5 claims and serializes one purchase per ordinary run without changing already issued attacks",async()=>{
  const {chapterQQuote}=await import("../src/core/chapterSkillTrial");
  const db=serialIDB();
  const select=(w:World)=>{
    let hops=0;
    while(w.s.phase==="upgrade"&&hops++<40)
      expect(w.choose(w.s.choices.find(id=>!["one_life","life_overflow","glass_cannon"].includes(id))??w.s.choices[0])).toBe(true);
    expect(w.s.phase).toBe("playing");
  };
  try {
    for(const [i,map] of PRIVATE_CHAPTERS.entries())for(const [r,hero] of (["ranger","warrior"] as const).entries()){
      db.disk.clear();
      const results=PRIVATE_CHAPTERS.slice(0,i).map((chapter,j)=>({
        id:id(91+j),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3,
      }));
      db.disk.set("campaign",{version:1,revision:20,progress:{version:1,results}});
      db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
      await readChapterCastlePair();
      let state=await updateChapterEditionPair(20,{kind:"start",chapter:map,hero,mode:"standard",seed:31,id:id(300+i*2+r)});
      const w=new World(decodeChapterRun(clone(state.campaign.current),lane)),s=w.s;
      select(w);
      // Bounded actual World test: director admits W5, native Combat grants the receipt.
      s.time=144;s.wave=newWave(5,s.time);
      w.step(dt,{x:0,y:0});
      vi.stubEnv("VITE_CHAPTER_Q_TRIAL","private-q-v1");
      expect(s.bossIndex).toBe(1);expect(chapterQQuote(s)).toBeUndefined();
      const bodies=s.enemies.filter(e=>e.bossOrdinal===1);
      expect(bodies.length).toBeGreaterThan(0);
      for(const e of bodies)w.damage(e,1e9,"q-trial-test",false,s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
      w["settleDeaths"]();checkForestLevel(s);
      expect(s.phase).toBe("upgrade");expect(chapterQQuote(s)).toBeUndefined();
      select(w);s.journey!.gold=185;
      expect(w.cast(0,{x:s.player.x+100,y:s.player.y})).toBe(true);
      const before=clone(s), cd=s.player.cooldowns[0], quote=chapterQQuote(s)!;
      expect(quote?.cost).toBe(180);
      const cmd={kind:"buy-chapter-q",run:s,quote} as const;
      vi.stubEnv("VITE_CHAPTER_Q_TRIAL","");
      expect(chapterQQuote(s)).toBeUndefined();
      await expect(updateChapterEditionPair(state.campaign.revision,cmd)).rejects.toThrow();
      vi.stubEnv("VITE_CHAPTER_Q_TRIAL","private-q-v1");
      state=await updateChapterEditionPair(state.campaign.revision,{kind:"save",run:s});
      state=await updateChapterEditionPair(state.campaign.revision,{kind:"save",run:s});
      const rev=state.campaign.revision, old=db.snapshot(), noFunds=clone(s);noFunds.journey!.gold=179;
      await expect(updateChapterEditionPair(rev,{...cmd,run:noFunds})).rejects.toThrow();
      await expect(updateChapterEditionPair(rev,{...cmd,quote:{...quote,cost:179}})).rejects.toThrow();
      expect(db.snapshot()).toEqual(old);
      db.fail(true);await expect(updateChapterEditionPair(rev,cmd)).rejects.toThrow();
      expect(db.snapshot()).toEqual(old);db.fail(false);
      const outcomes=await Promise.allSettled([updateChapterEditionPair(rev,cmd),updateChapterEditionPair(rev,cmd)]);
      expect(outcomes.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
      db.reopen();state=await readChapterCastlePair();
      const got=state.campaign.current!;
      expect(got.journey!.gold).toBe(5);expect(got.player.skillLevels[got.player.skills[0]]).toBe(2);
      expect(got.player.cooldowns[0]).toBe(cd);expect(got.forestedCombat).toEqual(before.forestedCombat);
      expect(got.bullets).toEqual(before.bullets);
      const oldWorld=new World(clone(before)), newWorld=new World(clone(got));
      for(const next of [oldWorld,newWorld]){
        next.s.player.cooldowns[0]=0;
        expect(next.cast(0,{x:next.s.player.x+100,y:next.s.player.y})).toBe(true);
      }
      if(hero==="ranger")expect(newWorld.s.bullets.at(-1)!.damage).toBeGreaterThan(oldWorld.s.bullets.at(-1)!.damage);
      else {expect(oldWorld.s.forestedCombat!.heavyRank).toBe(1);expect(newWorld.s.forestedCombat!.heavyRank).toBe(2);}
      expect(newWorld.s.player.cooldowns[0]).toBe(oldWorld.s.player.cooldowns[0]);
      expect(chapterQQuote(got)).toBeUndefined();expect(state.campaign.backup).toEqual(got);
      await expect(updateChapterEditionPair(state.campaign.revision,cmd)).rejects.toThrow();
      expect(s).toEqual(before);
    }
  } finally {db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},30000);

it("private skill growth spends real chapter coins and persists five role-specific advances after settled native boss groups",async()=>{
  const {chapterSkillQuotes}=await import("../src/core/chapterSkillGrowth");
  const {PRIVATE_CHAPTER_HEROES}=await import("../src/core/chapterRules");
  const db=serialIDB();
  const select=(w:World)=>{
    let hops=0;
    while(w.s.phase==="upgrade"&&hops++<40)
      expect(w.choose(w.s.choices.find(x=>!["one_life","life_overflow","glass_cannon"].includes(x))??w.s.choices[0])).toBe(true);
    expect(w.s.phase).toBe("playing");
  };
  try {
    vi.stubEnv("VITE_CHAPTER_Q_TRIAL","private-skill-growth-v2");
    for(const [i,hero] of PRIVATE_CHAPTER_HEROES.entries()){
      db.disk.clear();
      db.disk.set("campaign",{version:1,revision:20,progress:{version:1,results:[]}});
      db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
      await readChapterCastlePair();
      let state=await updateChapterEditionPair(20,{kind:"start",chapter:"forest",hero,mode:"standard",seed:31,id:id(400+i)});
      let w=new World(decodeChapterRun(clone(state.campaign.current),lane));
      const purchase=async(stage:0|1|2|"advance")=>{
        const s=w.s,q=chapterSkillQuotes(s).find(x=>x.stage===stage)!;
        expect(q).toBeDefined();
        const before=clone(s), cd=clone(s.player.cooldowns),rev=state.campaign.revision;
        const cmd={kind:"buy-chapter-skill",run:s,quote:q} as const;
        const outcomes=await Promise.allSettled([updateChapterEditionPair(rev,cmd),updateChapterEditionPair(rev,cmd)]);
        expect(outcomes.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
        db.reopen();state=await readChapterCastlePair();
        const after=state.campaign.current!;
        expect(after.journey!.gold).toBe(before.journey!.gold-q.cost);
        expect(after.journey!.growth).toEqual(before.journey!.growth);
        expect(after.player.cooldowns).toEqual(cd);expect(after.bullets).toEqual(before.bullets);
        expect(after.forestedCombat).toEqual({...before.forestedCombat,advanced:stage==="advance"||before.forestedCombat!.advanced});
        if(stage!=="advance")expect(after.player.skillLevels[after.player.skills[stage]]).toBe(q.from+1);
        expect(state.continuation.standard).toEqual([]);
        w=new World(decodeChapterRun(clone(after),lane));
      };
      const boss=(j:number)=>{
        const s=w.s;select(w);s.time=[144,343,542][j];s.wave=newWave((j+1)*5,s.time);
        w.step(dt,{x:0,y:0});
        expect(s.bossIndex).toBe(j+1);
        const bodies=s.enemies.filter(e=>e.bossOrdinal===j+1);
        expect(bodies.length).toBeGreaterThan(0);
        for(const e of bodies)w.damage(e,1e9,"skill-growth-test",false,s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
        w["settleDeaths"]();checkForestLevel(s);
        expect(chapterSkillQuotes(s)).toEqual([]);
        select(w);
        // Finance is controlled in this bounded transaction test; do not export as a natural input.
        s.journey!.gold=j===2?4000:1500;
      };
      expect(chapterSkillQuotes(w.s)).toEqual([]);
      boss(0);await purchase(0);
      expect(chapterSkillQuotes(w.s)).toEqual([]);
      boss(1);
      if(hero==="forest-luna"){
        expect(w.cast(0,{x:w.s.player.x+100,y:w.s.player.y})).toBe(true);
        expect(w.s.forestedCombat!.luna!.q!.rank).toBe(2);
      } else if(hero==="forest-feiye") {
        expect(w.cast(0,{x:w.s.player.x+100,y:w.s.player.y})).toBe(true);
        expect(w.s.forestedCombat!.feiye!.pits[0]?.rank).toBe(2);
      }
      await purchase(0);
      if(hero==="forest-luna"){
        expect(w.s.forestedCombat!.luna!.q!.rank).toBe(2);
        expect(w.cast(1,{x:w.s.player.x+100,y:w.s.player.y})).toBe(true);
      }
      await purchase(1);
      if(hero==="forest-luna")expect(w.s.forestedCombat!.luna!.ampRank).toBe(1);
      // The next bounded encounter is represented by a normal forward World step.
      const s=w.s;
      for(let n=0;n<300 && (s.forestedCombat!.luna?.q || s.forestedCombat!.feiye?.pits.length);n++)
        w.step(dt,{x:0,y:0});
      boss(2);
      if(hero==="forest-feiye")expect(w.cast(2,{x:w.s.player.x+100,y:w.s.player.y})).toBe(true);
      await purchase(2);
      if(hero==="forest-feiye"){
        expect(w.s.forestedCombat!.feiye!.frenzyRank).toBe(1);
        expect(w.s.forestedCombat!.feiye!.extra).toBe(3);
      }
      expect(w.s.wave?.number).toBe(15);
      for(const stage of [0,0,1,1,1,2] as const)await purchase(stage);
      expect(w.s.player.skills.map(k=>w.s.player.skillLevels[k])).toEqual([5,5,3]);
      expect(w.s.wave?.number).toBe(15);
      if(hero==="forest-feiye")expect(w.s.forestedCombat!.feiye!.frenzyRank).toBe(1);
      const withoutAdvance=clone(w.s);
      await purchase("advance");
      expect(w.s.forestedCombat!.advanced).toBe(true);
      expect(w.s.player.skills.map(k=>w.s.player.skillLevels[k])).toEqual([5,5,3]);
      const {spawn}=await import("../src/core/director");
      const {forestProjectile}=await import("../src/core/forestCombatState");
      const {random}=await import("../src/core/math");
      const attackProbe=(stored:Run)=>{
        // Same legal bought/read-back rank state; only arena and RNG are controlled
        // to isolate the actual advancement consumer, not to unlock it.
        const c=new World(clone(stored)), s=c.s,p=s.player;
        s.enemies=[];s.bullets=[];s.rocks=[];
        const x=spawn(c,"crawler",{x:p.x+75,y:p.y})!;
        Object.assign(x,{hp:3000,maxHp:3000,speed:0});
        p.weaponTimers.bow=p.weaponTimers.blade=p.weaponTimers.ember=0;
        p.invincible=0;p.shield=0;p.crit=0;
        c.grid.rebuild(s.enemies);
        let r=0;
        while(r<100&&random({...s,rng:r})>=0.2)r++;
        expect(r).toBeLessThan(100);
        s.rng=r;
        if(hero==="forest-feiye")c.damage(x,1e6,"ember",false,p,{damageType:"attack"});
        else if(hero==="forest-meilu")c.hurt(50);
        else c.auto(dt);
        return {damage:3000-x.hp,arrows:s.bullets.filter(b=>forestProjectile(b)?.credit==="lief:auto").length,
          ember:s.forestedCombat?.feiye?.pits.filter(p=>p.advance).length??0, qCooldown:p.cooldowns[0]};
      };
      const base=attackProbe(withoutAdvance), promoted=attackProbe(w.s);
      if(hero==="ranger")expect(promoted.arrows).toBe(base.arrows+1);
      else if(hero==="forest-feiye"){expect(base.ember).toBe(0);expect(promoted.ember).toBe(1);}
      else expect(promoted.damage).toBeGreaterThan(base.damage);
      expect(promoted.qCooldown).toBe(base.qCooldown);
      const {forestSkill}=await import("../src/data/forestSkills");
      for(const slot of [0,1,2] as const){
        const probe=new World(clone(w.s)), s=probe.s,p=s.player,f=s.forestedCombat!;
        const spec=forestSkill(s,slot)!;
        expect(spec.level).toBe(slot===2?3:5);
        // Clear only independent probe cooldown and test transient; real preservation
        // in the purchased run was checked above and is never modified by this arm.
        p.cooldowns[slot]=0;
        s.time+=12;
        if(f.feiye){f.feiye.frenzyUntil=0;f.feiye.extra=0;}
        const aim={x:p.x+85,y:p.y};
        expect(probe.cast(slot,aim)).toBe(true);
        if(slot===0){
          if(hero==="ranger")expect(s.bullets.filter(b=>forestProjectile(b)?.credit==="lief:q")).toHaveLength(7);
          if(hero==="warrior")expect(f.heavyRank).toBe(5);
          if(hero==="forest-luna")expect(f.luna!.q!.rank).toBe(5);
          if(hero==="forest-feiye")expect(f.feiye!.pits.at(-1)!.rank).toBe(5);
          if(hero==="forest-meilu")expect(f.meilu!.qRank).toBe(5);
        }else if(slot===1){
          if(hero==="ranger")expect(f.gustUntil-s.time).toBeCloseTo(5);
          if(hero==="warrior")expect(f.guardRemaining).toBe(280);
          if(hero==="forest-luna")expect(f.luna!.ampRank).toBe(5);
        }else{
          if(hero==="ranger")expect(f.volleyRank).toBe(3);
          if(hero==="warrior")expect(f.stormRank).toBe(3);
          if(hero==="forest-luna")expect(f.luna!.r!.rank).toBe(3);
          if(hero==="forest-feiye")expect(f.feiye!.frenzyRank).toBe(3);
          if(hero==="forest-meilu")expect(f.meilu!.rUntil-s.time).toBeCloseTo(3);
        }
      }
      expect(chapterSkillQuotes(w.s)).toEqual([]);
    }
  } finally {db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},30000);

it("stores one legitimate equipment toggle across tabs, preserves its tier and wallet, and rejects replay",async()=>{
  vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
  const {chapterWeaponToggles}=await import("../src/core/chapterShopActions");
  const {grantForestCard,buyForestWeapon}=await import("../src/core/forestRewards");
  const db=serialIDB();
  try{
    let view=await readChapterCastlePair();
    view=await updateChapterEditionPair(view.campaign.revision,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:51,id:id(502)});
    const run=clone(view.campaign.current!);
    run.journey!.gold=600;
    expect(grantForestCard(run,"universal_orbital_satellite","positive")).toBe(true);
    expect(buyForestWeapon(run,"orbitalSatellite")).toBe(true);
    const gold=run.journey!.gold, quote=chapterWeaponToggles(run)[0].quote;
    const rev=view.campaign.revision;
    const command={kind:"chapter-shop" as const,run,quote};
    const requests=await Promise.allSettled([updateChapterEditionPair(rev,command),updateChapterEditionPair(rev,command)]);
    expect(requests.map(x=>x.status).sort()).toEqual(["fulfilled","rejected"]);
    db.reopen();view=await readChapterCastlePair();
    const off=view.campaign.current!;
    expect(off.journey!.growth!.universals.orbitalSatellite).toEqual({tier:2,enabled:false});
    expect(off.journey!.gold).toBe(gold);expect(off.rng).toBe(run.rng);
    expect(off.player.upgrades.universal_orbital_satellite).toBe(1);
    expect(view.campaign.revision).toBe(rev+1);
    await expect(updateChapterEditionPair(rev+1,command)).rejects.toThrow();
    const restore=chapterWeaponToggles(off)[0].quote;
    view=await updateChapterEditionPair(rev+1,{kind:"chapter-shop",run:off,quote:restore});
    expect(view.campaign.current?.journey!.growth!.universals.orbitalSatellite).toEqual({tier:2,enabled:true});
    expect(view.campaign.current?.journey!.gold).toBe(gold);
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it("batch forge matches five real step-by-step purchases and commits only once across tabs",async()=>{
  vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
  const {chapterForgeBatchQuote}=await import("../src/core/chapterShopActions");
  const {forgeForest}=await import("../src/core/forestRewards");
  const db=serialIDB();
  try{
    let view=await readChapterCastlePair();
    view=await updateChapterEditionPair(view.campaign.revision,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:51,id:id(503)});
    const run=clone(view.campaign.current!);
    run.journey!.gold=2000;
    run.journey!.offers.forEach((o,i)=>o.layers=i<2?3:1);
    const manual=clone(run);
    for(let i=0;i<5;i++){
      const want=Math.max(...manual.journey!.offers.map(x=>x.layers));
      expect(forgeForest(manual,manual.journey!.offers.findIndex(x=>x.layers===want))).toBe(true);
    }
    const result=chapterForgeBatchQuote(run)!;
    expect(result.ready).toBe(true);
    const command={kind:"chapter-shop" as const,run,quote:result.quote};
    const revision=view.campaign.revision;
    const racing=await Promise.allSettled([updateChapterEditionPair(revision,command),updateChapterEditionPair(revision,command)]);
    expect(racing.map(x=>x.status).sort()).toEqual(["fulfilled","rejected"]);
    db.reopen();view=await readChapterCastlePair();
    const saved=view.campaign.current!;
    expect(saved.journey!.rolls-run.journey!.rolls).toBe(5);
    expect(saved.journey).toEqual(manual.journey);
    expect(saved.rng).toBe(manual.rng);
    expect(saved.player.upgrades).toEqual(manual.player.upgrades);
    await expect(updateChapterEditionPair(view.campaign.revision,command)).rejects.toThrow();
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it("batch stops after a payable step; unaffordable, capped, or stale entry leaves every field intact",async()=>{
  const {applyChapterShopQuote,chapterForgeBatchQuote}=await import("../src/core/chapterShopActions");
  const {forestForgePrice,forgeForest}=await import("../src/core/forestRewards");
  const db=serialIDB();
  try{
    let view=await readChapterCastlePair();
    view=await updateChapterEditionPair(view.campaign.revision,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:51,id:id(504)});
    const run=clone(view.campaign.current!);
    run.journey!.gold=forestForgePrice(run);
    const quote=chapterForgeBatchQuote(run)!;
    const expected=clone(run);
    const best=Math.max(...expected.journey!.offers.map(x=>x.layers));
    expect(forgeForest(expected,expected.journey!.offers.findIndex(x=>x.layers===best))).toBe(true);
    for(const bad of [ {...quote.quote,rng:quote.quote.rng+1},{...quote.quote,serial:quote.quote.serial+1}]){
      const before=clone(run);
      expect(applyChapterShopQuote(run,bad)).toBe(false);
      expect(run).toEqual(before);
    }
    expect(applyChapterShopQuote(run,quote.quote)).toBe(true);
    expect(run).toEqual(expected);
    const poor=chapterForgeBatchQuote(run)!;
    expect(poor.ready).toBe(false);
    const before=clone(run);
    expect(applyChapterShopQuote(run,poor.quote)).toBe(false);
    expect(run).toEqual(before);
    const capped=clone(run);capped.journey!.gold=400;
    const winner=Math.max(...capped.journey!.offers.map(x=>x.layers));
    capped.player.upgrades[capped.journey!.offers.find(x=>x.layers===winner)!.id]=1e12;
    expect(chapterForgeBatchQuote(capped)?.ready).toBe(false);
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it("locks the new edition and continuous owner when paying and carrying a native four-boss run",async()=>{
  vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
  const db=serialIDB();
  const {chapterDatabaseName}=await import("../src/services/expeditionStorage");
  const {recurringChapter}=await import("../src/core/chapterRules");
  const {grantForestCard}=await import("../src/core/forestRewards");
  try{
    expect(chapterDatabaseName(lane)).toBe(CHAPTER_V2_DATABASE);
    vi.stubEnv("MODE","chapter-complete");
    db.disk.set("campaign",{version:1,revision:0,progress:{version:1,results:PRIVATE_CHAPTERS.slice(0,3).map((chapter,i)=>({
      id:id(750+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:2,bosses:4,deaths:1,seconds:796.3,
    }))}});
    db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
    let v=await readChapterCastlePair();
    expect([...db.openned]).toEqual(["roguelab-four-chapters-complete-v1"]);
    v=await updateChapterEditionPair(v.campaign.revision,{kind:"start",chapter:"castle",hero:"forest-feiye",mode:"standard",seed:51,id:id(800)});
    const original=v.campaign.current!;
    expect(original).toMatchObject({chapterEdition:"chapters-complete-v1",chapterImpactTrial:1});
    expect(grantForestCard(original,"critical_ripple","positive")).toBe(true);
    expect(grantForestCard(original,"duet","positive")).toBe(true);
    const lost=clone(original);delete lost.chapterImpactTrial;
    expect(()=>decodeChapterRun(lost,lane)).toThrow();
    const {chapterSkillQuotes}=await import("../src/core/chapterSkillGrowth");
    const w=new World(original);
    w.s.time=144;w.s.wave=newWave(5,w.s.time);w.step(dt,{x:0,y:0});
    for(const e of w.s.enemies.filter(e=>e.bossOrdinal===1))
      w.damage(e,1e9,"complete-edition-qa",false,w.s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
    w["settleDeaths"]();checkForestLevel(w.s);
    while(w.s.phase==="upgrade"){
      const pick=w.s.choices.filter(x=>x!=="star_cut");
      expect(pick.some(x=>w.choose(x))).toBe(true);
    }
    const quote=chapterSkillQuotes(w.s).find(x=>x.stage===0)!;
    expect(quote).toBeDefined();
    const gold=w.s.journey!.gold, preSkill=v.campaign.revision;
    const buy={kind:"buy-chapter-skill" as const,run:w.s,quote};
    expect((await Promise.allSettled([updateChapterEditionPair(preSkill,buy),updateChapterEditionPair(preSkill,buy)])).map(x=>x.status).sort()).toEqual(["fulfilled","rejected"]);
    db.reopen();v=await readChapterCastlePair();
    const owned=v.campaign.current!, key=owned.player.skills[0];
    expect(owned.journey!.gold).toBe(gold-quote.cost);
    expect(owned.player.skillLevels[key]).toBe(2);
    const downgrade=clone(owned);downgrade.player.skillLevels[key]=1;
    await expect(updateChapterEditionPair(v.campaign.revision,{kind:"save",run:downgrade})).rejects.toThrow();
    const unauthorized=clone(owned);unauthorized.player.skillLevels[key]=3;
    await expect(updateChapterEditionPair(v.campaign.revision,{kind:"save",run:unauthorized})).rejects.toThrow();
    const terminal=finishStandard(owned);
    v=await updateChapterEditionPair(v.campaign.revision,{kind:"settle",run:terminal});
    const revision=v.campaign.revision;
    const both=await Promise.allSettled([updateChapterCastlePair(revision,{kind:"continue-castle"}),updateChapterCastlePair(revision,{kind:"continue-castle"})]);
    expect(both.map(r=>r.status).sort()).toEqual(["fulfilled","rejected"]);
    db.reopen();
    v=await readChapterCastlePair();
    const r=v.castle.current!;
    expect(recurringChapter(r)?.cap).toBeGreaterThan(35);
    expect(r).toMatchObject({mode:"endless",chapterEdition:original.chapterEdition,chapterImpactTrial:1,recordId:terminal.recordId,rng:terminal.rng});
    expect(r.player.hp).toBe(r.player.maxHp);
    expect(r.player.upgrades).toEqual(terminal.player.upgrades);
    expect(r.player.skillLevels[r.player.skills[0]]).toBe(2);
    const oldRank=clone(r);oldRank.player.skillLevels[oldRank.player.skills[0]]=1;
    await expect(updateChapterCastlePair(v.campaign.revision,{kind:"save-castle",run:oldRank})).rejects.toThrow();
    const bad=clone(r);delete bad.chapterEdition;
    await expect(updateChapterCastlePair(v.campaign.revision,{kind:"save-castle",run:bad})).rejects.toThrow();
    const sliding=clone(r);delete sliding.chapterRoleEndlessTrial;
    await expect(updateChapterCastlePair(v.campaign.revision,{kind:"save-castle",run:sliding})).rejects.toThrow();
    expect((await readChapterCastlePair()).campaign.revision).toBe(v.campaign.revision);
    const {MASTERY}=await import("../src/data/cards/starlight");
    const {confirmPrivateMastery,confirmApprovedPaidActiveStarCut}=await import("../src/services/expeditionStorage");
    const {placeDrop}=await import("../src/core/drops");
    const {closeForestDrawWithoutRoll}=await import("../src/core/forestProgression");
    const {beginApprovedForestStarCut}=await import("../src/core/forestStarCut");
    const {forestGrowth}=await import("../src/core/forestGrowthState");
    // Controlled component grants; actual paid owner stages the synthesis and actual weighted native drop rolls the Cut.
    for(const card of MASTERY.mage.parts)if(!r.player.upgrades[card])expect(grantForestCard(r,card,"positive"),card).toBe(true);
    v=await updateChapterCastlePair(v.campaign.revision,{kind:"save-castle",run:r});
    const built=await confirmPrivateMastery(v.campaign.revision,r.recordId!,"mage","castle-active");
    const arena=new World(built.current!);
    expect(arena.s.player.upgrades[MASTERY.mage.result]).toBe(1);
    let cut=-1;
    for(let n=0;n<420;n++){
      placeDrop(arena.s,arena.s.player,"positive",1);
      arena.step(dt,{x:0,y:0});
      cut=arena.s.choices.indexOf("star_cut");
      if(cut>=0)break;
      closeForestDrawWithoutRoll(arena.s);
    }
    expect(cut).toBeGreaterThanOrEqual(0);
    v=await updateChapterCastlePair(built.revision,{kind:"save-castle",run:arena.s});
    const beforeCut=v.castle.current!, receipt=clone(v.castle.standard), wallet=await readChapterSharedWallet();
    const offer=beginApprovedForestStarCut(beforeCut,v.campaign.revision,cut,d=>d.originalOption==="star_cut"&&d.scope==="castle-active")!;
    const target=offer.preview("critical_ripple")!;
    expect(offer.cancel(target)).toBe(true);
    expect((await readChapterCastlePair()).campaign.revision).toBe(v.campaign.revision);
    const reoffer=offer.preview("critical_ripple")!;
    const commit=await offer.confirm(reoffer,p=>confirmApprovedPaidActiveStarCut("castle",p).then(snap=>({...snap.campaign,current:snap.castle.current})));
    expect(commit.ok).toBe(true);
    db.reopen();const after=await readChapterCastlePair();
    expect(after.castle.standard).toEqual(receipt);
    expect(await readChapterSharedWallet()).toEqual({...wallet,revision:wallet.revision+1});
    expect(after.castle.current!.player.skillLevels[r.player.skills[0]]).toBe(2);
    expect(after.castle.current!.player.upgrades[MASTERY.mage.result]).toBe(1);
    expect(after.castle.current!.player.upgrades.critical_ripple).toBeUndefined();
    expect(forestGrowth(after.castle.current!)?.privateCutCount).toBe(1);
    vi.stubEnv("MODE","test");
    expect(()=>decodeChapterRun(r,lane)).toThrow();
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},15000);

it("starts separate complete-endless at W1 and naturally admits the same ordinal-five host pool",async()=>{
  const db=serialIDB();
  const {chapterRecurringState,FRESH_ROLE_ENDLESS_UNIFIED}=await import("../src/core/chapterRules");
  const {selectEncounter}=await import("../src/core/endlessEncounterSchedule");
  try{
    vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
    db.disk.set("campaign",{version:1,revision:0,progress:{version:1,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
      id:id(900+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3,
    }))}});
    db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
    const opening=await readChapterCastlePair();
    const start=await updateChapterEditionPair(opening.campaign.revision,{kind:"start",chapter:"castle",hero:"forest-feiye",mode:"endless",seed:51,id:id(905)});
    const w=new World(start.campaign.current!),s=w.s;
    expect(s.wave?.number).toBe(1);
    expect(s.chapterRoleEndlessTrial).toBe(FRESH_ROLE_ENDLESS_UNIFIED);
    expect(s.victoryClaimed).not.toBe(true);
    expect(start.castle.current).toBeUndefined();
    expect(await readChapterSharedWallet()).toMatchObject({balance:0,forest:0,cavern:0,garden:0,castle:0});
    const masked=clone(s);delete masked.chapterRoleEndlessTrial;
    expect(()=>decodeChapterRun(masked,lane)).toThrow();
    // Controlled wave anchors and damage only. Same director and reward paths create and settle four native bosses.
    for(let i=0;i<4;i++){
      s.time=[144,343,542,741][i];s.wave=newWave((i+1)*5,s.time);
      w.step(dt,{x:0,y:0});
      expect(s.bossIndex).toBe(i+1);
      for(const e of s.enemies.filter(e=>e.bossOrdinal===i+1))
        w.damage(e,1e9,"fresh-endless-qa",false,s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
      w["settleDeaths"]();
      for(let hops=0;s.phase==="upgrade"&&hops<200;hops++)
        expect(s.choices.filter(x=>x!=="star_cut").some(x=>w.choose(x))).toBe(true);
      expect(s.stats.bosses).toBe(i+1);
    }
    s.time=1000;s.wave=newWave(24,s.time);s.wave.processed=s.wave.budget;
    s.time+=s.wave.duration-dt/2;
    for(let n=0;n<120&&!chapterRecurringState(s)?.schedule.active;n++)w.step(dt,{x:0,y:0});
    expect(s.wave?.number).toBe(25);
    expect(s.chapterFence).toBeUndefined();
    const encounter=chapterRecurringState(s)?.schedule.active;
    expect(encounter?.ordinal).toBe(5);
    expect(encounter?.encounter).toBe(selectEncounter("castle","endless",s.seed,5)?.encounter.id);
    await updateChapterEditionPair(start.campaign.revision,{kind:"save",run:s});
    db.reopen();
    const read=await readChapterCastlePair();
    expect(read.castle.current).toBeUndefined();
    expect(read.campaign.current?.chapterRoleEndlessTrial).toBe(FRESH_ROLE_ENDLESS_UNIFIED);
    expect(chapterRecurringState(read.campaign.current!)?.schedule.active).toEqual(encounter);
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},15000);

it.each(PRIVATE_CHAPTERS)("settles one real %s independent endless death against zero paid baseline",async map=>{
  const db=serialIDB();
  const {tickRevival}=await import("../src/core/revival");
  const factor={forest:20,cavern:27,garden:34,castle:41}[map];
  const key=map==="forest"?CHAPTER_FOREST_KEY:map+"-continuation-v1";
  try{
    vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");
    db.disk.set("campaign",{version:1,revision:10,progress:{version:1,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
      id:id(950+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3,
    }))}});
    db.disk.set(CHAPTER_FOREST_KEY,{version:1,standard:[],endless:[]});
    let v=await updateChapterEditionPair(10,{kind:"start",chapter:map,hero:"ranger",mode:"endless",seed:55,id:id(955)});
    const r=v.campaign.current!;
    expect(r.wave?.number).toBe(1);
    const w=new World(r);w.s.time=144;w.s.wave=newWave(5,w.s.time);w.step(dt,{x:0,y:0});
    for(const e of w.s.enemies.filter(e=>e.bossOrdinal===1))
      w.damage(e,1e9,"fresh-endless-payment-qa",false,w.s.player,{kind:"hit",damageType:"attack",attackId:w.forestAttack("attack").id});
    w["settleDeaths"]();
    expect(w.s.stats.bosses).toBe(1);
    for(let hops=0;w.s.phase==="upgrade"&&hops<200;hops++)
      expect(w.s.choices.filter(x=>x!=="star_cut").some(x=>w.choose(x))).toBe(true);
    v=await updateChapterEditionPair(v.campaign.revision,{kind:"save",run:w.s});
    w.s.player.invincible=0;
    w.hurt(1e8);
    for(let n=0;n<300&&w.s.phase==="dying";n++)tickRevival(w.s,dt);
    if(w.s.phase==="revive")w.declineRevival();
    expect(w.s.phase).toBe("dead");
    expect(w.s.player.hp).toBe(0);
    const revision=v.campaign.revision, end={kind:"settle" as const,run:w.s};
    expect((await Promise.allSettled([updateChapterEditionPair(revision,end),updateChapterEditionPair(revision,end)])).map(r=>r.status).sort()).toEqual(["fulfilled","rejected"]);
    db.reopen();v=await readChapterCastlePair();
    expect(v.campaign.progress.results.at(-1)).toMatchObject({id:r.recordId,mode:"endless",stars:0,victory:false,bosses:1});
    expect(v.campaign.backup?.recordId).toBe(r.recordId);
    expect(v.campaign.backup?.phase).not.toBe("dead");
    const amount=Math.floor((w.s.stats.kills+192*w.s.stats.bosses)*factor/320);
    const rec=(db.disk.get(key) as {fresh: unknown[]}).fresh;
    expect(rec).toEqual([{id:r.recordId,reason:"death",kills:w.s.stats.kills,bosses:w.s.stats.bosses,dust:amount}]);
    expect(await readChapterSharedWallet()).toMatchObject({balance:amount,[map]:amount});
    const before=db.snapshot();
    await expect(updateChapterEditionPair(v.campaign.revision,{kind:"restore-backup"})).rejects.toThrow();
    await expect(updateChapterEditionPair(v.campaign.revision,{kind:"save",run:v.campaign.backup!})).rejects.toThrow();
    expect(db.snapshot()).toEqual(before);
    // New record is valid; old exact already-settled backup is not.
    const newer=await updateChapterEditionPair(v.campaign.revision,{kind:"start",chapter:map,hero:"ranger",mode:"endless",seed:55,id:id(956)});
    expect(newer.campaign.current?.wave?.number).toBe(1);
    expect(await readChapterSharedWallet()).toMatchObject({balance:amount,[map]:amount});
    const good=clone(db.disk.get(key)) as {fresh:{dust:number}[]};
    const bad=clone(good);bad.fresh[0].dust+=1;db.disk.set(key,bad);
    await expect(readChapterCastlePair()).rejects.toThrow();
    db.disk.set(key,good);
  }finally{db.reopen();vi.unstubAllGlobals();vi.unstubAllEnvs();}
},15000);
