import {synthesizePrivateMastery} from "../src/core/forestMasteryRules";
import {forestImpactTrialEnabled} from "../src/core/forestImpactCards";
import {FOREST_IMPACT_IDS,forestStarfallRoll} from "../src/core/forestImpactCards";
import {forestStopOverlap,forestWalkerOverlap} from "../src/core/forestImpactClocks";
import {chapterDrawPick} from "../src/ui/chapterDrawPick";
import {chapterSkillQuotes} from "../src/core/chapterSkillGrowth";
import {CHAPTER_TALENT_ROUTE,chapterRerollQuotes} from "../src/core/chapterForestTalents";
import {forestMirrorRoll} from "../src/core/forestMirrorCard";
import {forestDuetRoll} from "../src/core/forestAttackCards";
import {cancelForestNegative,forestCancelPrice} from "../src/core/forestProgression";
import {lifecycleCutIds,lifecycleCutKind,lifecycleCutWait} from "../src/core/forestLifecycleCut";
import {settleForestOrdinaryAttack,forestBarrageExtraElapsed} from "../src/core/forestAttackCards";
import {forestRBaseCooldownScale,forestTabooStage,tickForestCooldownCards} from "../src/core/forestCooldownCards";
import {forestDashStock,forestDodgeAttackRate} from "../src/core/forestMobilityCards";
import {xpNeeded} from "../src/data/content";
import {FUTURE_CUT_GROUPS,futureCutIds} from "../src/core/forestFutureCut";
import {addBuff} from "../src/core/environment";
import {tickForestTalisman} from "../src/core/forestStatusCards";
import {addForestGold,rollForestBody} from "../src/core/forestRewards";
import {random} from "../src/core/math";
import {redrawForest} from "../src/core/forestProgression";
import {CHAPTER_FOREST_KEY,emptyForestLedger} from "../src/services/chapterForestContinuation";
import {PRIVATE_CHAPTERS} from "../src/core/chapterRules";
import {readChapterProgress} from "../src/core/chapterProgress";
import {supportsForestCardInRun} from "../src/core/rulesets";
import {closeForestDrawWithoutRoll} from "../src/core/forestProgression";
import {PRIVATE_CHAPTER_HEROES,ownsChapterForestPool} from "../src/core/chapterRules";
import {quotePrivateUniversalCut} from "../src/core/forestUniversalCut";
import {makeMasteryFixture} from "./chapter-mastery-fixture";
import {confirmPrivateMastery,chapterDatabaseName,resumePrivateUniversal} from "../src/services/expeditionStorage";
import {afterEach,describe,expect,it,vi} from "vitest";
import {FOREST_CARDS,MASTERY,FOREST_WEAPONS} from "../src/data/cards/starlight";
import {eligibleForest,implementedForestCard} from "../src/core/forestCards";
import {forestProjectile} from "../src/core/forestCombatState";
import {addForestNegative,grantForestCard,receiveForgeLayers,setUniversalActive} from "../src/core/forestRewards";
import {addExperienceGem} from "../src/core/gems";
import {placeDrop} from "../src/core/drops";
import {forestCombat} from "../src/core/forestCombatState";
import {forge,price,waveBonus} from "../src/core/market";
import {forestDeathRefusesSpark} from "../src/core/forestRevivalCards";
import {REVIVAL_RULES} from "../src/core/revival";
import {newWave} from "../src/core/waves";
import {spawn,director} from "../src/core/director";
import {World} from "../src/core/world";
import type {Enemy,Run} from "../src/core/types";
import {deferForestDraw} from "../src/core/forestProgression";
import {forestGrowth} from "../src/core/forestGrowthState";
import {CHAPTER_V2_DATABASE,decodeChapterRun,emptyChapterSlot,nextChapterSlot,confirmApprovedChapterStarCut,readChapterSlot,updateChapterEditionPair,updateChapterSlot,type ChapterSlot} from "../src/services/expeditionStorage";
import {beginApprovedForestStarCut,starCutDeferred,type ForestStarCutProof} from "../src/core/forestStarCut";

const lane="chapters-v2" as const,tick=1/60;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const start=(seed:number,hero="ranger")=>({kind:"start" as const,chapter:"forest",hero,mode:"standard" as const,seed,id:id(seed)});
const receipt=(name:string,observed:unknown)=>console.log("STAR_CUT_RECEIPT",JSON.stringify({name,observed}));
const clone=<T>(x:T):T=>structuredClone(x);
function fixture(seed:number,hero="ranger"){
  const started=nextChapterSlot(emptyChapterSlot(),0,start(seed,hero),lane);
  const w=new World(clone(started.current!));
  return {w,sealed:()=>nextChapterSlot(started,started.revision,{kind:"save",run:w.s},lane)};
}
function boundary(s:Run){
  return {gold:s.journey!.gold,rolls:s.journey!.rolls,rng:s.rng,time:s.time,nextId:s.nextId,
    xp:s.player.xp,phase:s.phase,choices:clone(s.choices),offers:clone(s.journey!.offers)};
}
function hurt(s:Run){
  const w=new World(decodeChapterRun(clone(s),lane)),hp=w.s.player.hp;
  w.hurt(100);
  return {lost:hp-w.s.player.hp,stat:w.s.stats.taken};
}
function quiet(s:Run){
  s.wave!.processed=s.wave!.spawned=s.wave!.budget;s.wave!.status="active";s.wave!.announced=true;
  s.player.weaponTimers.bow=s.player.weaponTimers.blade=600;
}
function actualQ(s:Run){
  const w=new World(decodeChapterRun(clone(s),lane));quiet(w.s);
  const p=w.s.player,target=spawn(w,"crawler",{x:p.x+116,y:p.y})!;
  target.hp=target.maxHp=10000;
  const aim={x:p.x+500,y:p.y},idle={x:0,y:0,aim};
  w.step(tick,{...idle,skills:[true,false,false]});
  expect(w.s.bullets.some(b=>forestProjectile(b)?.credit==="lief:q")).toBe(true);
  for(let i=0;i<20;i++)w.step(tick,idle);
  expect(w.s.player.cooldowns[0]).toBeGreaterThan(0);
  expect(w.s.stats.bySource["lief:q"]).toBeGreaterThan(0);
  return w.s.stats.bySource["lief:q"];
}

// IndexedDB transport in memory only; the real storage service supplies admission,
// current/backup+ledger transaction, revision and final commit/abort semantics.
function memoryIdb(){
  const data=new Map<string,unknown>(),opens:string[]=[],commits:string[][]=[];
  let fail=false,tail=Promise.resolve(),active:{onversionchange?:()=>void}|undefined;
  vi.stubGlobal("indexedDB",{open(name:string,version:number){
    opens.push(name);expect(version).toBe(1);
    const db={
      onversionchange:undefined as (()=>void)|undefined,close(){active=undefined;},
      transaction(name:string,mode:string){
        expect(name).toBe("chapters");
        const prior=tail;let release:()=>void=()=>{};
        tail=new Promise<void>(resolve=>{release=resolve;});
        const reads:{key:string;req:{result:unknown;onsuccess?:()=>void}}[]=[];
        const writes=new Map<string,unknown>();let aborted=false;
        const tx={oncomplete:undefined as (()=>void)|undefined,onabort:undefined as (()=>void)|undefined,
          abort(){aborted=true;},
          objectStore(store:string){
            expect(store).toBe(name);
            return {
              get(key:string){const req={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};reads.push({key,req});return req;},
              put(v:unknown,key:string){expect(mode).toBe("readwrite");writes.set(key,clone(v));},
            };
          },
        };
        void prior.then(()=>{
          try{
            for(const {key,req} of reads){req.result=clone(data.get(key));req.onsuccess?.();}
            if(aborted||(mode==="readwrite"&&fail)){tx.onabort?.();return;}
            for(const [k,v] of writes)data.set(k,v);
            if(writes.size)commits.push([...writes.keys()]);
            tx.oncomplete?.();
          }finally{release();}
        });
        return tx;
      },
    };
    active=db;
    const req={result:db,onsuccess:undefined as (()=>void)|undefined};
    queueMicrotask(()=>req.onsuccess?.());return req;
  }});
  return {data,opens,commits,fail:(x:boolean)=>{fail=x;},reopen:()=>{expect(active?.onversionchange).toBeTypeOf("function");active?.onversionchange?.();}};
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

function openDraw(w:World,polarity:"positive"|"negative"="positive",count=1){
  const s=w.s;quiet(s);
  expect(s.phase).toBe("playing");
  const p=s.player;
  placeDrop(s,p,polarity,count);
  w.step(tick,{x:0,y:0,aim:{x:p.x+500,y:p.y}});
  expect(s.phase).toBe("upgrade");
  expect(forestGrowth(s)!.offers!.polarity).toBe(polarity);
}
function isolatedApproval(slot:ChapterSlot,index=0){
  const run=slot.current!,originalOption=run.choices[index];
  // Only this test sponsors a virtual Star Cut for a genuine, native, already saved
  // positive option. No production code grants it; the wire never contains star_cut.
  return beginApprovedForestStarCut(run,slot.revision,index,d=>
    d.originalOption===originalOption&&d.runId===run.recordId&&d.revision===slot.revision&&d.slot===index&&!!d.serial);
}
async function makeActive(w:World,slot:ChapterSlot,count=1){
  openDraw(w,"positive",count);
  return updateChapterSlot(slot.revision,{kind:"save",run:w.s},lane);
}
function postInvariant(before:Run,after:Run){
  const a=boundary(before),b=boundary(after);
  expect(b).toEqual({...a,phase:"playing",choices:[]});
  expect(after.deck?.active).toBe(null);
  expect(after.deck?.pending).toEqual(before.deck?.pending);
  expect(after.build?.draws).toEqual(before.build?.draws);
  expect(forestGrowth(after)?.offers).toBeUndefined();
  expect(forestGrowth(after)?.chosenInDraw).toEqual([]);
  expect(after.journey!.rerolled).toEqual([]);
  expect(after.player.hp).toBe(before.player.hp);
}
async function freshDb(seed:number,hero="ranger"){
  const db=memoryIdb(),base=await updateChapterSlot(0,start(seed,hero),lane);
  return {db,base,w:new World(clone(base.current!))};
}

describe("private Star Cut kernel over an actual 1487 chapter draw",()=>{
  it("rejects even a real, locally approved draw when release mode is active",async()=>{
    const {db,base,w}=await freshDb(4027);
    expect(addForestNegative(w.s,"fragile")).toBe(true);
    const saved=await makeActive(w,base),approval=isolatedApproval(saved)!;
    const q=approval.preview("fragile")!,before=db.commits.length;
    vi.stubEnv("DEV",false);
    expect(await approval.confirm(q,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"storage-rejected"});
    expect(approval.remaining).toBe(1);
    expect(db.commits).toHaveLength(before);
    expect(await readChapterSlot(lane)).toEqual(saved);
    db.reopen();
  });

  it("removes both Fragile layers after approved confirmation in one real CAS, with no replay or old same-run backup",async()=>{
    const {db,base,w}=await freshDb(4027);
    const idle={x:0,y:0,aim:{x:w.s.player.x+500,y:w.s.player.y}};
    for(let i=0;i<72;i++)w.step(tick,idle);
    expect(w.s.player.invincible).toBe(0);
    expect(addForestNegative(w.s,"fragile")).toBe(true);expect(addForestNegative(w.s,"fragile")).toBe(true);
    expect(addForestNegative(w.s,"silence")).toBe(true);
    const preOffer=clone(w.s),h0=hurt(preOffer),original=await makeActive(w,base,2);
    expect(original.current!.deck?.pending.positive).toBe(1);
    const clean=clone(preOffer);
    expect(grantForestCard(clean,"cleanse_light","positive")).toBe(true);
    expect((clean.player.upgrades.fragile||0)+(clean.player.upgrades.silence||0)).toBe(2);
    expect(clean.rng).not.toBe(preOffer.rng);
    const aux=clone(db.data.get("forest-continuation-v1")),p=isolatedApproval(original)!;
    expect(p.targets()).toEqual([{id:"fragile",name:"脆弱",series:"negative",layers:2}]);
    const q=p.preview("fragile")!;
    expect(q).toMatchObject({target:{layers:2},before:{incoming:1.3},after:{incoming:1},
      draw:{runId:id(4027),revision:2,originalOption:original.current!.choices[0]}});
    expect(await readChapterSlot(lane)).toEqual(original);
    db.fail(true);
    expect(await p.confirm(q,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"storage-rejected"});
    expect(await readChapterSlot(lane)).toEqual(original);
    expect(p.remaining).toBe(1);
    db.fail(false);
    const fresh=p.preview("fragile")!,other=isolatedApproval(original)!,otherQuote=other.preview("fragile")!;
    let captured:ForestStarCutProof|undefined;
    const first=p.confirm(fresh,k=>{captured=k;return confirmApprovedChapterStarCut(k);});
    const [result,repeated,rival]=await Promise.all([first,p.confirm(fresh,confirmApprovedChapterStarCut),
      other.confirm(otherQuote,confirmApprovedChapterStarCut)]);
    expect(repeated).toEqual({ok:false,reason:"busy"});
    expect(result.ok).toBe(true);if(!result.ok)throw Error("failed commit");
    expect(rival).toEqual({ok:false,reason:"storage-rejected"});expect(other.remaining).toBe(1);
    expect(await p.confirm(fresh,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
    await expect(confirmApprovedChapterStarCut(captured!)).rejects.toThrow();
    expect(p.remaining).toBe(0);expect(p.targets()).toHaveLength(0);
    expect(result.saved.revision).toBe(original.revision+1);
    const {fragile:prior,...untouched}=original.current!.player.upgrades;
    expect(prior).toBe(2);expect(result.saved.current!.player.upgrades).toEqual(untouched);
    expect(result.saved.backup).toEqual(result.saved.current);
    expect(result.saved.progress).toEqual(original.progress);
    expect(db.data.get("forest-continuation-v1")).toEqual(aux);
    expect(db.commits).toHaveLength(3);expect(db.commits[2]).toEqual(["campaign","forest-continuation-v1"]);
    db.reopen();const reopened=await readChapterSlot(lane);
    expect(reopened).toEqual(result.saved);
    const h1=hurt(reopened.current!);postInvariant(original.current!,reopened.current!);
    expect(h0.lost/h1.lost).toBeCloseTo(1.30,10);
    expect(h0.stat).toBeCloseTo(h0.lost,10);expect(h1.stat).toBeCloseTo(h1.lost,10);
    const resumed=new World(clone(reopened.current!));
    resumed.step(tick,idle);
    expect(resumed.s.phase).toBe("upgrade");
    expect(resumed.s.rng).not.toBe(reopened.current!.rng);
    expect(resumed.s.deck?.pending.positive).toBe(0);
    const restored=await updateChapterSlot(reopened.revision,{kind:"restore-backup"},lane);
    expect(restored.current).toEqual(reopened.current);
    expect(isolatedApproval(restored)).toBeUndefined();
    expect(db.opens).toEqual([CHAPTER_V2_DATABASE,CHAPTER_V2_DATABASE]);
    receipt("fragile-native-CAS",{openSerial:q.draw.serial,layers:[2,0],incoming:[q.before.incoming,q.after.incoming],
      actualHp:[h0.lost,h1.lost],revision:[original.revision,reopened.revision,restored.revision],rival,auxUnchanged:true,
      lostWriterConsumes:false,rngUnchanged:true,nextQueuedDrawOnNextFrame:true,restoredDrawStillClosed:true});
    db.reopen();
  });

  it("affects the actual spell hit only after acquisition, preview, and a verified save",async()=>{
    const {db,base}=await freshDb(69);
    const w=new World(clone(base.current!));
    openDraw(w);
    expect(w.s.choices).toContain("spell_crit");
    expect(w.choose("spell_crit")).toBe(true);
    expect(receiveForgeLayers(w.s,"critical",10)).toBe(true);
    expect(addForestNegative(w.s,"fragile")).toBe(true);
    const preOffer=clone(w.s),current=await makeActive(w,base),p=isolatedApproval(current,1)!;
    const cancelled=p.preview("fragile")!;
    expect(p.cancel(cancelled)).toBe(true);expect(p.cancel(cancelled)).toBe(false);
    expect(await p.confirm(cancelled,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
    const q=p.preview("spell_crit")!;
    expect(q.before.skillCanCrit).toBe(true);expect(q.after.skillCanCrit).toBe(false);
    expect(await p.confirm(clone(q),confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
    expect(await readChapterSlot(lane)).toEqual(current);
    const result=await p.confirm(q,confirmApprovedChapterStarCut);expect(result.ok).toBe(true);
    if(!result.ok)throw Error("passive CAS failed");
    const loaded=decodeChapterRun(JSON.parse(JSON.stringify(result.saved.current)),lane);
    const {spell_crit:prior,...untouched}=current.current!.player.upgrades;
    expect(prior).toBe(1);expect(loaded.player.upgrades).toEqual(untouched);
    postInvariant(current.current!,loaded);
    const damage=[actualQ(preOffer),actualQ(loaded)];
    expect(damage[0]/damage[1]).toBeCloseTo(2.08,9);
    receipt("passive-native",{seed:69,target:q.target.id,slot:q.draw.slot,nativeQ:damage,skillCanCrit:[true,false],
      cancelledPreviewDidNotWrite:true,copiedQuoteRejected:true});
    db.reopen();
  });

  it("cuts a genuinely purchased Forge stat and verifies only explicitly reviewed runtime-free additional Forge stats",async()=>{
    const {db,base,w}=await freshDb(13);
    const s=w.s,slotIndex=s.journey!.offers.findIndex(o=>o.id==="power"&&o.layers===2),fee=price(s),gold=s.journey!.gold;
    expect(slotIndex).toBeGreaterThanOrEqual(0);expect(forge(s,slotIndex)).toBe(true);
    expect(s.journey!.gold).toBe(gold-fee);expect(s.journey!.rolls).toBe(1);
    expect(receiveForgeLayers(s,"regen",2)).toBe(true);expect(receiveForgeLayers(s,"pickup",1)).toBe(true);
    const preOffer=clone(s),first=await makeActive(w,base),p=isolatedApproval(first)!;
    expect(p.targets().map(x=>x.id)).toEqual(["power","regen","pickup"]);
    const preview=p.preview("power")!;
    expect(preview.before.allDamage).toBeCloseTo(1.4,9);expect(preview.after.allDamage).toBe(1);
    const one=await p.confirm(preview,confirmApprovedChapterStarCut);
    if(!one.ok)throw Error("power CAS failed");
    const beforeOther=one.saved.current!,damage=[actualQ(preOffer),actualQ(beforeOther)];
    expect(damage[0]/damage[1]).toBeCloseTo(1.4,9);
    postInvariant(first.current!,beforeOther);
    const regenOffer=await makeActive(new World(clone(beforeOther)),one.saved);
    const r=isolatedApproval(regenOffer)!,rq=r.preview("regen")!;
    const two=await r.confirm(rq,confirmApprovedChapterStarCut);
    if(!two.ok)throw Error("regen CAS failed");
    const pickupOffer=await makeActive(new World(clone(two.saved.current!)),two.saved);
    const p2=isolatedApproval(pickupOffer)!,pq=p2.preview("pickup")!;
    const three=await p2.confirm(pq,confirmApprovedChapterStarCut);
    if(!three.ok)throw Error("pickup CAS failed");
    const loaded=await readChapterSlot(lane);
    expect(loaded).toEqual(three.saved);
    expect(rq.before.regen-rq.after.regen).toBeCloseTo(1.3,9);
    expect(pq.before.pickup-pq.after.pickup).toBe(85);
    expect(loaded.current!.player.regen).toBeCloseTo(rq.after.regen,9);
    expect(loaded.current!.player.magnet).toBe(pq.after.pickup);
    const recover=(s:Run)=>{
      const world=new World(clone(s));quiet(world.s);const p=world.s.player;
      p.hp-=30;const hp=p.hp;
      for(let i=0;i<60;i++)world.step(tick,{x:0,y:0,aim:{x:p.x+500,y:p.y}});
      return p.hp-hp;
    };
    const recovered=[recover(beforeOther),recover(two.saved.current!)];
    expect(recovered[0]-recovered[1]).toBeCloseTo(1.3,8);
    const pull=(s:Run)=>{
      const world=new World(clone(s));quiet(world.s);const p=world.s.player;
      addExperienceGem(world.s,{x:p.x+150,y:p.y},1);
      const gem=world.s.gems[0],x=gem.x;world.step(tick,{x:0,y:0,aim:{x:p.x+500,y:p.y}});
      return x-gem.x;
    };
    const pullPx=[pull(two.saved.current!),pull(loaded.current!)];
    expect(pullPx[0]).toBeCloseTo(460*tick,8);expect(pullPx[1]).toBe(0);
    expect(loaded.current!.journey).toMatchObject({gold:gold-fee,rolls:1});
    for(const key of ["power","regen","pickup"])expect(Object.hasOwn(loaded.current!.player.upgrades,key)).toBe(false);
    postInvariant(regenOffer.current!,two.saved.current!);postInvariant(pickupOffer.current!,loaded.current!);
    receipt("forge-native",{seed:13,fee,layers:preview.target.layers,gold:loaded.current!.journey!.gold,rolls:1,nativeQ:damage,
      regen:[rq.before.regen,rq.after.regen],oneSecondHealed:recovered,pickup:[pq.before.pickup,pq.after.pickup],actualGemPull:pullPx});
    db.reopen();
  });

  it("keeps the public pool, codec, ordinary command dispatch, unsupported shapes, and genuine admission closed",async()=>{
    const {db,base,w}=await freshDb(4027);
    expect(eligibleForest(w.s,"positive").some(c=>c.id==="star_cut")).toBe(false);
    expect(implementedForestCard("star_cut")).toBe(false);
    expect(grantForestCard(w.s,"star_cut","positive")).toBe(false);
    for(const side of ["warrior","mage"] as const)
      for(const m of [...MASTERY[side].parts,MASTERY[side].result]){
        expect(starCutDeferred(m)).toBe("mastery");expect(implementedForestCard(m)).toBe(false);
      }
    for(const item of Object.values(FOREST_WEAPONS))expect(starCutDeferred(item.card)).toBe("universal");
    expect(starCutDeferred("cleanse_light")).toBe("instant");expect(starCutDeferred("rack_expansion")).toBe("rack");
    expect(starCutDeferred("vitality")).toBe("unverified-effect");expect(starCutDeferred("life_overflow")).toBe("unverified-effect");
    for(const card of ["rack_expansion","universal_orbital_satellite","universal_smite","mana_return"])
      expect(grantForestCard(w.s,card,"positive")).toBe(true);
    expect(setUniversalActive(w.s,"smite",false)).toBe(true);
    const noTarget=fixture(44).w;openDraw(noTarget);
    expect(beginApprovedForestStarCut(noTarget.s,1,0,()=>{throw Error("no target must close before authority");})).toBeUndefined();
    expect(addForestNegative(w.s,"fragile")).toBe(true);
    const active=await makeActive(w,base),p=isolatedApproval(active)!;
    expect(beginApprovedForestStarCut(active.current!,active.revision,0,()=>false)).toBeUndefined();
    for(const key of ["missing","power","rack_expansion","universal_orbital_satellite","universal_smite","mana_return",MASTERY.mage.result])
      expect(p.preview(key)).toBeUndefined();
    expect(p.remaining).toBe(1);
    const forbidden=clone(active.current!);forbidden.choices[0]="star_cut";
    expect(()=>decodeChapterRun(forbidden,lane)).toThrow();
    expect(beginApprovedForestStarCut(forbidden,active.revision,0,()=>true)).toBeUndefined();
    forbidden.choices=active.current!.choices;forbidden.player.upgrades.star_cut=1;
    expect(()=>decodeChapterRun(forbidden,lane)).toThrow();
    await expect(confirmApprovedChapterStarCut({} as ForestStarCutProof)).rejects.toThrow();
    const raw={kind:"confirm-forest-star-cut",run:active.current!} as unknown as Parameters<typeof updateChapterEditionPair>[1];
    await expect(updateChapterEditionPair(active.revision,raw)).rejects.toThrow();
    expect(await readChapterSlot(lane)).toEqual(active);
    const other=fixture(45,"forest-luna").w;addForestNegative(other.s,"fragile");openDraw(other);
    expect(beginApprovedForestStarCut(other.s,1,0,()=>true)).toBeUndefined();
    const old=new World(clone(nextChapterSlot(emptyChapterSlot(),0,start(46),"chapters").current!));
    addForestNegative(old.s,"fragile");openDraw(old);
    expect(beginApprovedForestStarCut(old.s,1,0,()=>true)).toBeUndefined();
    const negative=fixture(47).w;addForestNegative(negative.s,"fragile");openDraw(negative,"negative");
    expect(beginApprovedForestStarCut(negative.s,1,0,()=>true)).toBeUndefined();
    const multi=fixture(48).w;addForestNegative(multi.s,"fragile");
    expect(grantForestCard(multi.s,"delayed_gratification","positive")).toBe(true);
    openDraw(multi);expect(deferForestDraw(multi.s)).toBe(true);openDraw(multi);
    expect(forestGrowth(multi.s)!.offers!.picks).toBe(2);
    expect(beginApprovedForestStarCut(multi.s,1,0,()=>true)).toBeUndefined();
    receipt("admission",{publicPool:false,forgedHeldAndOffer:false,rawCommand:false,masteryHeld:false,
      unhandledWeapons:8,sameEditionOnly:true,negativeSource:false,multiPick:false});
    db.reopen();
  });

  it("rejects stolen quote, changed draw serial, layer change, stale saved revision, and a different stored run",async()=>{
    const {db,base,w}=await freshDb(4027,"warrior");
    expect(addForestNegative(w.s,"fragile")).toBe(true);expect(addForestNegative(w.s,"fragile")).toBe(true);
    const active=await makeActive(w,base);
    const other=isolatedApproval(active,1)!,oq=other.preview("fragile")!;
    const first=isolatedApproval(active)!,q=first.preview("fragile")!;
    expect(await first.confirm(oq,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
    expect(await first.confirm(clone(q),confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
    expect(await first.confirm(q,async()=>active)).toEqual({ok:false,reason:"storage-rejected"});
    expect(first.remaining).toBe(1);expect(await readChapterSlot(lane)).toEqual(active);
    for(const cause of ["changed slots","changed layers","new revision"] as const){
      const p=isolatedApproval(active)!,q=p.preview("fragile")!;
      const changed=clone(active);
      if(cause==="changed slots")changed.current!.choices.reverse();
      if(cause==="changed layers")expect(addForestNegative(changed.current!,"fragile")).toBe(true);
      if(cause==="new revision")++changed.revision;
      db.data.set("campaign",clone(changed)); // controlled same-version read negative, not a real gameplay write
      const count=db.commits.length;
      expect(await p.confirm(q,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"storage-rejected"});
      expect(await readChapterSlot(lane)).toEqual(changed);
      expect(db.commits).toHaveLength(count);expect(p.remaining).toBe(1);
      expect(await p.confirm(q,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"no-current-quote"});
      db.data.set("campaign",clone(active));
    }
    const stale=isolatedApproval(active)!,staleQuote=stale.preview("fragile")!;
    const second=await updateChapterSlot(active.revision,start(4029,"warrior"),lane);
    const otherWorld=new World(clone(second.current!));expect(addForestNegative(otherWorld.s,"fragile")).toBe(true);
    expect(addForestNegative(otherWorld.s,"fragile")).toBe(true);
    const liveOther=await makeActive(otherWorld,second);
    // Force only the revision equal; everything else is a genuinely saved independent run and its matching ledgers.
    const sameRevision={...liveOther,revision:active.revision};
    db.data.set("campaign",clone(sameRevision));
    expect(await readChapterSlot(lane)).toEqual(sameRevision);
    expect(await stale.confirm(staleQuote,confirmApprovedChapterStarCut)).toEqual({ok:false,reason:"storage-rejected"});
    expect(stale.remaining).toBe(1);expect(await readChapterSlot(lane)).toEqual(sameRevision);
    receipt("serial-negative",{differentQuote:true,fakeResolvedCommit:true,drawChanged:true,
      ownedLayersChanged:true,recordIdChanged:true,revChanged:true,consumed:0});
    db.reopen();
  });
});

describe("isolated editable same-build fixtures on the real chapter CAS",()=>{
 for(const side of ["warrior","mage"] as const)it("synthesizes and removes "+side+" once",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base}=await freshDb(side==="warrior"?4027:4028);
   const seed=makeMasteryFixture(base.current!,side),saved=await updateChapterSlot(base.revision,{kind:"save",run:seed},lane);
   const both=await Promise.allSettled([confirmPrivateMastery(saved.revision,seed.recordId!,side),
     confirmPrivateMastery(saved.revision,seed.recordId!,side)]);
   expect(both.map(x=>x.status)).toEqual(["fulfilled","rejected"]);
   db.reopen();
   const after=await readChapterSlot(lane);
   expect(after.current!.player.upgrades[MASTERY[side].result]).toBe(1);
   expect(after.backup).toEqual(after.current);
   expect(after.current!.journey!.gold).toBe(seed.journey!.gold);
   db.fail(true);await expect(confirmPrivateMastery(after.revision,seed.recordId!,"remove")).rejects.toThrow();
   expect(await readChapterSlot(lane)).toEqual(after);
   db.fail(false);
   const removed=await confirmPrivateMastery(after.revision,seed.recordId!,"remove");
   expect(removed.current!.player.upgrades[MASTERY[side].result]).toBeUndefined();
   expect(removed.backup).toEqual(removed.current);
   expect(db.opens).toEqual(["roguelab-mastery-isolated-qa-v1","roguelab-mastery-isolated-qa-v1"]);
   db.reopen();
   vi.stubEnv("MODE","production");
   expect(chapterDatabaseName(lane)).toBe(CHAPTER_V2_DATABASE);
   await expect(confirmPrivateMastery(after.revision,seed.recordId!,"remove")).rejects.toThrow();
 });
 it("cancels or deletes only the opposing component then synthesizes after a resume",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base}=await freshDb(4032);
   const seeded=makeMasteryFixture(base.current!,"mixed-cut");
   const first=await updateChapterSlot(base.revision,{kind:"save",run:seeded},lane);
   const issuer=isolatedApproval(first)!;
   const far=MASTERY.mage.parts[3];
   expect(issuer.targets().find(t=>t.id===far)).toMatchObject({layers:1,series:"mage"});
   const preview=issuer.preview(far)!;
   expect(preview.synthesis).toEqual(["warrior"]);
   expect(preview.after.range).toBeLessThan(preview.before.range);
   expect(issuer.cancel(preview)).toBe(true);
   expect((await readChapterSlot(lane)).current!.player.upgrades[far]).toBe(1);
   expect((await issuer.confirm(issuer.preview(far)!,confirmApprovedChapterStarCut)).ok).toBe(true);
   db.reopen();
   const active=await readChapterSlot(lane);
   expect(active.current!.player.upgrades[far]).toBeUndefined();
   const result=await confirmPrivateMastery(active.revision,seeded.recordId!,"warrior");
   expect(result.current!.player.upgrades[MASTERY.warrior.result]).toBe(1);
   db.reopen();
 });
 it("rejects mixed ownership and signs a real saved draw only for isolated cutting",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base}=await freshDb(4027),mixed=makeMasteryFixture(base.current!,"mixed");
   const one=await updateChapterSlot(base.revision,{kind:"save",run:mixed},lane);
   await expect(confirmPrivateMastery(one.revision,mixed.recordId!,"warrior")).rejects.toThrow();
   expect(await readChapterSlot(lane)).toEqual(one);
   const next=await updateChapterSlot(one.revision,start(4029),lane);
   const cut=makeMasteryFixture(next.current!,"cut");
   const two=await updateChapterSlot(next.revision,{kind:"save",run:cut},lane);
   const issuer=isolatedApproval(two)!;
   expect(issuer.targets().map(t=>t.id)).toEqual(["fragile","pickup"]);
   const preview=issuer.preview("fragile")!;
   expect(issuer.cancel(preview)).toBe(true);expect(await readChapterSlot(lane)).toEqual(two);
   const committed=await issuer.confirm(issuer.preview("fragile")!,confirmApprovedChapterStarCut);
   expect(committed.ok).toBe(true);
   const out=await readChapterSlot(lane);expect(out.current!.phase).toBe("playing");expect(out.current!.player.upgrades.fragile).toBeUndefined();
   db.reopen();
 });
});


describe("isolated weapon/rack proof through the chapter CAS",()=>{
 it("does not silently widen five-role or mode eligibility",()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const admissions=PRIVATE_CHAPTER_HEROES.map((hero,i)=>{
     const run=nextChapterSlot(emptyChapterSlot(),0,start(4300+i,hero),lane).current!;
     expect(grantForestCard(run,FOREST_WEAPONS.smite.card,"positive")).toBe(true);
     const actual=!!quotePrivateUniversalCut(run,FOREST_WEAPONS.smite.card);
     expect(actual).toBe(ownsChapterForestPool(run));return actual;
   });
   expect(admissions).toEqual([true,true,false,false,false]);
   const run=nextChapterSlot(emptyChapterSlot(),0,start(4309),lane).current!;
   expect(grantForestCard(run,FOREST_WEAPONS.smite.card,"positive")).toBe(true);
   expect(quotePrivateUniversalCut({...run,mode:"endless"},FOREST_WEAPONS.smite.card)).toBeUndefined();
 });
 it("withdraws a real weapon once; cancel and rival do not debit or revive the old card",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base}=await freshDb(4027);
   const first=await updateChapterSlot(base.revision,{kind:"save",run:makeMasteryFixture(base.current!,"gear")},lane);
   const key=FOREST_WEAPONS.windTome.card;
   const a=isolatedApproval(first)!, b=isolatedApproval(first)!;
   const pre=a.preview(key)!;expect(pre.target.equipment).toMatchObject({kind:"weapon",tier:2,enabled:true});
   expect(a.cancel(pre)).toBe(true);expect(await readChapterSlot(lane)).toEqual(first);
   const qa=a.preview(key)!,qb=b.preview(key)!;
   const got=await Promise.all([a.confirm(qa,confirmApprovedChapterStarCut),b.confirm(qb,confirmApprovedChapterStarCut)]);
   expect(got.filter(x=>x.ok)).toHaveLength(1);
   expect((await a.confirm(qa,confirmApprovedChapterStarCut)).ok).toBe(false);
   db.reopen();const now=await readChapterSlot(lane);
   expect(now.current!.journey!.gold).toBe(first.current!.journey!.gold);
   expect(now.current!.player.upgrades[key]).toBeUndefined();
   expect(now.backup).toEqual(now.current);
   expect(isolatedApproval(now)).toBeUndefined();
   await expect(resumePrivateUniversal(now.revision,now.current!.recordId!,"windTome")).rejects.toThrow();
   expect(await readChapterSlot(lane)).toEqual(now);db.reopen();
 });
 it("requires explicit stop; old quote only wins once; resumes same tier after freeing a slot",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base}=await freshDb(26);
   const seeded=makeMasteryFixture(base.current!,"rack");
   const original=await updateChapterSlot(base.revision,{kind:"save",run:seeded},lane);
   const a=isolatedApproval(original)!,b=isolatedApproval(original)!;
   expect(a.preview("rack_expansion")).toBeUndefined();expect(a.preview("rack_expansion","windTome")).toBeUndefined();
   const q=a.preview("rack_expansion","swordArray")!,rival=b.preview("rack_expansion","smite")!;
   expect(q.target.equipment).toMatchObject({kind:"rack",before:4,after:3});
   db.fail(true);
   expect((await a.confirm(q,confirmApprovedChapterStarCut)).ok).toBe(false);
   expect(await readChapterSlot(lane)).toEqual(original);
   db.fail(false);
   const race=await Promise.all([a.confirm(a.preview("rack_expansion","swordArray")!,confirmApprovedChapterStarCut),b.confirm(rival,confirmApprovedChapterStarCut)]);
   expect(race.map(x=>x.ok)).toEqual([true,false]);
   db.reopen();
   const now=await readChapterSlot(lane),n=now.current!;
   expect(forestGrowth(n)!.universals.swordArray).toEqual({tier:2,enabled:false});
   expect(n.player.upgrades.rack_expansion).toBeUndefined();
   expect(n.journey!.gold).toBe(seeded.journey!.gold);
   await expect(resumePrivateUniversal(now.revision,n.recordId!,"swordArray")).rejects.toThrow();
   const w=new World(clone(n));
   expect(grantForestCard(w.s,"death_refusal","positive")).toBe(true);
   w.s.player.invincible=0;w.hurt(1e6);expect(w.s.revival!.freeForDeath).toBe(1);
   for(let i=0;i<24;i++)w.advancePresentation(.25);
   expect(w.s.revival!.deaths).toBe(1);expect(w.s.revival!.freeForDeath).toBeUndefined();
   expect(w.s.player.hp).toBeGreaterThan(0);
   expect(forestGrowth(w.s)!.universals.swordArray).toEqual({tier:2,enabled:false});
   // The original revival cue can legitimately open the queued reward immediately.
   if(w.s.phase==="playing")w.step(1/60,{x:0,y:0,aim:{x:w.s.player.x+500,y:w.s.player.y}});
   expect(w.s.phase).toBe("upgrade");
   const second=await updateChapterSlot(now.revision,{kind:"save",run:w.s},lane);
   const cut=isolatedApproval(second)!;
   expect((await cut.confirm(cut.preview(FOREST_WEAPONS.smite.card)!,confirmApprovedChapterStarCut)).ok).toBe(true);
   const ready=await readChapterSlot(lane),after=await resumePrivateUniversal(ready.revision,n.recordId!,"swordArray");
   expect(forestGrowth(after.current!)!.universals.swordArray).toEqual({tier:2,enabled:true});
   expect(forestGrowth(after.current!)!.universals.smite).toBeUndefined();
   expect(after.current!.journey!.gold).toBe(seeded.journey!.gold);
   expect(after.backup).toEqual(after.current);
   await expect(resumePrivateUniversal(after.revision,n.recordId!,"swordArray")).rejects.toThrow();
   db.reopen();
 });
});

describe("isolated derived-only targets without a forged Forest marker",()=>{
 const candidates=[["healthy_power","power",1,true],["healthy_regen","regen",1,true],
   ["lead_foot","speed",3,true],["dim_light","allDamage",3,true],
   ["barren","regen",3,true],["erosion","power",3,true],["aspect_power","power",3,true]] as const;
 for(const [card,stat,layers] of candidates)it("cuts owned "+card+" and leaves actual receipts, RNG and history unchanged",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base,w}=await freshDb(69);
   const s=w.s,cat=FOREST_CARDS.get(card)!.category;
   if(cat==="negative")for(let i=0;i<layers;i++)expect(addForestNegative(s,card)).toBe(true);
   else if(cat==="forge")expect(receiveForgeLayers(s,card,layers)).toBe(true);
   else { // actual qualification to obtain this positive, not direct insertion
     expect(grantForestCard(s,card,"positive")).toBe(true);
   }
   if(card==="dim_light") {
     const e=spawn(w,"crawler",{x:s.player.x+100,y:s.player.y})!;
     w.damage(e,100,"lance",false,s.player,{kind:"hit",damageType:"skill",credit:"lief:q"});
     expect(s.stats.damage).toBeGreaterThan(0);
   }
   const saved=await makeActive(w,base),original=saved.current!;
   const flow=isolatedApproval(saved)!,preview=flow.preview(card)!;
   expect(preview.target.layers).toBe(layers);
   if(cat==="negative")expect(preview.after[stat]).toBeGreaterThan(preview.before[stat]);
   else expect(preview.after[stat]).toBeLessThan(preview.before[stat]);
   expect(flow.cancel(preview)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
   expect((await flow.confirm(flow.preview(card)!,confirmApprovedChapterStarCut)).ok).toBe(true);
   db.reopen();const next=(await readChapterSlot(lane)).current!;
   postInvariant(original,next);
   expect(next.stats).toEqual(original.stats);
   expect(next.enemies).toEqual(original.enemies);
   expect(next.bullets).toEqual(original.bullets);
   expect(next.revival).toEqual(original.revival);
   expect(next.player.upgrades[card]).toBeUndefined();db.reopen();
 });
 it("keeps in-flight arrows equal and changes future Q reach through an actual distant hit",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   const {db,base,w}=await freshDb(69);
   quiet(w.s);w.s.rocks=[];expect(receiveForgeLayers(w.s,"attack_radius",4)).toBe(true);
   const aim={x:w.s.player.x+800,y:w.s.player.y};w.cast(0,aim);
   const before=await makeActive(w,base),old=before.current!;
   expect(old.bullets.filter(b=>forestProjectile(b)?.credit==="lief:q")).toHaveLength(7);
   const run=isolatedApproval(before)!,q=run.preview("attack_radius")!;
   expect(q.after.range).toBeLessThan(q.before.range);
   expect((await run.confirm(q,confirmApprovedChapterStarCut)).ok).toBe(true);
   const next=(await readChapterSlot(lane)).current!;
   expect(next.bullets).toEqual(old.bullets);
   const left=new World(clone(old)),right=new World(clone(next));closeForestDrawWithoutRoll(left.s);
   left.step(tick,{x:0,y:0,aim});right.step(tick,{x:0,y:0,aim});
   expect(right.s.bullets).toEqual(left.s.bullets);
   const hits=(source:Run)=>{
     const w1=new World(clone(source));closeForestDrawWithoutRoll(w1.s);quiet(w1.s);w1.s.rocks=[];
     w1.s.bullets=[];w1.s.forestedCombat!.arrowGroups=[];w1.s.player.cooldowns[0]=0;
     w1.cast(0,aim);
     const ray=w1.s.bullets.find(b=>Math.abs(b.vy)<1e-8)!;
     const e=spawn(w1,"crawler",{x:w1.s.player.x+700,y:w1.s.player.y})!;
     e.freeze=5;e.hp=e.maxHp=1000;
     for(let i=0;i<90;i++)w1.step(tick,{x:0,y:0,aim});
     return {damage:1000-e.hp,left:forestProjectile(ray)?.left,launchId:ray.id};
   };
   const long=hits(old),short=hits(next);
   expect(long.damage).toBeGreaterThan(0);expect(short.damage).toBe(0);
   receipt("attack-radius-native",{oldArrows:old.bullets.length,issued:long.launchId,cutIssued:short.launchId,farDamage:[long.damage,short.damage]});
   db.reopen();
 });
 it("authorizes only real standard current frames across twenty factory identities without widening special cards",async()=>{
   vi.stubEnv("MODE","chapter-mastery-qa");
   for(const chapter of PRIVATE_CHAPTERS)for(const hero of PRIVATE_CHAPTER_HEROES){
     const db=memoryIdb();
     db.data.set(CHAPTER_FOREST_KEY,emptyForestLedger());
     // Controlled unlock history needed only to enter each real chapter factory; no player data.
     db.data.set("campaign",{...emptyChapterSlot(),progress:readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((map,i)=>({
       id:id(9920+i),chapter:map,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.26
     }))})});
     const base=await updateChapterSlot(0,{kind:"start",chapter,hero,mode:"standard",seed:251,id:id(9800)},lane);
     const w=new World(clone(base.current!)),s=w.s,edition=s.chapterCardPool;
     expect(edition!==undefined).toBe(chapter==="forest"&&(hero==="ranger"||hero==="warrior"));
     expect(grantForestCard(s,FOREST_WEAPONS.smite.card,"positive")).toBe(true);
     expect(addForestNegative(s,"barren")).toBe(true);
     expect(receiveForgeLayers(s,"attack_radius",2)).toBe(true);
     const saved=await makeActive(w,base);
     const flow=isolatedApproval(saved)!;
     expect(flow.preview("universal_smite")!==undefined).toBe(edition!==undefined);
     expect(flow.preview("attack_radius")!==undefined).toBe(hero==="ranger");
     expect(supportsForestCardInRun(s,"duet")).toBe(edition!==undefined);
     expect(flow.preview("barren")!.synthesis).toEqual(edition===undefined?"unavailable":[]);
     expect((await flow.confirm(flow.preview("barren")!,confirmApprovedChapterStarCut)).ok).toBe(true);
     db.reopen();const after=(await readChapterSlot(lane)).current!;
     expect([after.environment!.mapId,after.character,after.recordId,after.chapterCardPool]).toEqual([chapter,hero,s.recordId,edition]);
     expect(after.player.upgrades.barren).toBeUndefined();
     expect(after.player.upgrades[FOREST_WEAPONS.smite.card]).toBe(1);
     db.reopen();
   }
 });
});

for(const first of ["cut","card"] as const)it("spends only the native double-pick remainder: "+first,async()=>{
 vi.stubEnv("MODE","chapter-mastery-qa");
 const db=memoryIdb();
 const base=nextChapterSlot(emptyChapterSlot(),0,start(4027),lane,{capital:1,bounty:1,study:1,draw:1,magnet:1,rewrite:1});
 db.data.set("campaign",base);db.data.set(CHAPTER_FOREST_KEY,{...emptyForestLedger(),eligible:base.current!.recordId});
 const w=new World(clone(base.current!));
 expect(addForestNegative(w.s,"fragile")).toBe(true);
 expect(grantForestCard(w.s,"delayed_gratification","positive")).toBe(true);
 openDraw(w);expect(deferForestDraw(w.s)).toBe(true);
 openDraw(w,"positive",2);expect(forestGrowth(w.s)!.offers!.picks).toBe(2);
 expect(redrawForest(w.s,1)).toBe(true);
 if(first==="card")expect(w.choose(w.s.choices[0])).toBe(true);
 const saved=await updateChapterSlot(base.revision,{kind:"save",run:w.s},lane);
 const flow=isolatedApproval(saved)!,q=flow.preview("fragile")!;
 expect(flow.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
 expect((await flow.confirm(flow.preview("fragile")!,confirmApprovedChapterStarCut)).ok).toBe(true);
 db.reopen();const next=await readChapterSlot(lane),s=next.current!,old=saved.current!;
 expect(s.deck!.pending).toEqual(old.deck!.pending);expect(s.rng).toBe(old.rng);
 expect(s.player.upgrades[old.choices[0]]).toBe(old.player.upgrades[old.choices[0]]);
 expect(isolatedApproval(next)).toBeUndefined();
 await expect(updateChapterSlot(next.revision,{kind:"save",run:old},lane)).rejects.toThrow();
 if(first==="cut"){
   expect(s.choices).toEqual(old.choices.slice(1));expect(s.phase).toBe("upgrade");
   expect(s.journey!.rerolled).toEqual([0]);expect(redrawForest(s,0)).toBe(false);
   expect(forestGrowth(s)!.chosenInDraw).toEqual([old.choices[0]]);
   const resumed=new World(clone(s));expect(resumed.choose(s.choices[0])).toBe(true);
   expect(resumed.s.deck!.pending.positive).toBe(s.deck!.pending.positive-1);
 }else {
   expect(s.phase).toBe("playing");expect(s.choices).toEqual([]);
   const chosen=forestGrowth(old)!.chosenInDraw[0];
   expect(s.player.upgrades[chosen]).toBe(old.player.upgrades[chosen]);
 }
 db.reopen();
});

it.skipIf(!process.env.ROGUELAB_NATIVE_FOREST_FIRST_THREE)("cuts only the actual paid Forest active slot",async()=>{
 vi.stubEnv("MODE","chapter-mastery-qa");
 const {readFileSync}=await import("node:fs");
 const {confirmApprovedForestActiveStarCut,readChapterCastlePair,updateChapterForestPair}=await import("../src/services/expeditionStorage");
 const db=memoryIdb();
 const fixture=JSON.parse(readFileSync(process.env.ROGUELAB_NATIVE_FOREST_FIRST_THREE!,"utf8")) as {keys:Record<string,unknown>};
 for(const [key,value] of Object.entries(fixture.keys))db.data.set(key,clone(value));
 const parent=await readChapterCastlePair(),w=new World(clone(parent.campaign.current!));
 w.step(tick,{x:0,y:0,aim:{x:w.s.player.x+500,y:w.s.player.y}});expect(w.s.phase).toBe("victory");
 const settled=await updateChapterSlot(parent.campaign.revision,{kind:"settle",run:w.s},lane);
 const joined=await updateChapterForestPair(settled.revision,{kind:"continue-forest"});
 const active=new World(clone(joined.continuation.current!));expect(addForestNegative(active.s,"fragile")).toBe(true);
 openDraw(active);const saved=await updateChapterForestPair(joined.campaign.revision,{kind:"save-forest",run:active.s});
 const setup=()=>beginApprovedForestStarCut(saved.continuation.current!,saved.campaign.revision,0,d=>d.scope==="forest-active")!;
 const a=setup(),b=setup();
 expect((await a.confirm(a.preview("fragile")!,confirmApprovedChapterStarCut)).ok).toBe(false);
 const race=await Promise.all([a.confirm(a.preview("fragile")!,confirmApprovedForestActiveStarCut),b.confirm(b.preview("fragile")!,confirmApprovedForestActiveStarCut)]);
 expect(race.filter(x=>x.ok)).toHaveLength(1);
 db.reopen();const next=await readChapterCastlePair(),s=next.continuation.current!;
 expect(next.campaign).toEqual({...settled,revision:saved.campaign.revision+1});
 expect(next.continuation.standard).toEqual(saved.continuation.standard);
 expect(next.continuation.endless).toEqual(saved.continuation.endless);
 expect(s.player.upgrades.fragile).toBeUndefined();expect(s.recordId).toBe(settled.current!.recordId);
 postInvariant(saved.continuation.current!,s);
 await expect(updateChapterForestPair(next.campaign.revision,{kind:"save-forest",run:active.s})).rejects.toThrow();
 db.reopen();
});

for(const host of ["cavern","garden","castle"] as const)for(const target of ["fragile", host==="cavern"?"silence":host==="garden"?"experience":"reduction",host==="cavern"?"haste":host==="garden"?"perplexity":"speed"] as const){
 const path=process.env[`ROGUELAB_NATIVE_${host.toUpperCase()}_STANDARD`];
 it.skipIf(!path)("keeps true paid "+host+"/"+target+" activity and the other ledgers isolated",async()=>{
  vi.stubEnv("MODE","chapter-mastery-qa");
  const {readFileSync}=await import("node:fs");
  const api=await import("../src/services/expeditionStorage");
  const db=memoryIdb();
  const fixture=JSON.parse(readFileSync(path!,"utf8")) as {keys:Record<string,unknown>};
  for(const [key,value] of Object.entries(fixture.keys))db.data.set(key,clone(value));
  const parent=await api.readChapterCastlePair(),w=new World(clone(parent.campaign.current!));
  w.step(tick,{x:0,y:0,aim:{x:w.s.player.x+500,y:w.s.player.y}});expect(w.s.phase).toBe("victory");
  const settled=await updateChapterSlot(parent.campaign.revision,{kind:"settle",run:w.s},lane);
  const pay=await api.readChapterCastlePair(),balance=await api.readChapterSharedWallet();
  expect(pay[host].standard.some(x=>x.id===settled.current!.recordId&&x.dust>0)).toBe(true);
  const continuation=host==="cavern"?await api.updateChapterEditionPair(settled.revision,{kind:"continue-cavern"}):
    host==="garden"?await api.updateChapterGardenPair(settled.revision,{kind:"continue-garden"}):
    await api.updateChapterCastlePair(settled.revision,{kind:"continue-castle"});
  const active=new World(clone(continuation[host].current!));
  expect(active.s.mode).toBe("endless");expect(active.s.recordId).toBe(settled.current!.recordId);
  if(target==="fragile"||target==="silence"||target==="perplexity")expect(addForestNegative(active.s,target)).toBe(true);
  else expect(receiveForgeLayers(active.s,target,target==="reduction"?8:3)).toBe(true);
  const open=(count=1)=>{
    expect(active.s.phase).toBe("playing");
    placeDrop(active.s,active.s.player,"positive",count);
    active.step(tick,{x:0,y:0,aim:{x:active.s.player.x+500,y:active.s.player.y}});
    expect(active.s.phase).toBe("upgrade");
  };
  if(active.s.phase==="upgrade")expect(active.choose(active.s.choices[0])).toBe(true);
  if(host!=="cavern"){
    if(!active.s.player.upgrades.delayed_gratification)expect(grantForestCard(active.s,"delayed_gratification","positive")).toBe(true);
    open();expect(deferForestDraw(active.s)).toBe(true);open(2);
    expect(forestGrowth(active.s)!.offers!.picks).toBe(2);
    if(host==="castle")expect(active.choose(active.s.choices[0])).toBe(true);
  }else open();
  const save=(rev:number,s:Run)=>host==="cavern"?api.updateChapterEditionPair(rev,{kind:"save-cavern",run:s}):
    host==="garden"?api.updateChapterGardenPair(rev,{kind:"save-garden",run:s}):api.updateChapterCastlePair(rev,{kind:"save-castle",run:s});
  const before=await save(continuation.campaign.revision,active.s),r=before[host].current!;
  const wrongHost=host==="castle"?"garden":"castle";
  const issuer=()=>beginApprovedForestStarCut(r,before.campaign.revision,0,x=>x.scope===host+"-active")!;
  const a=issuer(),b=issuer();
  expect(a.cancel(a.preview(target)!)).toBe(true);expect(await api.readChapterCastlePair()).toEqual(before);
  expect((await a.confirm(a.preview(target)!,p=>api.confirmApprovedPaidActiveStarCut(wrongHost,p))).ok).toBe(false);
  expect((await a.confirm(a.preview(target)!,api.confirmApprovedChapterStarCut)).ok).toBe(false);
  const fake=clone(r);fake.mode="standard";delete fake.chapterRoundMode;
  await expect(save(before.campaign.revision,fake)).rejects.toThrow();
  db.fail(true);
  expect((await a.confirm(a.preview(target)!,p=>api.confirmApprovedPaidActiveStarCut(host,p))).ok).toBe(false);
  db.fail(false);
  expect(await api.readChapterCastlePair()).toEqual(before);
  const batch=await Promise.all([a,b].map(x=>x.confirm(x.preview(target)!,p=>api.confirmApprovedPaidActiveStarCut(host,p))));
  expect(batch.filter(x=>x.ok)).toHaveLength(1);
  db.reopen();
  const after=await api.readChapterCastlePair(),out=after[host].current!;
  expect(after.campaign).toEqual({...settled,revision:before.campaign.revision+1});
  for(const other of ["continuation","cavern","garden","castle"] as const)if(other!==host)expect(after[other]).toEqual(before[other]);
  expect({...after[host],current:r}).toEqual(before[host]);
  expect(out.stats).toEqual(r.stats);
  expect(out.player.cooldowns).toEqual(r.player.cooldowns);
  expect(out.player.xp).toBe(r.player.xp);
  expect(out.revival).toEqual(r.revival);
  expect(out.journey!.gold).toBe(r.journey!.gold);expect(out.rng).toBe(r.rng);expect(out.recordId).toBe(r.recordId);
  expect(out.player.upgrades[target]).toBeUndefined();
  expect(out.deck!.pending).toEqual(r.deck!.pending);
  expect(await api.readChapterSharedWallet()).toEqual({...balance,revision:after.campaign.revision});
  await expect(save(after.campaign.revision,r)).rejects.toThrow();
  if(host==="garden"){
    const second=new World(clone(out));
    expect(second.s.choices).toEqual(r.choices.slice(1));expect(second.choose(second.s.choices[0])).toBe(true);
    expect((await save(after.campaign.revision,second.s))[host].current!.player.upgrades[target]).toBeUndefined();
  }else expect(out.phase).toBe("playing");
  receipt("active-paid-star-cut",{host,id:out.recordId,paid:pay[host].standard,revision:after.campaign.revision,mode:out.chapterRoundMode,
   outcome:out.phase,retained:r.choices.slice(1),shared:await api.readChapterSharedWallet()});
  db.reopen();
 });
}

it("obtains an actual natural component and rare cut from the original positive picker",async()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 const {db,base,w}=await freshDb(4027);
 const all=eligibleForest(w.s,"positive");
 expect(all.filter(x=>x.category==="mastery-part")).toHaveLength(10);
 expect(all.some(x=>x.id==="star_cut")).toBe(false);
 expect(all.some(x=>x.category==="mastery-result")).toBe(false);
 expect(eligibleForest(w.s,"negative").some(x=>x.id==="star_cut"||x.category==="mastery-part")).toBe(false);
 expect(addForestNegative(w.s,"fragile")).toBe(true);
 expect(eligibleForest(w.s,"positive").find(x=>x.id==="star_cut")?.rarity).toBe("rare");
 let held="",star=-1;
 for(let i=0;i<200;i++){
   openDraw(w);
   star=w.s.choices.indexOf("star_cut");
   if(held&&star>=0)break;
   const part=w.s.choices.find(x=>FOREST_CARDS.get(x)?.category==="mastery-part");
   if(part){expect(w.choose(part)).toBe(true);held=part;}
   else {const card=w.s.choices.find(x=>x!=="star_cut")!;expect(w.choose(card)).toBe(true);}
 }
 expect(held).not.toBe("");expect(star).toBeGreaterThanOrEqual(0);
 expect(w.s.player.upgrades[held]).toBe(1);
 expect(w.choose("star_cut")).toBe(false);
 const frame=await updateChapterSlot(base.revision,{kind:"save",run:w.s},lane);
 const arm=beginApprovedForestStarCut(frame.current!,frame.revision,star,x=>x.originalOption==="star_cut")!;
 expect(arm).toBeDefined();
 expect(beginApprovedForestStarCut(frame.current!,frame.revision,(star+1)%3,()=>true)).toBeUndefined();
 expect((await arm.confirm(arm.preview("fragile")!,confirmApprovedChapterStarCut)).ok).toBe(true);
 db.reopen();const out=(await readChapterSlot(lane)).current!;
 expect(out.player.upgrades.fragile).toBeUndefined();expect(out.player.upgrades[held]).toBe(1);
 expect(out.player.upgrades.star_cut).toBeUndefined();
 expect(db.opens).toEqual(["roguelab-mastery-natural-qa-v1","roguelab-mastery-natural-qa-v1"]);
 db.reopen();
});

it("offers both mastery series to all 20 genuine standard identities, but no completed result",()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 const progress=readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((map,i)=>({
   id:id(8050+i),chapter:map,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.26
 }))});
 for(const chapter of PRIVATE_CHAPTERS)for(const hero of PRIVATE_CHAPTER_HEROES){
   const started=nextChapterSlot({...emptyChapterSlot(),progress},0,{...start(4050,hero),chapter},lane);
   const run=started.current!;
   expect(run.chapterCardPool!==undefined).toBe(chapter==="forest"&&(hero==="ranger"||hero==="warrior"));
   expect(eligibleForest(run,"positive").filter(x=>x.category==="mastery-part")).toHaveLength(10);
   expect(eligibleForest(run,"positive").some(x=>x.category==="mastery-result"||x.id==="star_cut")).toBe(false);
 }
});

for(const side of ["warrior","mage"] as const)it("collects a whole "+side+" from genuine reward draws before shop-free synthesis and removal",async()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 let {db,base,w}=await freshDb(side==="warrior"?731:759,side==="warrior"?"forest-meilu":"forest-feiye");
 const wanted=MASTERY[side].parts,other=MASTERY[side==="warrior"?"mage":"warrior"].parts;
 let turns=0;
 while((wanted.some(id=>w.s.player.upgrades[id]!==1)||other.some(id=>w.s.player.upgrades[id]===1))&&turns++<240){
   openDraw(w);
   const opposite=other.find(id=>w.s.player.upgrades[id]===1),star=w.s.choices.indexOf("star_cut");
   if(opposite&&star>=0){
     base=await updateChapterSlot(base.revision,{kind:"save",run:w.s},lane);
     const flow=isolatedApproval(base,star)!;
     const cut=await flow.confirm(flow.preview(opposite)!,confirmApprovedChapterStarCut);
     expect(cut.ok).toBe(true);if(!cut.ok)throw Error("could not remove opposite component");
     base=cut.saved;w=new World(clone(base.current!));continue;
   }
   const idx=w.s.choices.find(id=>wanted.includes(id))??w.s.choices.find(id=>!id.startsWith("mastery_")&&id!=="star_cut")??w.s.choices.find(id=>id!=="star_cut");
   expect(idx).toBeDefined();expect(w.choose(idx!)).toBe(true);
 }
 expect(wanted.every(id=>w.s.player.upgrades[id]===1)).toBe(true);
 expect(other.every(id=>w.s.player.upgrades[id]!==1)).toBe(true);
 const frame=await updateChapterSlot(base.revision,{kind:"save",run:w.s},lane);
 const paid=await confirmPrivateMastery(frame.revision,w.s.recordId!,side);
 expect(paid.current!.player.upgrades[MASTERY[side].result]).toBe(1);
 expect(paid.current!.journey!.gold).toBe(frame.current!.journey!.gold);
 expect(eligibleForest(paid.current!,"positive").some(x=>x.category.startsWith("mastery"))).toBe(false);
 db.reopen();const restored=await readChapterSlot(lane);
 const removed=await confirmPrivateMastery(restored.revision,w.s.recordId!,"remove");
 expect(wanted.every(id=>removed.current!.player.upgrades[id]===undefined)).toBe(true);
 expect(eligibleForest(removed.current!,"positive").filter(x=>x.category==="mastery-part")).toHaveLength(10);
 receipt("natural-mastery-held",{side,role:w.s.character,turns,marker:w.s.chapterCardPool??null});db.reopen();
});


describe("private derived cuts only change future gameplay",()=>{
 const cases=[["forest","silence","cooldown"],["cavern","silence","cooldown"],
  ["garden","experience","experience"],["castle","reduction","reduction"],
  ["forest","haste","cooldown"],["cavern","speed","speed"],["garden","critical","critChance"],
  ["castle","crit_damage","critDamage"],["forest","weapon_frequency","frequency"],["garden","perplexity","experience"]] as const;
 for(const [chapter,target,stat] of cases)it("natural offer preserves "+chapter+" history while cutting "+target,async()=>{
  vi.stubEnv("MODE","chapter-mastery-natural-qa");
  const db=memoryIdb();
  db.data.set(CHAPTER_FOREST_KEY,emptyForestLedger());
  db.data.set("campaign",{...emptyChapterSlot(),progress:readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((map,i)=>({
   id:id(8800+i),chapter:map,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.26
  }))})});
  const base=await updateChapterSlot(0,{...start(4027),chapter},lane);
  const w=new World(clone(base.current!)),s=w.s,p=s.player;
  const aim={x:p.x+500,y:p.y},input={x:0,y:0,aim};
  quiet(s);w.cast(0,aim);
  expect(p.cooldowns[0]).toBeGreaterThan(0);
  if(target==="silence"||target==="perplexity"){for(let i=0;i<2;i++)expect(addForestNegative(s,target)).toBe(true);}
  else expect(receiveForgeLayers(s,target,target==="reduction"?8:target==="critical"?10:3)).toBe(true);
  addExperienceGem(s,{x:p.x,y:p.y},1);w.step(tick,input);
  expect(p.xp).toBeGreaterThan(0);
  let slot=-1;
  for(let i=0;i<180;i++){
   openDraw(w);slot=s.choices.indexOf("star_cut");
   if(slot>=0)break;
   // Use the original draw/defer methods, never fabricate the Star Cut option.
   expect(w.choose(s.choices[0])).toBe(true);
  }
  expect(slot).toBeGreaterThanOrEqual(0);
  const saved=await updateChapterSlot(base.revision,{kind:"save",run:s},lane),before=saved.current!;
  const current=()=>beginApprovedForestStarCut(before,saved.revision,slot,d=>d.originalOption==="star_cut")!;
  const flow=current(),other=current(),preview=flow.preview(target)!;
  if(target==="haste"||target==="perplexity")expect(preview.after[stat]).toBeGreaterThan(preview.before[stat]);
  else expect(preview.after[stat]).toBeLessThan(preview.before[stat]);
  if(target==="reduction")expect(preview.after.allDamage).toBeLessThan(preview.before.allDamage);
  expect(flow.cancel(preview)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
  const r=await flow.confirm(flow.preview(target)!,confirmApprovedChapterStarCut);
  expect(r.ok).toBe(true);
  expect((await other.confirm(other.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(false);
  db.reopen();const after=(await readChapterSlot(lane)).current!;
  postInvariant(before,after);expect(after.player.upgrades[target]).toBeUndefined();
  for(const k of ["stats","revival","enemies","bullets","gems"] as const)expect(after[k]).toEqual(before[k]);
  expect(after.player.cooldowns).toEqual(before.player.cooldowns);
  expect(after.player.shield).toBe(before.player.shield);
  expect(after.player.weaponTimers).toEqual(before.player.weaponTimers);
  const a=new World(clone(before)),b=new World(clone(after));closeForestDrawWithoutRoll(a.s);
  const measures=[a,b].map(x=>{
   if(target==="speed"){
    x.s.rocks=[];const p=x.s.player,at=p.x;
    x.step(tick,{...input,x:1});
    const movement=p.x-at;
    // Isolate a new dash after identical walk since neither branch has dashed.
    x.step(tick,{...input,x:1,dash:true});
    return [movement,p.dashCd];
   }
   if(target==="weapon_frequency"){
    x.s.rocks=[];
    const p=x.s.player, e=spawn(x,"crawler",{x:p.x+80,y:p.y})!;
    e.freeze=10;p.weaponTimers.bow=0;
    x.step(tick,input);return [p.weaponTimers.bow];
   }
   if(target==="critical"||target==="crit_damage"){
    const p=x.s.player,e=spawn(x,"crawler",{x:p.x+80,y:p.y})!;
    e.hp=e.maxHp=100000;
    // Compare hit-time behavior without overriding RNG: pick a naturally
    // reachable stream position with the wanted crit roll in both clones.
    const aimRoll=target==="critical"?(r:number)=>r>.3:(r:number)=>r<.08;
    let count=0;
    const probe=clone(x.s);
    while(!aimRoll(random(probe))&&count++<200)random(x.s);
    expect(count).toBeLessThan(200);
    const prior=x.s.rng;
    x.damage(e,100,"bow",true,{x:p.x,y:p.y},{kind:"hit",damageType:"attack",credit:"trial"});
    return [100000-e.hp,prior,x.s.rng];
   }
   if(target==="silence"||target==="haste"){
    let waited=0;
    while(x.s.player.cooldowns[0]>0&&waited++<1000)x.step(tick,input);
    x.cast(0,aim);return [waited,x.s.player.cooldowns[0]];
   }
   if(target==="reduction"){
    for(let i=0;i<120&&x.s.player.invincible>0;i++)x.step(tick,input);
    expect(x.s.player.invincible).toBe(0);expect(x.s.phase).toBe("playing");
    const p=x.s.player,hp=p.hp,shield=p.shield;x.hurt(40);return [hp-p.hp+shield-p.shield];
   }
   const xp=x.s.player.xp;
   addExperienceGem(x.s,{x:x.s.player.x,y:x.s.player.y},1);x.step(tick,input);
   return [x.s.player.xp-xp];
  });
  if(target==="silence"){expect(measures[0][0]).toBe(measures[1][0]);expect(measures[0][1]/measures[1][1]).toBeCloseTo(1.2,8);}
  else if(target==="reduction"){expect(measures[0][0]).toBeGreaterThan(0);expect(measures[1][0]).toBeGreaterThan(measures[0][0]);}
  else if(target==="experience")expect(measures[0][0]-measures[1][0]).toBeCloseTo(.48,8);
  else if(target==="perplexity")expect(measures[1][0]/measures[0][0]).toBeCloseTo(1+.08*preview.target.layers,8);
  else if(target==="haste"){expect(measures[0][0]).toBe(measures[1][0]);expect(measures[1][1]/measures[0][1]).toBeGreaterThan(1.2);}
  else if(target==="weapon_frequency"){expect(measures[0][0]).toBeGreaterThan(0);expect(measures[1][0]).toBeGreaterThan(measures[0][0]);}
  else if(target==="speed"){expect(measures[1][0]).toBeGreaterThan(0);expect(measures[0][0]).toBeGreaterThan(measures[1][0]);expect(measures[0][1]).toBeGreaterThan(0);expect(measures[1][1]).toBeGreaterThan(measures[0][1]);}
  else {expect(measures[0][0]).toBeGreaterThan(measures[1][0]);expect(measures[0].slice(1)).toEqual(measures[1].slice(1));}
  receipt("future-only-natural-CAS",{chapter,target,quoted:[preview.before[stat],preview.after[stat]],measures});
  db.reopen();
 });
});

it("generates the exact unresolved held-card inventory from the data and runtime gate",()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 const before=new Set(lifecycleCutIds.filter(id=>["retire-contact-ledger","finish-reflection","keep-earned-draw","reconcile-health-cap","unowned-shield-zero"].includes(lifecycleCutKind(id)??"")||id==="duet"));
 const groups:Record<string,readonly string[]>={
  "health-shield":["vitality","wither","life_harvest","life_overflow","life_barrier","one_life","strong_body","glass_cannon","heavy_armor","hard_shield","immortal"],
  "revival":["soul_return","death_refusal"],
  "future-hit-condition":["boss_damage","bully","elite_hunter","last_stars","final_verdict","close_combat","grit","low_hp_fury","unhurt","boss_dominion","collector","steady_fight","lone_army","light_kit","emergency_exit","dual_arms","fully_armed","controlled_prey"],
  "active-cast-timing":["storm_freq","echo_q","mana_return","ultimate_hunter","extreme_focus","final_overture","taboo_chant","barrage","triple_beat","annihilation"],
  "active-movement-effects":["long_dash","shadowstep","perfect_dodge","star_dash","after_e","dodge_response","distant_pickup","starlight_pull"],
  "owner-trigger-or-target-ledger":["critical_ripple","reflection","blood_hunt","blood_opportunity","focus_stars","silver_lining","after_battle_rest","debuff_resistance","talisman","starfall"],
  "draw-economy-next-event":["duet","golden_rule","lucky_forge","fate_favor","midas","lucky_merchant","delayed_gratification","fate_exchange","windfall","loot_bonus","economy_wave"],
 };
 const heldNoEffects=(id:string)=>Object.entries(groups).filter(([,ids])=>ids.includes(id)).map(([k])=>k);
 expect(Object.values(groups).flat()).toHaveLength(new Set(Object.values(groups).flat()).size);
 const rows=[...FOREST_CARDS.values()].map(c=>{
  const {id,category}=c, reason=starCutDeferred(id);
  let disposition:string, gate="";
  if(category==="instant"||id==="windfall")disposition="not-a-held-layer";
  else if(category==="mastery-result"){disposition="separate-mastery-removal";gate="safe ground / valid movement state, no arbitrary draw removal";}
  else if(!reason){
   disposition="cut";
   if(id==="attack_radius")gate="Ranger only; other roles still pending";
   if(id==="soul_return")gate="Ranger/Warrior only under original timeline support; no pending revival";
   if(id==="life_overflow"||id==="one_life")gate="existing Forest life-card edition and exact owned balance only";
   if(c.universal||id==="rack_expansion")gate="real equipment/ownership and explicit rack selection";
   if(category==="mastery-part")gate="owned component, private mastery only";
  }
  else if(!implementedForestCard(id))disposition="not-from-live-pickers";
  else{
   const ownership=heldNoEffects(id);expect(ownership,id).toHaveLength(1);
   disposition="pending:"+ownership[0];
  }
  return {id,name:c.name,category,disposition,gate};
 });
 expect(rows).toHaveLength(FOREST_CARDS.size);
 for(const id of before)expect(rows.find(r=>r.id===id)?.disposition).toBe("cut");
 const tally=(r:typeof rows)=>Object.fromEntries([...new Set(r.map(x=>x.disposition))].map(k=>[k,r.filter(x=>x.disposition===k).length]));
 const heldPending=rows.filter(r=>r.disposition.startsWith("pending:"));
 const roleRestricted=rows.filter(r=>(r.id==="attack_radius"||r.id==="soul_return")&&r.disposition==="cut");
 expect(heldPending).toHaveLength(0);
 console.log("STAR_CUT_CENSUS",JSON.stringify({total:rows.length,counts:tally(rows),
  regularHeldPending:{before:heldPending.length+before.size,after:heldPending.length,newlyCut:before.size},
  roleRestrictions:roleRestricted,rows}));
});


describe("revival cuts affect only the next death",()=>{
 const advance=(w:World,p:Run["phase"])=>{
  for(let i=0;i<70&&w.s.phase===p;i++)w.advancePresentation(.10);
  return w.s.phase;
 };
 for(const target of ["soul_return","death_refusal"] as const)it("preserves paid first-revival and first boss reward; changes next real death after cutting "+target,async()=>{
  vi.stubEnv("MODE","chapter-mastery-natural-qa");
  const db=memoryIdb();
  const probe=fixture(1,"warrior").w.s;
  let seed=0;
  for(let i=1;i<100&&!seed;i++){
   const tryRun=fixture(i,"warrior").w.s;expect(grantForestCard(tryRun,"death_refusal","positive")).toBe(true);
   if(!forestDeathRefusesSpark(tryRun,1)&&forestDeathRefusesSpark(tryRun,2))seed=i;
  }
  expect(seed).toBeGreaterThan(0);expect(probe.player.upgrades.death_refusal).toBeUndefined();
  const base=await updateChapterSlot(0,start(seed,"warrior"),lane),w=new World(clone(base.current!)),s=w.s;
  for(const id of ["soul_return","death_refusal"])expect(grantForestCard(s,id,"positive")).toBe(true);
  // R&D setup jumps to W5 only; use the real Warden, death, boss mask, spark/coins/deck rewards.
  s.wave=newWave(5,s.time);director(w,tick);
  const boss=s.enemies.find(e=>e.bossOrdinal===1)!;expect(boss.kind).toBe("warden");
  w.damage(boss,1e8,"qa-real-first-warden",false,{x:s.player.x,y:s.player.y},{kind:"hit",damageType:"skill"});
  quiet(s);const aim={x:s.player.x+500,y:s.player.y},idle={x:0,y:0,aim};
  w.step(tick,idle);
  while(s.phase==="upgrade"){const choice=s.choices.find(id=>id!=="star_cut"&&id!=="one_life"&&id!=="immortal"&&id!=="life_overflow");expect(w.choose(choice!)).toBe(true);}
  expect(s.revival).toMatchObject({rewardedBoss:1,remaining:1,earned:1,used:0});
  expect(s.journey!.bossMask).toBe(1);expect(s.journey!.gold).toBeGreaterThan(0);
  expect(w.cast(0,aim)).toBe(true);s.player.invincible=0;w.hurt(1e8);
  expect(advance(w,"dying")).toBe("revive");expect(w.revive()).toBe(true);
  expect(advance(w,"reviving")).toBe("playing");expect(s.player.hp).toBe(s.player.maxHp);
  expect(s.player.cooldowns[0]).toBe(0);
  expect(s.revival).toMatchObject({rewardedBoss:1,remaining:0,earned:1,used:1,deaths:1});
  expect(w.cast(0,aim)).toBe(true);
  let slot=-1;
  for(let i=0;i<100;i++){
   openDraw(w);slot=s.choices.indexOf("star_cut");if(slot>=0)break;
   const choice=s.choices.find(id=>id!=="one_life"&&id!=="immortal"&&id!=="life_overflow")!;
   expect(w.choose(choice)).toBe(true);
  }
  expect(slot).toBeGreaterThanOrEqual(0);
  const saved=await updateChapterSlot(base.revision,{kind:"save",run:s},lane),before=saved.current!;
  const cut=()=>beginApprovedForestStarCut(before,saved.revision,slot,()=>true)!;
  const a=cut(),b=cut(),q=a.preview(target)!;
  // A false active-upgrade overlay must not permit cutting even with the valid offer/ID.
  const pending=new World(clone(before));closeForestDrawWithoutRoll(pending.s);
  pending.s.player.invincible=0;pending.hurt(1e8);
  expect(pending.s.phase).toBe("dying");
  expect(pending.s.revival!.freeForDeath).toBe(2);
  expect(beginApprovedForestStarCut(pending.s,saved.revision,slot,()=>true)).toBeUndefined();
  const corrupt=clone(before);corrupt.revival!.freeForDeath=pending.s.revival!.freeForDeath;
  expect(beginApprovedForestStarCut(corrupt,saved.revision,slot,()=>true)).toBeUndefined();
  expect(()=>decodeChapterRun(corrupt,lane)).toThrow();
  expect((await a.confirm(q,confirmApprovedChapterStarCut)).ok).toBe(true);
  expect((await b.confirm(b.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(false);
  db.reopen();const after=(await readChapterSlot(lane)).current!;
  postInvariant(before,after);
  expect(after.stats).toEqual(before.stats);expect(after.revival).toEqual(before.revival);expect(after.player.cooldowns).toEqual(before.player.cooldowns);
  expect(after.journey!.bossMask).toBe(before.journey!.bossMask);
  const retained=new World(clone(before)),removed=new World(clone(after));closeForestDrawWithoutRoll(retained.s);
  const cd=after.player.cooldowns[0];expect(cd).toBeGreaterThan(0);
  for(const x of [retained,removed]){x.s.player.invincible=0;x.hurt(1e8);expect(x.s.revival!.deaths).toBe(2);}
  expect(advance(retained,"dying")).toBe("reviving");expect(advance(retained,"reviving")).toBe("playing");
  expect(retained.s.player.hp).toBe(retained.s.player.maxHp);expect(retained.s.player.cooldowns[0]).toBe(0);
  if(target==="death_refusal"){
   expect(removed.s.revival!.freeForDeath).toBeUndefined();expect(advance(removed,"dying")).toBe("dead");
  }else{
   expect(advance(removed,"dying")).toBe("reviving");expect(advance(removed,"reviving")).toBe("playing");
   expect(removed.s.player.hp).toBe(removed.s.player.maxHp*.5);expect(removed.s.player.cooldowns[0]).toBe(cd);
   expect(new World(decodeChapterRun(clone(removed.s),lane)).s.revival!.used).toBe(1);
  }
  expect(removed.s.revival).toEqual({...retained.s.revival,elapsed:target==="death_refusal"?REVIVAL_RULES.defeatDuration+REVIVAL_RULES.defeatHold:0});
  expect(removed.s.rng).toBe(retained.s.rng);
  receipt("revival-future-only",{target,seed,first:before.revival,second:[retained.s.phase,removed.s.phase],
   hp:[retained.s.player.hp,removed.s.player.hp],cooldown:[retained.s.player.cooldowns[0],removed.s.player.cooldowns[0]],coins:before.journey!.gold});
  db.reopen();
 });
});


describe("health-limit and owned shield cuts",()=>{
 for(const target of ["vitality","wither","life_overflow","one_life"] as const)it("only the correct current balance moves when cutting "+target,async()=>{
  vi.stubEnv("MODE","chapter-mastery-natural-qa");
  const {db,base,w}=await freshDb(25,"warrior"),s=w.s,p=s.player;
  const aim={x:p.x+500,y:p.y},idle={x:0,y:0,aim};
  quiet(s);
  expect(grantForestCard(s,"life_barrier","positive")).toBe(true);
  const mixed=p.hp*.2;waveBonus(s);expect(p.shield).toBeCloseTo(mixed);
  expect(w.cast(1,aim)).toBe(true);expect(forestCombat(s)?.guardRemaining).toBeGreaterThan(0);
  expect(grantForestCard(s,"life_overflow","positive")).toBe(true);
  if(target==="wither"){
   expect(grantForestCard(s,"strong_body","positive")).toBe(true);
   expect(addForestNegative(s,"wither")).toBe(true);
  }
  if(target==="vitality")expect(receiveForgeLayers(s,"vitality",3)).toBe(true);
  w.heal(1e4);
  if(target==="one_life"){expect(grantForestCard(s,"one_life","positive")).toBe(true);expect(p.hp).toBe(1);}
  let slot=-1;
  for(let i=0;i<120;i++){
   openDraw(w);slot=s.choices.indexOf("star_cut");if(slot>=0)break;
   const choice=s.choices.find(id=>FOREST_CARDS.get(id)?.category==="mastery-part"||
     ["healthy_power","healthy_regen","spell_crit","loot_bonus","grit","boss_damage","close_combat","collector","bully","elite_hunter","final_verdict","last_stars","unhurt","controlled_prey"].includes(id));
   if(!choice)closeForestDrawWithoutRoll(s);else expect(w.choose(choice)).toBe(true);
  }
  expect(slot).toBeGreaterThanOrEqual(0);
  const saved=await updateChapterSlot(base.revision,{kind:"save",run:s},lane),before=saved.current!;
  const state=forestGrowth(before)!;
  const flow=beginApprovedForestStarCut(before,saved.revision,slot,()=>true)!;
  expect(flow.preview("life_barrier")).toBeUndefined(); // credited scalar still has no ownership
  expect(starCutDeferred("life_barrier",before)).toBe("in-flight");
  if(target==="one_life"||target==="life_overflow"){
   const forged=clone(before);forged.player.shield=0;
   expect(beginApprovedForestStarCut(forged,saved.revision,slot,()=>true)?.preview(target)).toBeUndefined();
   expect(()=>decodeChapterRun(forged,lane)).toThrow();
  }
  const q=flow.preview(target)!;expect(q.before.hp).toBe(before.player.hp);
  expect(flow.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
  expect((await flow.confirm(flow.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(true);
  db.reopen();const after=(await readChapterSlot(lane)).current!,g=forestGrowth(after)!;
  expect(after.player.upgrades[target]).toBeUndefined();
  expect(after.player.upgrades.life_barrier).toBe(1);
  for(const key of ["stats","revival","bullets","rng","enemies","time","gems","nextId","forestedCombat"] as const)expect(after[key]).toEqual(before[key]);
  expect(after.journey!.gold).toBe(before.journey!.gold);
  expect(after.player.cooldowns).toEqual(before.player.cooldowns);
  const shield=forestCombat(after)!.guardRemaining;
  expect(shield).toBeGreaterThan(0);
  const segregated=(g.overflowShield??0)+(g.oneLifeShield?.balance??0)+shield+mixed;
  expect(after.player.shield).toBeCloseTo(segregated,7);
  if(target==="wither"){
   expect(after.player.maxHp).toBeGreaterThan(before.player.maxHp);
   expect(after.player.hp).toBe(before.player.hp);
   expect(g.overflowShield).toBe(state.overflowShield);
  }else if(target==="vitality"){
   expect(after.player.maxHp+120).toBeCloseTo(before.player.maxHp);
   expect(after.player.hp).toBe(Math.min(before.player.hp,after.player.maxHp));
   expect(g.overflowShield).toBe(after.player.maxHp);
  }else if(target==="life_overflow"){
   expect(after.player.shield).toBeCloseTo(before.player.shield-state.overflowShield!,8);
   expect(g.overflowShield).toBeUndefined();
   const loaded=new World(clone(after));loaded.heal(1e4);
   expect(loaded.s.player.shield).toBe(after.player.shield);
  }else{
   expect(after.player.shield).toBeCloseTo(before.player.shield-state.oneLifeShield!.balance,8);
   expect(g.oneLifeShield).toBeUndefined();
   expect(g.overflowShield).toBe(state.overflowShield);
   expect(after.player.hp).toBe(1);expect(after.player.maxHp).toBeGreaterThan(1);
   const loaded=new World(clone(after));loaded.heal(2);
   expect(loaded.s.player.hp).toBe(3);
   expect(loaded.s.player.shield).toBe(after.player.shield);
  }
  receipt("health-owned-cut",{target,hp:[before.player.hp,after.player.hp],max:[before.player.maxHp,after.player.maxHp],
   totalShield:[before.player.shield,after.player.shield],keptGuard:shield,keptMixed:mixed,noRetrospectiveStats:true});
  db.reopen();
 });
});


describe("shared future-passive policies exercise actual consumers",()=>{
 const ids=Object.entries(FUTURE_CUT_GROUPS).flatMap(([kind,ids])=>ids.map(id=>[kind,id] as const));
 for(const [kind,target] of ids)it("cuts "+target+" through one "+kind+" policy without reversing settled events",async()=>{
  vi.stubEnv("MODE","chapter-mastery-qa");
  const {db,base,w}=await freshDb(127,"warrior"),s=w.s,p=s.player;
  try {
  quiet(s);s.rocks=[];
  const aim={x:p.x+450,y:p.y},idle={x:0,y:0,aim};
  const wound=()=>{p.invincible=0;w.hurt(p.hp*.85/(1-w.forestNumbers().reduction));};
  if(["grit","emergency_exit","low_hp_fury","life_harvest","after_battle_rest","after_e","strong_body"].includes(target))wound();
  if(target==="unhurt"||target==="steady_fight"){
   for(let i=0;i<330;i++)w.step(tick,idle);
  }
  if(target==="dual_arms"||target==="fully_armed"){
   for(const id of ["universal_orbital_satellite","universal_smite","universal_iron_hammer"])expect(grantForestCard(s,id,"positive")).toBe(true);
  }
  if(target==="hard_shield")expect(w.cast(1,aim)).toBe(true);
  if(target==="boss_damage"||target==="final_verdict"){
   const cap=FOREST_CARDS.get(target)!.level;
   while(p.level<cap){addExperienceGem(s,{x:p.x,y:p.y},xpNeeded(p.level));w.step(tick,idle);if(s.phase==="upgrade")expect(w.choose(s.choices[0])).toBe(true);}
   if(target==="boss_damage")expect(receiveForgeLayers(s,target)).toBe(true);
   else{
    expect(grantForestCard(s,"last_stars","positive")).toBe(true);
    expect(grantForestCard(s,target,"positive")).toBe(true);
   }
  }else expect(grantForestCard(s,target,"positive")).toBe(true);
  // Legitimate acquisition receipts in the current frame. Before the later CAS,
  // some cases have already benefited from the same card once.
  if(["economy_wave","after_battle_rest"].includes(target))waveBonus(s);
  if(target==="golden_rule"||target==="lucky_forge"||target==="lucky_merchant")addForestGold(s,625);
  if(target==="fate_favor"||target==="silver_lining")expect(addForestNegative(s,"perplexity")).toBe(true);
  if(target==="after_e"){
   expect(w.cast(1,aim)).toBe(true);
   while(p.cooldowns[1]>0)w.step(tick,idle);
   wound();
  }
  if(target==="strong_body")expect(receiveForgeLayers(s,"vitality")).toBe(true);
  if(target==="collector")expect(grantForestCard(s,"spell_crit","positive")).toBe(true);
  if(target==="midas"){addExperienceGem(s,{x:p.x,y:p.y},xpNeeded(p.level));w.step(tick,idle);}
  if(target==="debuff_resistance"||target==="talisman")addBuff(s,"slow",4,"enemy");
  if(target==="boss_dominion"){const e=spawn(w,"warden",{x:p.x+750,y:p.y})!;e.freeze=5;}
  // Existing materialized loot: removal must not delete or recolor it.
  addExperienceGem(s,{x:p.x+700,y:p.y},3);
  if(target==="distant_pickup"){
   const moving=new World(clone(s));moving.step(tick,{...idle,x:1,dash:true});
   expect(moving.s.player.dash).toBeGreaterThan(0);
   expect(starCutDeferred(target,moving.s)).toBe("in-flight");
  }
  const saved=await makeActive(w,base),before=saved.current!,flow=isolatedApproval(saved)!;
  const q=flow.preview(target)!;expect(q.target.policy).toBe(kind);
  if(target==="final_verdict"){
   expect(flow.targets().some(x=>x.id==="last_stars")).toBe(false);
   expect(before.player.upgrades.last_stars).toBe(1);
  }
  expect(flow.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
  expect((await flow.confirm(flow.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(true);
  db.reopen();const after=(await readChapterSlot(lane)).current!;
  postInvariant(before,after);
  expect(after.player.upgrades[target]).toBeUndefined();
  expect(after.player.cooldowns).toEqual(before.player.cooldowns);
  for(const key of ["gems","enemies","bullets","environment","revival","stats","rng","forestedCombat"] as const)expect(after[key]).toEqual(before[key]);
  const { [target]:held,...others}=before.player.upgrades;expect(held).toBe(1);expect(after.player.upgrades).toEqual(others);
  if(target==="talisman"){
   expect(forestGrowth(after)?.talismanNextAt).toBeUndefined();
   expect(forestGrowth(before)?.talismanNextAt).toBeGreaterThan(before.time);
  }
  const left=new World(clone(before)),right=new World(clone(after));closeForestDrawWithoutRoll(left.s);
  const actual=(x:World)=>{
   const s=x.s,p=s.player,n=x.forestNumbers(), hp=p.hp,gold=s.journey!.gold;
   switch(target){
    case "golden_rule":return n.power;
    case "grit":return n.regen;
    case "light_kit":case "emergency_exit":return n.speed;
    case "hard_shield":{
     p.invincible=0;const sum=p.hp+p.shield;x.hurt(40);return sum-(p.hp+p.shield);
    }
    case "immortal":p.invincible=0;x.hurt(p.maxHp*.45/(1-n.reduction));return hp-p.hp;
    case "unhurt":case "boss_dominion":case "collector":case "steady_fight":
    case "lone_army":case "dual_arms":case "fully_armed":return n.allDamage;
    case "after_e":expect(x.cast(1,aim)).toBe(true);return p.hp-hp;
    case "strong_body":expect(receiveForgeLayers(s,"vitality")).toBe(true);return p.hp-hp;
    case "after_battle_rest":waveBonus(s);return p.hp-hp;
    case "economy_wave":waveBonus(s);return s.journey!.gold-gold;
    case "midas":addExperienceGem(s,{x:p.x,y:p.y},xpNeeded(p.level)-p.xp);x.step(tick,idle);return s.journey!.gold-gold;
    case "silver_lining":addForestNegative(s,"barren");return s.journey!.gold-gold;
    case "fate_favor":{
     const layers=()=>Object.entries(p.upgrades).reduce((n,[id,v])=>n+(FOREST_CARDS.get(id)?.category==="forge"?v:0),0),old=layers();
     addForestNegative(s,"barren");return layers()-old;
    }
    case "lucky_forge":case "lucky_merchant":{
     rollForestBody(s);const item=s.journey!.offers[0],old=p.upgrades[item.id]||0;
     // Hold offer and funds fixed; advance the real RNG to a deterministic qualifying next draw.
     const probe=clone(s);let tries=0;while(random(probe)>=.14&&tries++<200)random(s);
     expect(tries).toBeLessThan(200);const fee=price(s);
     expect(forge(s,0)).toBe(true);
     return target==="lucky_forge"?(p.upgrades[item.id]||0)-old:s.journey!.gold-gold+fee;
    }
    case "debuff_resistance":{
     addBuff(s,"weak",5,"enemy");return s.environment!.buffs.find(b=>b.kind==="weak")!.life;
    }
    case "talisman":{
     // Isolate same next scheduler boundary to avoid making claims about 30s of live combat.
     s.time=forestGrowth(before)!.talismanNextAt!;
     const fired=tickForestTalisman(s);return Number(fired&&!s.environment!.buffs.some(b=>b.kind==="slow"));
    }
    case "distant_pickup":{
     const at=p.x+240;addExperienceGem(s,{x:at,y:p.y},1);x.step(tick,{...idle,x:1,dash:true});
     expect(p.dash).toBeGreaterThan(0);return at-s.gems.find(g=>g.value===1)!.x;
    }
    case "loot_bonus":case "life_harvest":{
     const e=spawn(x,"crawler",{x:p.x+105,y:p.y},target==="loot_bonus")!;
     x.damage(e,1e6,"qa-paid-hit",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});
     x.step(tick,idle);
     return target==="loot_bonus"?s.journey!.gold-gold:p.hp-hp;
    }
    default:{
     const e=spawn(x,target==="boss_damage"?"warden":"crawler",{x:p.x+80,y:p.y},target==="elite_hunter")!;
     if(target==="last_stars"||target==="final_verdict")e.hp=e.maxHp*.2;
     if(target==="controlled_prey")e.slow=1;
     const before=e.hp,amount=Math.min(12,before/20);
     x.damage(e,amount,"qa-contact",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});
     return before-e.hp;
    }
   }
  };
  const a=actual(left),b=actual(right);
  if(["hard_shield","immortal","debuff_resistance"].includes(target))expect(b,target).toBeGreaterThan(a);
  else expect(a,target).toBeGreaterThan(b);
  if(target==="lucky_merchant")expect(b).toBe(0);
  if(target==="fate_favor")expect([a,b]).toEqual([1,0]);
  receipt("shared-future-cut",{kind,target,next:[a,b]});
  }finally{db.reopen();}
 });
 it("counts windfall as a settled reward, not an owned cut failure",()=>{
  vi.stubEnv("MODE","chapter-mastery-natural-qa");
  const w=fixture(28).w,before=w.s.journey!.gold;
  expect(grantForestCard(w.s,"windfall","positive")).toBe(true);
  expect(grantForestCard(w.s,"windfall","positive")).toBe(true);
  expect(w.s.journey!.gold-before).toBe(600);expect(w.s.player.upgrades.windfall).toBeUndefined();
  expect(starCutDeferred("windfall",w.s)).toBe("instant");
 });
});


describe("lifecycle policies retire only their own counters and wait for vested actions",()=>{
 for(const target of lifecycleCutIds.filter(id=>!["duet","blood_hunt","blood_opportunity","focus_stars","reflection","delayed_gratification","fate_exchange","heavy_armor","glass_cannon","life_barrier"].includes(id)))it("releases "+target+" after its actual safe boundary",async()=>{
  vi.stubEnv("MODE","chapter-mastery-qa");
  const {db,base,w}=await freshDb(target==="echo_q"?12:71,target==="annihilation"?"ranger":"warrior");
  try {
   const s=w.s,p=s.player,aim={x:p.x+400,y:p.y},idle={x:0,y:0,aim};
   quiet(s);
   const ticks=(n:number)=>{for(let i=0;i<n;i++)w.step(tick,idle);};
   const finish=(pred:()=>boolean)=>{for(let i=0;i<500&&pred();i++)ticks(1);expect(pred(),target).toBe(false);};
   const action=(x:World)=>settleForestOrdinaryAttack(x.s,{kind:"attack",attackId:x.s.nextId++});
   expect(grantForestCard(s,target,"positive")).toBe(true);
   if(target==="mana_return"||target==="echo_q"||target==="final_overture"||target==="ultimate_hunter"){
    expect(grantForestCard(s,target==="echo_q"?"mana_return":"echo_q","positive")).toBe(true);
    if(target==="ultimate_hunter"){
     s.wave=newWave(5,s.time);director(w,tick);
     const boss=s.enemies.find(e=>e.bossOrdinal===1)!;expect(boss.kind).toBe("warden");
     w.damage(boss,1e6,"qa-w5-actual-boss",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});
     quiet(s);ticks(1);
     while(s.phase==="upgrade"){const card=s.choices.find(id=>!["taboo_chant","echo_q","mana_return","ultimate_hunter"].includes(id));expect(w.choose(card!)).toBe(true);}
    }
    expect(w.cast(0,aim)).toBe(true);
    if(target==="mana_return"){
     expect(w.cast(1,aim)).toBe(true);
     for(let j=0;j<9;j++){
      const e=spawn(w,"crawler",{x:p.x+120,y:p.y})!;
      w.damage(e,1e6,"qa-kill",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});ticks(1);
     }
     expect(forestGrowth(s)?.cooldownCards?.manaKills).toBe(9);
    }
   }
   if(target==="extreme_focus"){
    for(const i of [0,1,2])expect(w.cast(i,aim)).toBe(true);
    expect(p.cooldowns.every(x=>x>0)).toBe(true);
   }
   if(target==="barrage"||target==="triple_beat"){
    // Drive the ordinary-attack issuance transaction at fixed sequence IDs;
    // no forced fake receipt, and native World ticks drain the real window.
    expect(grantForestCard(s,target==="barrage"?"triple_beat":"barrage","positive")).toBe(true);
    for(let i=0;i<(target==="barrage"?20:2);i++)action(w);
    if(target==="barrage"){
     expect(lifecycleCutWait(s,target)).toBeTruthy();
     finish(()=>!!lifecycleCutWait(s,target));
    }
   }
   if(target==="taboo_chant"){
    expect(w.cast(2,aim)).toBe(true);expect(forestTabooStage(s)).toBe("first");
    expect(lifecycleCutWait(s,target)).toBeTruthy();
    finish(()=>forestTabooStage(s)==="first");
    expect(forestTabooStage(s)).toBe("ready");expect(lifecycleCutWait(s,target)).toBeTruthy();
    expect(w.cast(2,aim)).toBe(true);expect(forestTabooStage(s)).toBe("second");
    expect(lifecycleCutWait(s,target)).toBeTruthy();
    finish(()=>!!lifecycleCutWait(s,target));expect(p.cooldowns[2]).toBeGreaterThan(0);
   }
   if(target==="annihilation"){
    s.rocks=[];const e=spawn(w,"crawler",{x:p.x+300,y:p.y})!;e.freeze=60;e.hp=e.maxHp=1e4;
    p.weaponTimers.bow=0;ticks(1);
    expect(s.bullets.some(b=>forestProjectile(b)?.solo!==undefined)).toBe(true);
    expect(lifecycleCutWait(s,target)).toBeTruthy();
    p.weaponTimers.bow=500;
    finish(()=>!!lifecycleCutWait(s,target));
    expect(s.stats.damage).toBeGreaterThan(0);
   }
   if(lifecycleCutKind(target)==="finish-movement"){
    s.rocks=[];
    w.step(tick,{...idle,dash:true,x:1});
    expect(p.dash).toBeGreaterThan(0);expect(lifecycleCutWait(s,target)).toBeTruthy();
    if(target==="shadowstep")expect(forestDashStock(s)?.available).toBe(1);
    finish(()=>!!lifecycleCutWait(s,target));
   }
   const saved=await makeActive(w,base),before=saved.current!,a=isolatedApproval(saved)!,b=isolatedApproval(saved)!;
   const q=a.preview(target)!;expect(q.target.policy).toBe(lifecycleCutKind(target));
   expect(a.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
   expect((await a.confirm(a.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(true);
   expect((await b.confirm(b.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(false);
   db.reopen();const after=(await readChapterSlot(lane)).current!;
   postInvariant(before,after);
   expect(after.player.upgrades[target]).toBeUndefined();
   for(const key of ["cooldowns","weaponTimers","dash","dashCd","invincible","x","y"] as const)expect(after.player[key]).toEqual(before.player[key]);
   for(const key of ["gems","bullets","enemies","stats","revival","forestedCombat","environment"] as const)expect(after[key]).toEqual(before[key]);
   const ga=forestGrowth(before)!,gb=forestGrowth(after)!;
   expect(gb.qCasts).toBe(ga.qCasts);
   expect(gb.lastDash).toBe(ga.lastDash);
   const left=new World(clone(before)),right=new World(clone(after));closeForestDrawWithoutRoll(left.s);
   if(target==="triple_beat")expect([action(left).factor,action(right).factor]).toEqual([2,1]);
   if(target==="barrage"){
    for(const x of [left,right]){for(let i=0;i<20;i++)action(x);x.step(tick,idle);}
    expect(forestBarrageExtraElapsed(left.s,tick)).toBeGreaterThan(0);
    expect(forestBarrageExtraElapsed(right.s,tick)).toBe(0);
   }
   if(target==="ultimate_hunter")expect([forestRBaseCooldownScale(left.s),forestRBaseCooldownScale(right.s)]).toEqual([.92,1]);
   if(target==="extreme_focus"){
    tickForestCooldownCards(left.s,tick);tickForestCooldownCards(right.s,tick);
    expect(right.s.player.cooldowns[0]-left.s.player.cooldowns[0]).toBeCloseTo(tick,8);
   }
   if(target==="storm_freq"){
    expect(left.forestNumbers().attackDamageMultiplier).toBe(.60);expect(right.forestNumbers().attackDamageMultiplier).toBe(1);
    expect(right.forestNumbers().attackFrequencyMultiplier).toBeLessThan(left.forestNumbers().attackFrequencyMultiplier);
   }
   if(target==="mana_return"){
    for(const x of [left,right]){
     const e=spawn(x,"crawler",{x:p.x+125,y:p.y})!;
     x.damage(e,1e6,"qa-kill",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});x.step(tick,idle);
    }
    expect(right.s.player.cooldowns[1]-left.s.player.cooldowns[1]).toBeCloseTo(.5,7);
   }
   if(target==="echo_q"||target==="mana_return"||target==="ultimate_hunter"||target==="final_overture"){
    const key=({echo_q:"echoCasts",mana_return:"manaKills",ultimate_hunter:"hunterBosses",final_overture:"overtureCasts"} as const)[target];
    expect(ga.cooldownCards?.[key]).toBeDefined();expect(gb.cooldownCards?.[key]).toBeUndefined();
    const sibling=target==="echo_q"?"manaKills":"echoCasts";expect(gb.cooldownCards?.[sibling]).toBe(ga.cooldownCards?.[sibling]);
   }
   if(target==="dodge_response"||target==="long_dash"||target==="perfect_dodge"||target==="shadowstep"){
    for(const x of [left,right]){
     for(let i=0;i<190&&x.s.player.dashCd>0;i++)x.step(tick,idle);
     x.step(tick,{...idle,dash:true,x:1});
    }
    if(target==="shadowstep"){expect(forestDashStock(left.s)?.available).toBe(1);expect(forestDashStock(right.s)).toBeUndefined();expect(right.s.player.dashCd).toBeGreaterThan(0);}
    if(target==="perfect_dodge"){for(const x of [left,right])x.hurt(20);expect(left.s.player.dashCd).toBe(0);expect(right.s.player.dashCd).toBeGreaterThan(0);}
    if(target==="long_dash")expect(left.s.player.x-before.player.x).toBeGreaterThan(right.s.player.x-before.player.x);
    if(target==="dodge_response"){
     for(const x of [left,right])for(let i=0;i<13;i++)x.step(tick,idle);
     expect(forestDodgeAttackRate(left.s,1,3)).toBe(1.20);expect(forestDodgeAttackRate(right.s,1,3)).toBe(1);
    }
   }
   receipt("drained-lifecycle",{target,policy:lifecycleCutKind(target),samePosition:true,sameActiveCooldown:true});
  }finally{db.reopen();}
 });
});


describe("final held-card operations use actual outstanding ownership",()=>{
 for(const target of ["duet","reflection","blood_hunt","blood_opportunity","focus_stars",
   "delayed_gratification","fate_exchange","glass_cannon","heavy_armor","life_barrier"] as const)
 it("resolves "+target+" without invalidating an existing receipt or issuing a refund", async()=>{
  vi.stubEnv("MODE","chapter-mastery-qa");
  const seed=target==="duet"?Array.from({length:150},(_,i)=>i+1).find(i=>forestDuetRoll(i,1))!:
    target==="reflection"?Array.from({length:150},(_,i)=>i+1).find(i=>forestMirrorRoll(i,1))!:59;
  const {db,base,w}=await freshDb(seed,"ranger");
  try{
   const s=w.s,p=s.player,aim={x:p.x+500,y:p.y},input={x:0,y:0,aim};
   quiet(s);s.rocks=[];
   const advance=(n:number)=>{for(let i=0;i<n;i++)w.step(tick,input);};
   const wait=()=>{
    expect(lifecycleCutWait(s,target)).toBeTruthy();
    for(let i=0;i<600&&lifecycleCutWait(s,target);i++)advance(1);
    expect(lifecycleCutWait(s,target)).toBeUndefined();
   };
   const hit=(x:World,e:Enemy,amount:number,crit=false)=>
    x.damage(e,amount,"qa-owned-contact",crit,{x:x.s.player.x,y:x.s.player.y},{kind:"hit",damageType:"attack",attackId:x.s.nextId++});
   if(target==="blood_hunt"||target==="focus_stars"){
    while(p.level<5){
     addExperienceGem(s,{x:p.x,y:p.y},xpNeeded(p.level));w.step(tick,input);
     if(s.phase==="upgrade"){const plain=s.choices.find(x=>x!==target);expect(w.choose(plain!)).toBe(true);}
    }
    if(target==="blood_hunt")expect(receiveForgeLayers(s,"critical",10)).toBe(true);
   }
   if(target==="fate_exchange")addForestGold(s,400);
   expect(grantForestCard(s,target,"positive")).toBe(true);
   let victim=0;
   if(target==="duet"){
    const e=spawn(w,"crawler",{x:p.x+210,y:p.y})!;e.hp=e.maxHp=10000;e.freeze=12;victim=e.id;
    p.weaponTimers.bow=0;advance(1);p.weaponTimers.bow=500;
    expect(s.bullets.some(b=>forestProjectile(b)?.duet)).toBe(true);
    wait();expect(s.stats.bySource.duet).toBeGreaterThan(0);
   }
   if(target==="reflection"){
    const e=spawn(w,"crawler",{x:p.x+142,y:p.y})!;e.hp=e.maxHp=1000;e.freeze=12;victim=e.id;
    p.invincible=0;
    expect(w.shoot({x:p.x+25,y:p.y},{x:-1,y:0},20,"enemy","crawler",true)).toBe(true);
    advance(3);
    expect(s.bullets.some(b=>forestProjectile(b)?.mirror)).toBe(true);
    wait();expect(s.stats.bySource.reflection).toBe(60);
   }
   if(target==="blood_hunt"){
    const e=spawn(w,"crawler",{x:p.x+100,y:p.y})!;
    hit(w,e,1e6,true);expect(forestGrowth(s)?.forcedCrit).toBe(true);
    expect(lifecycleCutWait(s,target)).toBeTruthy();
    const e2=spawn(w,"crawler",{x:p.x+100,y:p.y})!;e2.freeze=12;e2.hp=e2.maxHp=1e4;
    hit(w,e2,20,true);expect(forestGrowth(s)?.forcedCrit).toBe(false);
    expect(lifecycleCutWait(s,target)).toBeUndefined();
    advance(1);
   }
   if(target==="focus_stars"){
    const e=spawn(w,"crawler",{x:p.x+108,y:p.y})!;e.freeze=12;e.hp=e.maxHp=1e4;victim=e.id;
    hit(w,e,20);hit(w,e,20);expect(forestGrowth(s)?.focusStreak?.contacts).toBe(2);
   }
   if(target==="blood_opportunity"){p.invincible=0;w.hurt(p.maxHp*.45);expect(forestGrowth(s)?.bloodLossRatio).toBeGreaterThan(.4);}
   if(target==="delayed_gratification"){openDraw(w);expect(deferForestDraw(s)).toBe(true);expect(forestGrowth(s)?.deferred).toBe(true);}
   if(target==="fate_exchange"){
    openDraw(w,"negative");const fee=forestCancelPrice(s)!;expect(fee).toBeGreaterThan(0);
    const gold=s.journey!.gold;expect(cancelForestNegative(s)).toBe(true);expect(s.journey!.gold).toBe(gold-fee);
   }
   if(target==="heavy_armor"||target==="glass_cannon")w.heal(1e6);
   if(target==="life_barrier"){
    waveBonus(s);expect(p.shield).toBeGreaterThan(0);expect(lifecycleCutWait(s,target)).toBeTruthy();
    p.invincible=0;w.hurt(1+p.shield/(1-w.forestNumbers().reduction));
    expect(p.shield).toBe(0);expect(lifecycleCutWait(s,target)).toBeUndefined();
   }
   const saved=await makeActive(w,base),before=saved.current!,flow=isolatedApproval(saved)!;
   const q=flow.preview(target)!;expect(q.target.policy).toBe(lifecycleCutKind(target));
   const oldChoices=clone(before.choices),priceBefore=before.journey!.gold;
   expect(flow.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
   expect((await flow.confirm(flow.preview(target)!,confirmApprovedChapterStarCut)).ok).toBe(true);
   db.reopen();const read=await readChapterSlot(lane),after=read.current!,g=forestGrowth(after)!;
   for(const key of ["gems","enemies","bullets","environment","revival","stats","rng","forestedCombat"] as const)expect(after[key]).toEqual(before[key]);
   expect(after.journey!.gold).toBe(priceBefore);
   expect(after.player.cooldowns).toEqual(before.player.cooldowns);expect(after.player.upgrades[target]).toBeUndefined();
   if(target==="delayed_gratification"){
    expect(after.phase).toBe("upgrade");expect(g.offers?.picks).toBe(2);expect(g.privateCutCount).toBe(1);
    expect(after.choices).toEqual(oldChoices.slice(1));
    const resumed=new World(clone(after));expect(resumed.choose(resumed.s.choices[0])).toBe(true);
    expect(resumed.s.phase).toBe("playing");
    expect((await updateChapterSlot(read.revision,{kind:"save",run:resumed.s},lane)).current!.player.upgrades[target]).toBeUndefined();
   }
   if(target==="duet")expect(g.attackCards?.duetActions).toBeUndefined();
   if(target==="reflection")expect(g.mirrorContacts).toBeUndefined();
   if(target==="blood_opportunity")expect(g.bloodLossRatio).toBeUndefined();
   if(target==="focus_stars"){
    expect(g.focusStreak).toBeUndefined();
    const a=new World(clone(before)),b=new World(clone(after));closeForestDrawWithoutRoll(a.s);
    const losses=[a,b].map(x=>{const e=x.s.enemies.find(x=>x.id===victim)!,hp=e.hp;hit(x,e,20);return hp-e.hp;});
    expect(losses[0]).toBeGreaterThan(losses[1]);
   }
   if(target==="fate_exchange"){
    const next=new World(clone(after));openDraw(next,"negative");
    expect(forestCancelPrice(next.s)).toBeNull();expect(cancelForestNegative(next.s)).toBe(false);
    expect(next.s.journey!.gold).toBe(priceBefore);
   }
   if(target==="life_barrier"){
    expect(after.player.shield).toBe(0);const next=new World(clone(after));waveBonus(next.s);expect(next.s.player.shield).toBe(0);
    const still=new World(clone(before));closeForestDrawWithoutRoll(still.s);waveBonus(still.s);expect(still.s.player.shield).toBeGreaterThan(0);
   }
   if(target==="heavy_armor"){
    expect(after.player.maxHp).toBeCloseTo(before.player.maxHp*.5);
    expect(after.player.hp).toBe(after.player.maxHp);
    expect(after.player.speed).toBeGreaterThan(before.player.speed);
   }
   if(target==="glass_cannon"){
    expect(after.player.maxHp).toBeCloseTo(before.player.maxHp*2);
    expect(after.player.hp).toBe(before.player.hp);
    expect(q.after.power).toBeCloseTo(q.before.power*.5);
   }
   receipt("settled-owner-cut",{target,seed,priceBefore,noRefund:after.journey!.gold===priceBefore,
     nextOffer:after.phase,hp:[before.player.hp,after.player.hp],keptReceipts:true});
  }finally{db.reopen();}
 });
});


it("real skill rank and shared talent reroll survive a subsequent natural cut",async()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 vi.stubEnv("VITE_CHAPTER_Q_TRIAL","private-skill-growth-v2");
 const db=memoryIdb();
 const api=await import("../src/services/expeditionStorage");
 // Exact previously verified prerequisite credit fixture; actual talent transactions
 // spend its earned dust before starting the legitimate combined test run.
 db.data.set("campaign",{version:1,revision:10,progress:readChapterProgress({version:1,results:[{
  id:id(9919),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.3
 }]})});
 db.data.set(CHAPTER_FOREST_KEY,{version:1,standard:[{id:id(9919),kills:2192,bosses:4,dust:500,starGain:3}],endless:[]});
 try{
  let state=await api.readChapterCastlePair();
  for(const talent of CHAPTER_TALENT_ROUTE)state=await api.updateChapterEditionPair(state.campaign.revision,{kind:"train-forest-talent",talent});
  state=await api.updateChapterEditionPair(state.campaign.revision,start(4027));
  const w=new World(clone(state.campaign.current!)),s=w.s,p=s.player;
  // Accelerate only setup; the W5 boss is born and rewarded by the real game.
  s.wave=newWave(5,s.time);director(w,tick);
  const boss=s.enemies.find(e=>e.bossOrdinal===1)!;expect(boss.kind).toBe("warden");
  w.damage(boss,1e7,"qa-actual-boss",false,{x:p.x,y:p.y},{kind:"hit",damageType:"attack"});quiet(s);
  w.step(tick,{x:0,y:0,aim:{x:p.x+500,y:p.y}});
  while(s.phase==="upgrade")expect(w.choose(s.choices.find(id=>id!=="star_cut")!)).toBe(true);
  addForestGold(s,200);
  const skill=chapterSkillQuotes(s).find(q=>q.stage===0)!;expect(skill.from).toBe(1);
  const paid=await api.updateChapterEditionPair(state.campaign.revision,{kind:"buy-chapter-skill",run:s,quote:skill});
  const trial=new World(clone(paid.campaign.current!));expect(addForestNegative(trial.s,"fragile")).toBe(true);
  const skillId=trial.s.player.skills[0];
  expect(trial.s.player.skillLevels[skillId]).toBe(2);
  let i=-1;
  for(let attempts=0;attempts<180;attempts++){
   openDraw(trial);i=trial.s.choices.indexOf("star_cut");if(i>=0)break;
   expect(trial.choose(trial.s.choices[0])).toBe(true);
  }
  expect(i).toBeGreaterThanOrEqual(0);
  const saved=await updateChapterSlot(paid.campaign.revision,{kind:"save",run:trial.s},lane);
  const old=beginApprovedForestStarCut(saved.current!,saved.revision,i,()=>true)!;
  const originalQuote=old.preview("fragile")!;
  const side=chapterRerollQuotes(saved.current!,"draw").find(e=>e.quote.index!==i&&!e.used&&e.available)!.quote;
  const rerolled=await api.updateChapterEditionPair(saved.revision,{kind:"reroll-chapter",run:saved.current!,quote:side});
  expect((await old.confirm(originalQuote,confirmApprovedChapterStarCut)).ok).toBe(false);
  const latest=rerolled.campaign;
  expect(latest.current!.choices[i]).toBe("star_cut");
  expect(latest.current!.journey!.rerolled).toEqual([side.index]);
  const flow=beginApprovedForestStarCut(latest.current!,latest.revision,i,()=>true)!;
  expect((await flow.confirm(flow.preview("fragile")!,confirmApprovedChapterStarCut)).ok).toBe(true);
  db.reopen();const out=await api.readChapterCastlePair();
  expect(out.campaign.current!.player.skillLevels[skillId]).toBe(2);
  expect(out.campaign.current!.player.upgrades.fragile).toBeUndefined();
  expect(out.campaign.current!.journey!.ranks).toEqual(latest.current!.journey!.ranks);
  expect(out.campaign.current!.journey!.gold).toBe(latest.current!.journey!.gold);
  expect(out.continuation).toEqual(rerolled.continuation);
  await expect(api.updateChapterEditionPair(out.campaign.revision,{kind:"reroll-chapter",run:latest.current!,quote:side})).rejects.toThrow();
  receipt("skill-talent-cut-composition",{revision:[paid.campaign.revision,saved.revision,latest.revision,out.campaign.revision],skillRank:2,
   sameTalent:true,counts:[forestGrowth(latest.current!)?.privateCutCount??0,forestGrowth(out.campaign.current!)?.privateCutCount]});
 }finally{db.reopen();}
});


it("only the live earned Star Cut slot previews once and confirmation cannot double-spend or bypass revision",async()=>{
 vi.stubEnv("MODE","chapter-mastery-natural-qa");
 const {db,base,w}=await freshDb(4027);
 const api=await import("../src/services/expeditionStorage");
 try{
  expect(addForestNegative(w.s,"fragile")).toBe(true);
  let index=-1;
  for(let n=0;n<180;n++){
   openDraw(w);index=w.s.choices.indexOf("star_cut");
   if(index>=0)break;
   expect(w.choose(w.s.choices[0])).toBe(true);
  }
  expect(index).toBeGreaterThanOrEqual(0);
  const id=w.s.recordId,gold=w.s.journey!.gold,wallet=await api.readChapterSharedWallet();
  const choose=vi.spyOn(w,"choose"),paint=vi.fn();
  let offerBusy=false,visible=false, opened:ReturnType<typeof beginApprovedForestStarCut>;
  const preview=vi.fn(async(slot:number)=>{
   if(visible)return;
   offerBusy=true;
   try{
    const saved=await updateChapterSlot(base.revision,{kind:"save",run:w.s},lane);
    opened=beginApprovedForestStarCut(saved.current!,saved.revision,slot,d=>d.originalOption==="star_cut"&&d.runId===id);
    expect(opened).toBeDefined();visible=true;
   }finally{offerBusy=false;}
  });
  const bind=(s:Run,slot:number)=>chapterDrawPick(s,"star_cut",slot,()=>({
   busy:offerBusy||visible,current:s,choose:option=>w.choose(option),paint,preview,
  }));
  await bind(w.s,(index+1)%w.s.choices.length)(); // wrong position, not an earned option
  const falsified=clone(w.s);delete forestGrowth(falsified)!.offers;
  await bind(falsified,index)(); // right label alone cannot unlock preview
  expect(preview).not.toHaveBeenCalled();
  const pick=bind(w.s,index);
  await Promise.all([pick(),pick()]);
  await pick(); // visible dialog not another save
  expect(preview).toHaveBeenCalledExactlyOnceWith(index);
  expect(choose).not.toHaveBeenCalled();expect(paint).not.toHaveBeenCalled();
  expect(db.commits).toHaveLength(2); // exactly one pre-preview save, besides native start
  const frame=await readChapterSlot(lane);
  const q=opened!.preview("fragile")!;
  expect(q.draw.revision).toBe(frame.revision);
  expect(opened!.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(frame);
  const second=beginApprovedForestStarCut(frame.current!,frame.revision,index,()=>true)!;
  const current=opened!.preview("fragile")!,rival=second.preview("fragile")!;
  const [real,duplicate,stale]=await Promise.all([opened!.confirm(current,confirmApprovedChapterStarCut),
    opened!.confirm(current,confirmApprovedChapterStarCut),second.confirm(rival,confirmApprovedChapterStarCut)]);
  expect(real.ok).toBe(true);
  expect(duplicate).toEqual({ok:false,reason:"busy"});
  expect(stale).toEqual({ok:false,reason:"storage-rejected"});
  expect(db.commits).toHaveLength(3);
  db.reopen();const after=await readChapterSlot(lane);
  expect(after.revision).toBe(frame.revision+1);
  expect(after.current!.recordId).toBe(id);
  expect(after.current!.journey!.gold).toBe(gold);
  expect(after.current!.player.upgrades.fragile).toBeUndefined();
  expect(after.current!.player.upgrades.star_cut).toBeUndefined();
  expect(await api.readChapterSharedWallet()).toEqual({...wallet,revision:after.revision});
  receipt("actual-draw-button-cut",{renderedIndex:index,opens:preview.mock.calls.length,revision:after.revision,
   gold,cutOnce:forestGrowth(after.current!)?.privateCutCount});
 }finally{db.reopen();}
});


describe("six impact cards retire on the real isolated chapter and Star Cut transaction",()=>{
 const dataset=[
  ["critical_ripple","forest","ranger"],["starlight_pull","cavern","warrior"],
  ["starfall","garden","ranger"],["repulsion","castle","forest-feiye"],
  ["time_walker","forest","forest-luna"],["time_stop","castle","forest-meilu"],
 ] as const;
 const retired={
  critical_ripple:[], starlight_pull:["pullUntil"], starfall:["starfalls"], repulsion:["repulseLoss","repulseUntil"],
  time_walker:["walked"],time_stop:["stopFirst"],
 } as const;
 const effectKeys={critical_ripple:"critical_wave",starfall:"starfall"} as const;
 function worldTarget(w:World,dx:number,dy=0){
  const p=w.s.player;
  const e=spawn(w,"crawler",{x:p.x+dx,y:p.y+dy})!;
  e.speed=0;e.hp=e.maxHp=10000;
  w.grid.rebuild(w.s.enemies);return e;
 }
 const hit=(w:World,e:Enemy)=>w.damage(e,20,"qa-accepted-impact",true,{x:w.s.player.x,y:w.s.player.y},
  {kind:"hit",damageType:"attack",attackId:w.s.nextId++});
 it("requires both switches and generates the impact-enabled all-card inventory from the real gates",()=>{
  vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");vi.stubEnv("MODE","production");vi.stubEnv("DEV",false);
  expect(forestImpactTrialEnabled()).toBe(false);
  expect(FOREST_IMPACT_IDS.every(c=>!implementedForestCard(c))).toBe(true);
  expect(fixture(27).w.s.chapterImpactTrial).toBeUndefined();
  vi.stubEnv("MODE","chapter-mastery-natural-qa");vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","");
  expect(forestImpactTrialEnabled()).toBe(false);
  vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");
  expect(forestImpactTrialEnabled()).toBe(true);
  const s=fixture(27).w.s;
  expect(s.chapterImpactTrial).toBe(1);
  const offered=eligibleForest(s,"positive").map(c=>c.id);
  expect(FOREST_IMPACT_IDS.every(c=>offered.includes(c)&&starCutDeferred(c,s)===undefined)).toBe(true);
  const all=[...FOREST_CARDS.keys()].filter(id=>starCutDeferred(id)===undefined);
  expect(all).toHaveLength(113);expect(FOREST_CARDS.size).toBe(122);
  const prior=clone(s);delete prior.chapterImpactTrial;
  expect(FOREST_IMPACT_IDS.every(c=>!eligibleForest(prior,"positive").some(x=>x.id===c)&&starCutDeferred(c,prior)!==undefined)).toBe(true);
  receipt("combined-actual-gate",{cards:FOREST_CARDS.size,scopedIds:all.length,enabledRole:s.character,enabledMap:s.environment!.mapId,defaultFalse:true});
 });
 for(const [target,chapter,hero] of dataset)it("stops "+target+" prospectively while preserving same-run actual outcomes",async()=>{
  vi.stubEnv("MODE","chapter-mastery-natural-qa");vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");
  const db=memoryIdb();
  db.data.set(CHAPTER_FOREST_KEY,emptyForestLedger());
  db.data.set("campaign",{...emptyChapterSlot(),progress:readChapterProgress({version:1,results:PRIVATE_CHAPTERS.map((map,i)=>({
   id:id(9890+i),chapter:map,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.26
  }))})});
  try {
   const placeStarfall=(w:World)=>{
    const s=w.s,p=s.player;
    worldTarget(w,455);worldTarget(w,490,19);
    for(let i=0;i<100&&!forestStarfallRoll(s.seed,s.nextId);i++)w.forestAttack("skill");
    expect(forestStarfallRoll(s.seed,s.nextId)).toBe(true);
    p.weaponTimers.bow=0;w.auto(tick);p.weaponTimers.bow=700;
    return s.bullets.find(b=>forestProjectile(b)?.credit==="lief:auto");
   };
   let seed=target==="critical_ripple"?4027:31;
   if(target==="starfall"){
    const unlocked=db.data.get("campaign") as ChapterSlot;
    let ready=false;
    for(let i=1;i<=220&&!ready;i++){
     const trial=new World(clone(nextChapterSlot(unlocked,unlocked.revision,{...start(i,hero),chapter},lane).current!));
     quiet(trial.s);expect(grantForestCard(trial.s,"time_stop","positive")).toBe(true);
     expect(grantForestCard(trial.s,"starfall","positive")).toBe(true);
     if(!placeStarfall(trial))continue;
     openDraw(trial);ready=trial.s.choices.includes("star_cut")&&!!forestGrowth(trial.s)?.impactCards?.starfalls?.length;
     if(ready)seed=i;
    }
    expect(ready).toBe(true);
   }
   const base=await updateChapterSlot(0,{...start(seed,hero),chapter},lane);
   let w=new World(clone(base.current!));
   let s=w.s,p=s.player;
   quiet(s);p.weaponTimers.ember=700;
   if(chapter==="forest")s.rocks=[];
   expect(s.chapterImpactTrial).toBe(1);
   const sibling=target==="time_stop"?"repulsion":"time_stop";
   expect(grantForestCard(s,sibling,"positive")).toBe(true);
   expect(grantForestCard(s,target,"positive")).toBe(true);
   let victim=0,secondary=0,shot=0;
   const aim={x:p.x+450,y:p.y},idle={x:0,y:0,aim};
   if(target==="critical_ripple"){
    expect(receiveForgeLayers(s,"critical",10)).toBe(true);
    const e=worldTarget(w,110),e2=worldTarget(w,160,5);victim=e.id;secondary=e2.id;
    hit(w,e);expect(e2.hp).toBeLessThan(10000);
   }
   if(target==="starlight_pull"){
    const e=worldTarget(w,105),e2=worldTarget(w,152,10);victim=e.id;secondary=e2.id;
    hit(w,e);expect(e2.x).toBeLessThan(p.x+152);
   }
   if(target==="starfall"){
    const b=placeStarfall(w)!;expect(b).toBeDefined();shot=b.id;
    expect(forestGrowth(s)!.impactCards!.starfalls).toEqual([forestProjectile(b)!.attackId]);
   }
   if(target==="repulsion"){
    const e=worldTarget(w,61);victim=e.id;p.invincible=0;w.hurt(180);
    expect(e.x).toBeGreaterThan(p.x+61);
    expect(forestGrowth(s)!.impactCards!.repulseUntil).toBeGreaterThan(s.time);
   }
   if(target==="time_walker"){
    for(const c of MASTERY.mage.parts)expect(grantForestCard(s,c,"positive")).toBe(true);
    const assembled=synthesizePrivateMastery(s,"mage")!;expect(assembled).toBeDefined();
    w=new World(assembled);s=w.s;p=s.player;
    const landing=p.speed*.18*4*1.45;
    const e=worldTarget(w,landing+30);victim=e.id;
    w.step(tick,{...idle,x:1,dash:true});
    expect(p.dash).toBe(0);expect(p.x).toBeGreaterThan(base.current!.player.x+100);
    expect(forestGrowth(s)!.impactCards!.walked?.some(([id])=>id===victim)).toBe(true);
   }
   if(target==="time_stop"){
    s.time=30-tick/2;
    p.invincible=0;w.hurt(45); // Preserve the repulsion card's partial real loss.
    const e=worldTarget(w,261);victim=e.id;
    expect(w.shoot(e,{x:1,y:0},10,"enemy","crawler",true)).toBe(true);
    const b=s.bullets.at(-1)!;shot=b.id;
    expect(b.forestTimeOwner?.id).toBe(victim);
    w.step(tick,idle);expect(forestStopOverlap(s,tick)).toBeGreaterThan(0);
   }
   let slot=-1;
   for(let n=0;n<420;n++){
    openDraw(w);
    slot=s.choices.indexOf("star_cut");if(slot>=0)break;
    // Controlled retry of the original weighted roll, without fabricating an offer.
    closeForestDrawWithoutRoll(s);
   }
   expect(slot).toBeGreaterThanOrEqual(0);
   const saved=await updateChapterSlot(base.revision,{kind:"save",run:s},lane);
   const before=saved.current!,old=forestGrowth(before)!.impactCards!;
   for(const key of retired[target])if(key!=="repulseLoss")expect(old[key],target+":"+key).toBeDefined();
   const a=beginApprovedForestStarCut(before,saved.revision,slot,()=>true)!;
   const q=a.preview(target)!;expect(q.target.policy).toBe("impact-retirement");
   expect(a.cancel(q)).toBe(true);expect(await readChapterSlot(lane)).toEqual(saved);
   const selected=a.preview(target)!;
   const [ok,repeat]=await Promise.all([a.confirm(selected,confirmApprovedChapterStarCut),a.confirm(selected,confirmApprovedChapterStarCut)]);
   expect(ok.ok).toBe(true);expect(repeat.ok).toBe(false);
   db.reopen();const reopened=(await readChapterSlot(lane)).current!;
   postInvariant(before,reopened);
   expect(reopened.chapterImpactTrial).toBe(1);
   expect(reopened.player.upgrades[target]).toBeUndefined();
   expect(reopened.player.upgrades[sibling]).toBe(1);
   for(const key of ["gems","bullets","enemies","environment","revival","stats","rng","forestedCombat","time"] as const)expect(reopened[key]).toEqual(before[key]);
   const expected={...old};for(const key of retired[target])delete expected[key];
   expect(forestGrowth(reopened)?.impactCards).toEqual(Object.keys(expected).length?expected:undefined);
   const other=new World(clone(before)),cut=new World(clone(reopened));closeForestDrawWithoutRoll(other.s);
   const eOf=(x:World)=>x.s.enemies.find(e=>e.id===victim)!;
   if(target==="critical_ripple"){
    for(const branch of [other,cut]){branch.grid.rebuild(branch.s.enemies);hit(branch,eOf(branch));}
    const observe=(x:World)=>x.s.enemies.find(e=>e.id===secondary)!;
    expect(observe(other).hp).toBeLessThan(observe(cut).hp);
    expect(cut.s.stats.bySource[effectKeys.critical_ripple]).toBe(before.stats.bySource[effectKeys.critical_ripple]);
   }
   if(target==="starlight_pull"){
    // Old victim already reached the inner stop radius. A new arrival gives a
    // physically meaningful next-hit comparison; prior moved coordinates were preserved above.
    const nextDeltas=[other,cut].map(branch=>{
     branch.s.time=old.pullUntil!+.05;
     const arrival=worldTarget(branch,152,10),at=arrival.x;hit(branch,eOf(branch));return arrival.x-at;
    });
    expect(nextDeltas[0]).toBeLessThan(0);expect(nextDeltas[1]).toBe(0);
   }
   if(target==="starfall"){
    expect(reopened.bullets.some(b=>b.id===shot)).toBe(true);
    for(const x of [other,cut]){
     x.grid.rebuild(x.s.enemies);
     for(let i=0;i<60;i++)x.projectiles(tick);
    }
    expect(other.s.stats.bySource[effectKeys.starfall]).toBeGreaterThan(0);
    expect(cut.s.stats.bySource[effectKeys.starfall]).toBeUndefined();
    expect(cut.s.stats.damage).toBeGreaterThan(before.stats.damage); // retained ordinary shot still lands
   }
   if(target==="repulsion"){
    const at=eOf(cut).x;
    for(const x of [other,cut]){x.s.time=old.repulseUntil!+.05;x.s.player.invincible=0;x.grid.rebuild(x.s.enemies);x.hurt(180);}
    expect(eOf(other).x).toBeGreaterThan(at);expect(eOf(cut).x).toBe(at);
   }
   if(target==="time_walker"){
    expect(forestWalkerOverlap(other.s,eOf(other),tick)).toBeGreaterThan(0);
    expect(forestWalkerOverlap(cut.s,eOf(cut),tick)).toBe(0);
   }
   if(target==="time_stop"){
    const at=reopened.bullets.find(b=>b.id===shot)!;expect(at.forestTimeOwner?.id).toBe(victim);
    for(const x of [other,cut])x.step(tick,idle);
    const a=other.s.bullets.find(b=>b.id===shot)!,b=cut.s.bullets.find(b=>b.id===shot)!;
    expect(a.x).toBe(at.x);expect(b.x).toBeGreaterThan(at.x);
    expect(b.forestTimeOwner).toEqual(at.forestTimeOwner);
    expect(cut.s.time).toBe(other.s.time);
   }
   const unmarked=clone(reopened);delete unmarked.chapterImpactTrial;
   await expect(updateChapterSlot(saved.revision+1,{kind:"save",run:unmarked},lane)).rejects.toThrow();
   expect((await readChapterSlot(lane)).current).toEqual(reopened);
   receipt("six-impact-cut",{target,chapter,hero,rev:[saved.revision,saved.revision+1],kept:Object.keys(expected),historicalStateEqual:true});
  }finally{db.reopen();}
 });
});
