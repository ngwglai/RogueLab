// Private QA only, derived from the verified e517 continuous input policy.
 // Real World controls and state transitions. No pre-wave, position, reward, profile or time injections.
import assert from "node:assert/strict";
import { writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { World } from "../src/core/world";
import { chapterAvailable, chapterBest } from "../src/core/chapterProgress";
import { selectEncounter, type EncounterSchedule } from "../src/core/endlessEncounterSchedule";
import { CAVERN_25_FENCE, CAVERN_MULTI_MODE, CAVERN_MULTI_MAX_WAVE, CAVERN_MULTI_STOP, GARDEN_25_FENCE, GARDEN_MULTI_MODE, GARDEN_MULTI_MAX_WAVE, GARDEN_MULTI_STOP, CASTLE_25_FENCE, chapterCrossState, chapterRecurringState, chapterTerminal, PRIVATE_CHAPTERS, CHAPTER_ENCOUNTERS, type ChapterId } from "../src/core/chapterRules";
import { decodeChapterRun, decodeChapterSlot, emptyChapterSlot, nextChapterSlot, type ChapterSlot } from "../src/services/expeditionStorage";
import { decodeForestLedger, emptyForestLedger, forestDust, transitionForestWithCampaign } from "../src/services/chapterForestContinuation";
import { buy, forge, price, type MarketWeapon } from "../src/core/market";
import { growthStats } from "../src/core/forestGrowth";
import { equippedWeaponRank } from "../src/core/forestRewards";
import { activeUniversalWeapons } from "../src/core/forestGrowthState";
import { FOREST_CARDS } from "../src/data/cards/starlight";
import { zoneContains } from "../src/core/attackGeometry";
import { forestSkill } from "../src/data/forestSkills";
import { ENEMIES } from "../src/data/content";
import { CombatPolicy, COMBAT_V3 } from "../src/ai/combat";
import { observe } from "../src/ai/types";
import { distance, segmentDistance } from "../src/core/math";
import type { Input, Mode, Run, Vec } from "../src/core/types";

const stem=process.argv[2];
if(!stem || existsSync(stem+".tour.json")) throw new Error("Use a new private output stem.");
const forestTalentProof=process.argv[3]==="--forest-talents";
const lane=forestTalentProof?"chapters-v2":"chapters";
let forestLedger=emptyForestLedger();
const caveProof=process.argv[3]==="--cave-wave25";
const gardenProof=process.argv[3]==="--garden-wave25";
const castleProof=process.argv[3]==="--castle-wave25";
const caveRecurring=process.argv[3]==="--cave-multi",gardenRecurring=process.argv[3]==="--garden-multi";
const recurringProof=caveRecurring||gardenRecurring;
const crossProof=caveProof||gardenProof||castleProof||recurringProof;
const crossChapter=castleProof?"castle":gardenProof||gardenRecurring?"garden":"cavern";
const roundMode=gardenRecurring?GARDEN_MULTI_MODE:CAVERN_MULTI_MODE;
const recurringCap=gardenRecurring?GARDEN_MULTI_MAX_WAVE:CAVERN_MULTI_MAX_WAVE;
const expectedFence=gardenRecurring?GARDEN_MULTI_STOP:caveRecurring?CAVERN_MULTI_STOP:castleProof?CASTLE_25_FENCE:gardenProof?GARDEN_25_FENCE:CAVERN_25_FENCE;
const crossSeed=Number(process.argv[4]??(gardenRecurring?476:caveRecurring?158:castleProof?3:gardenProof?5:1));
const caveStandardSeed=Number(process.argv[5]??4030);
const castleStandardSeed=Number(process.argv[6]??4032);
if(crossProof&&[crossSeed,caveStandardSeed,castleStandardSeed].some(seed=>!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff))throw Error("Bad campaign test seed.");
const hz=60,dt=1/hz,decisionEvery=5;
const write=(name:string,data:unknown)=>writeFileSync(stem+"."+name+".json",JSON.stringify(data,null,2)+"\n",{flag:"wx"});
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");

function playCampaignChapter(slot:ChapterSlot, chapter:ChapterId, seed:number, index:number, mode:Mode="standard") {
const role="ranger";
const key=(index+1).toString(16).padStart(32,"0");
const recurring=recurringProof&&mode==="endless"&&chapter===crossChapter;
let indexSlot=nextChapterSlot(slot,slot.revision,{kind:"start",chapter,hero:role,seed,id:key,mode,...(recurring?{roundMode}:{})},lane);
if(forestTalentProof)forestLedger=transitionForestWithCampaign(slot,indexSlot,forestLedger,"start");
let world=new World(decodeChapterRun(indexSlot.current!,lane));
let s=world.s;
const outputName=forestTalentProof?"forest-"+seed:recurring?chapter+"-recurring":mode==="endless"?chapter+"-endless":chapter;
const cross=mode==="endless"&&chapter===crossChapter;
const hunt=forestTalentProof||crossProof&&chapter==="cavern"||gardenRecurring&&recurring;
const policy=new CombatPolicy(COMBAT_V3);
const initial=hash(decodeChapterRun(s,lane));
write(outputName+".new",s);
const shops:unknown[] = [], cardChoices:unknown[] = [], transitions:unknown[] = [], skippedBadSaves:unknown[] = [];
const bossEntries:Record<string,{kind:string;wave:number;ordinal:number;at:number;id:number}> = {};
type Receipt = NonNullable<EncounterSchedule["active"]>;
const recurringSettlements:Record<number,{receipt:Receipt;wave:number;at:number;stepEndVisible:boolean;
  credited:{before:number;after:number;earnedBefore:number;earnedAfter:number;cardOrdinal:number;goldBefore:number;goldAfter:number}}> = {};
const ability = { Q:0, E:0, R:0, dash:0 };
let frames = 0, presentations = 0, decisions = 0, nextShop = 0, lastWave = 0, nextProgress = 60;
let move: Vec = { x:0, y:0 }, currentAim:Vec = { x:1800,y:1800 };
const began = performance.now();
const cap = (recurring?6000:cross?2300:840)*hz; // No time assignments: only real fixed gameplay steps.
const resumed:{at:number;wave:number;key:string;state:string;derivedBossAttack?:{before:number;after:number}}[]=[];
let ownerAt:number|undefined;
let boundary24=false, active25=false, prelimit=false;
const multiCheckpoints=new Set<string>();
function reopen(label:string) {
  const raw=JSON.parse(JSON.stringify(s)) as Run, time=s.time;
  const canonical=decodeChapterRun(raw,lane);
  const before=hash(raw);
  const projection=hash(canonical);
  let derivedBossAttack:{before:number;after:number}|undefined;
  if(((gardenProof||castleProof)&&label==="active25"||recurring&&label.startsWith("active"))&&before!==projection){
    // The old codec refreshes cached attack when the existing Boss Dominion card sees a live owner.
    // No other difference (position, items, HP, RNG, timers, owner, hazards) is allowed.
    const diff=(a:unknown,b:unknown,path=""):string[]=>{
      if(Object.is(a,b))return [];
      if(a&&b&&typeof a==="object"&&typeof b==="object"){
        const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
        return [...new Set([...Object.keys(x),...Object.keys(y)])].flatMap(k=>diff(x[k],y[k],path?path+"."+k:k));
      }
      return [path];
    };
    const actual=diff(raw,canonical);
    if(actual.length){
      write(outputName+(recurring?"."+label:"")+".projection-audit",{actual,before,projection,phase:s.phase,time,rawAttack:raw.player.attack,canonicalAttack:canonical.player.attack});
      assert.deepEqual(actual,["player.attack"]);
      assert.ok(raw.player.upgrades.boss_dominion && chapterCrossState(raw)?.schedule.active);
      assert.equal(canonical.player.attack,growthStats(raw)?.allDamage);
      derivedBossAttack={before:raw.player.attack,after:canonical.player.attack};
    }
    assert.equal(hash(decodeChapterRun(canonical,lane)),projection);
  } else assert.equal(projection,before);
  indexSlot=decodeChapterSlot(JSON.parse(JSON.stringify(nextChapterSlot(indexSlot,indexSlot.revision,{kind:"save",run:s}))));
  world=new World(decodeChapterRun(indexSlot.current!));s=world.s;
  assert.equal(hash(s),projection);assert.equal(s.time,time);
  resumed.push({at:time,wave:s.wave!.number,key:label,state:projection,...(derivedBossAttack?{derivedBossAttack}:{})});
  if(cross)write(outputName+"."+label,indexSlot);
}

const negativeCost: Readonly<Record<string, number>> = {
  fragile: 8, lead_foot: 7, wither: 7, dim_light: 6, perplexity: 5,
  erosion: 5, silence: 3, barren: 2, resonance_loss: 3,
};
const positive: Readonly<Record<string, number>> = {
  universal_orbital_satellite: 140, universal_smite: 138, universal_meteor_rain: 117,
  universal_iron_hammer: 114, universal_wind_tome: 116, universal_sword_array: 115,
  universal_sky_curtain: 113, universal_orb_guard: 112,
  early: 90, heavy_armor: 81, healthy_regen: 79, storm_freq: 72, boss_dominion: 72,
  after_battle_rest: 70, heavy_shield: 64, emergency_exit: 59,
  gold_chest: 67, forbidden_book: 52, spell_crit: 63, rack_expansion: 58,
  midas: 78, golden_rule: 54, dual_arms: 59, life_barrier: 65, cleanse_light: 53,
  glass_cannon: 2, windfall: 55, elite_hunter: 59, gold_arrow: 58,
};
const baseScore: Readonly<Record<string, number>> = {
  vitality: 24, aspect_power: 32, speed: 19, power: 25, reduction: 21, regen: 23,
  critical: 23, crit_damage: 20, haste: 17, weapon_frequency: 25, pickup: 16,
  boss_damage: 23, attack_radius: 22, experience: 26,
};

function choose() {
  const old = [...s.choices], neg = s.deck?.active === "negative";
  const score = (id:string) => {
    if (neg) return -(negativeCost[id] ?? 5);
    let points = positive[id] ?? (FOREST_CARDS.get(id)?.category === "instant" ? 40 : 38);
    if(hunt&&(s.wave?.number??1)>=19)points+=({universal_orbital_satellite:42,universal_smite:40,universal_sword_array:33,
      universal_meteor_rain:18,boss_dominion:44,dual_arms:45,storm_freq:20,spell_crit:8,early:8,
      universal_orb_guard:-40,universal_sky_curtain:-29,universal_iron_hammer:-24,
      golden_rule:25,luck:16,glass_cannon:26} as Readonly<Record<string,number>>)[id]??0;
    if (id === "midas" && s.time > 500) points -= 38;
    if (id === "rack_expansion" && activeUniversalWeapons(s).length >= 3) points += 28;
    if (id === "cleanse_light" && s.player.hp < s.player.maxHp * .5) points += 24;
    return points;
  };
  const id = [...old].sort((a,b) => score(b)-score(a) || a.localeCompare(b))[0];
  if (!id || !world.choose(id)) throw new Error("Legitimate upgrade rejected: " + id);
  cardChoices.push({ id, offered:old, at:s.time, level:s.player.level, polarity:neg ? "negative":"positive" });
}
function buyFromShop() {
  if (s.time < nextShop) return;
  nextShop = s.time + 1.25;
  const a = s.journey!;
  const bank = a.gold;
  const equipped:MarketWeapon[] = [...activeUniversalWeapons(s).map(x=>x.id), "bow"];
  const forgePriority=(id:string)=>{
    if(!hunt||(s.wave?.number??1)<19)return baseScore[id]??4;
    const attack=({aspect_power:48,power:41,boss_damage:43,critical:29,crit_damage:34,
      haste:32,weapon_frequency:34,attack_radius:24,experience:s.time<300?30:9,
      speed:20,pickup:9,vitality:23,regen:23,reduction:25} as Record<string,number>)[id];
    return attack??baseScore[id]??4;
  };
  const forgeOffers = a.offers.map((o,i)=>({ ...o, i, value:forgePriority(o.id) * (1 + .79 * (o.layers - 1)) *
    (o.id==="vitality" && s.player.hp/s.player.maxHp<.70 ? 1.42 : 1)})).sort((a,b)=>b.value-a.value || a.i-b.i);
  const best = forgeOffers[0];
  const upgrade = equipped.find(id => price(s,id)<=bank && (
    equippedWeaponRank(s,id)===2 || id==="bow" || s.bossIndex>=1
  ));
  if (upgrade && (a.rolls >= 3 || upgrade==="bow") && (!best || best.value < 42 || equippedWeaponRank(s,upgrade)===2 || bank >= 500)) {
    if (buy(s,upgrade)) {
      shops.push({action:"buy",id:upgrade,tier:equippedWeaponRank(s,upgrade),spent:bank-a.gold,at:s.time});
      return;
    }
  }
  if (best && bank>=price(s) && (best.value >= 12 || bank >= 400) && forge(s,best.i))
    shops.push({action:"forge",id:best.id,layers:best.layers,spent:bank-a.gold,at:s.time});
}
function snapshotValid(at:number, wave:number) {
  try { decodeChapterRun(s,lane); }
  catch (error) { skippedBadSaves.push({at,wave,error:String(error)}); }
}
function eye(): Input {
  const i = policy.act(observe(s));
  const p = s.player, rows=s.enemies.filter(e=>e.hp>0);
  const marks=rows.map(e=>({e,d:distance(p,e)})).sort((a,b)=> a.d-b.d || a.e.id-b.e.id);
  const q=forestSkill(s,0)!, r=forestSkill(s,2)!;
  const reach=(q.range??550)*world.forestNumbers().attackRangeMultiplier;
  const clear=(a:Vec,b:Vec)=>!s.rocks.some(o=>segmentDistance(o,a,b)<o.r+4);
  const viable=marks.filter(x=>x.d<=reach && clear(p,x.e));
  const qTarget=viable.find(x=>ENEMIES[x.e.kind].boss && x.d<reach*.95) ?? viable[0];
  const rRange=(r.radius??360)*world.forestNumbers().attackRangeMultiplier;
  const nearby=marks.filter(x=>x.d<=rRange);
  const danger=marks.some(x=>x.d<135) || s.bullets.some(b=>b.enemy && b.life>0 && distance(p,b)<115);
  const [readyQ,readyE,readyR] = p.cooldowns.map(cd=>cd<=0);
  // A legitimate player pursues the required boss instead of endlessly kiting it.
  // This observes geometry only; World still runs normal movement, hit and cooldown gates.
  const boss=marks.find(x=>ENEMIES[x.e.kind].boss);
  let steer:Vec=i;
  if(hunt && boss?.e.kind==="crystalQueen" && boss.d<1800 && p.hp>p.maxHp*.31 && !i.dash){
    let score=Infinity;
    const rings=s.zones.filter(z=>z.enemy&&z.delay<.36&&distance(z,p)<450);
    const bullets=s.bullets.filter(b=>b.enemy&&b.life>0&&distance(b,p)<155);
    const rated=[{x:i.x,y:i.y},...Array.from({length:12},(_,j)=>({x:Math.cos(j*Math.PI/6),y:Math.sin(j*Math.PI/6)}))];
    for(const v of rated){
      const target={x:p.x+v.x*85,y:p.y+v.y*85};
      if(target.x<20||target.y<20||target.x>3580||target.y>3580||
         s.rocks.some(o=>segmentDistance(o,p,target)<o.r+17))continue;
      const dd=distance(target,boss.e), desired=boss.e.kind==="crystalQueen"?145:190;
      let fit=Math.abs(dd-desired)*.38 + (clear(target,boss.e)?0:69);
      for(const x of marks.slice(0,18)){
        const gap=distance(x.e,target)-x.e.r-16;
        if(gap<42)fit+=(42-gap)*2.8;
      }
      for(const z of rings)if(zoneContains(z,target))fit+=125;
      for(const b of bullets)if(segmentDistance(target,b,{x:b.x+b.vx*.23,y:b.y+b.vy*.23})<b.r+23)fit+=107;
      if(fit<score){score=fit;steer=v;}
    }
  }
  return { x:steer.x, y:steer.y, aim:qTarget?{x:qTarget.e.x,y:qTarget.e.y}:i.aim,
    dash:i.dash && p.dashCd<=0,
    dashAim:steer.x||steer.y?{x:steer.x,y:steer.y}:undefined,
    skills:[readyQ && !!qTarget, readyE && (danger || marks.length>8),
      readyR && (nearby.some(x=>ENEMIES[x.e.kind].boss) || nearby.length>=5 || (danger && p.hp<p.maxHp*.38))] };
}
let phase:Run["phase"] = s.phase;
while (!chapterTerminal(s) && frames < cap) {
  phase = s.phase;
  if (phase === "dying" || phase === "reviving") {
    world.advancePresentation(dt);
    if (++presentations > 10000) throw new Error("Revival presentation cannot advance.");
    continue;
  }
  if (phase === "revive") {
    if (!world.revive()) throw new Error("Normal revive rejected.");
    transitions.push({event:"revive",at:s.time,wave:s.wave!.number});
    continue;
  }
  if (phase === "upgrade") {
    choose();
    if (cardChoices.length > 1000) throw new Error("Card progress not advancing.");
    continue;
  }
  buyFromShop();
  const old = [...s.player.cooldowns], oldDash=s.player.dashCd;
  let input:Input = { ...move, aim:currentAim };
  if (frames % decisionEvery === 0) {
    input = eye();
    move = {x:input.x,y:input.y};
    currentAim = input.aim;
    decisions++;
  }
  const before=recurring&&s.wave!.number>=24?{
    high:s.nextId,bosses:s.stats.bosses,spark:s.revival!.earned,gold:s.journey!.gold,completed:chapterRecurringState(s)?.history.at(-1)?.receipt.ordinal??4
  }:undefined;
  world.step(dt,input);
  frames++;
  ["Q","E","R"].forEach((key,i)=>{if(old[i]<=0&&s.player.cooldowns[i]>0)ability[key as "Q"|"E"|"R"]++;});
  if(oldDash<=0 && s.player.dashCd>0) ability.dash++;
  const wave=s.wave!.number;
  if(wave!==lastWave){
    if(lastWave!==0 && wave!==lastWave+1)throw new Error("Nonsequential wave " + lastWave+"→"+wave);
    transitions.push({event:"wave",index:wave,at:s.time,health:s.player.hp,level:s.player.level});
    snapshotValid(s.time,wave);
    lastWave=wave;
  }
  for (const e of s.enemies) if (e.bossOrdinal && !bossEntries[e.bossOrdinal+":"+e.kind])
    bossEntries[e.bossOrdinal+":"+e.kind]={ kind:e.kind, wave, ordinal:e.bossOrdinal, at:s.time, id:e.id };
  if(recurring&&(s.phase==="playing"||s.phase==="upgrade")&&!s.chapterFence){
    const multi=chapterRecurringState(s),live=multi?.schedule.active;
    const entry=multi?.history.at(-1);
    if(before&&entry&&entry.receipt.ordinal>before.completed){
      const receipt=entry.receipt,n=receipt.ordinal;
      const expected=selectEncounter(chapter,"endless",seed,n);
      assert.equal(n,before.completed+1);
      assert.equal(wave,n*5);
      assert.equal(receipt.encounter,expected?.encounter.id);
      assert.deepEqual(receipt.actors.map(a=>a.kind),expected?.encounter.members);
      assert.equal(multi?.schedule.admitted,n);
      assert.equal(entry.bosses,n-4);
      assert.equal(s.stats.bosses,before.bosses+1);
      assert.equal(s.revival!.rewardedBoss,n);
      assert.equal(s.revival!.earned,before.spark+1);
      assert.equal(s.journey!.growth!.lastBossOrdinal,n);
      assert.ok(s.journey!.gold-before.gold>=125,"Boss credit also adds normal live gold (same-frame other income can coexist)");
      let visible=false;
      for(const a of receipt.actors){
        const actor=bossEntries[n+":"+a.kind];
        if(actor){assert.equal(actor.id,a.id);visible=true;}
        else assert.ok(a.id>=before.high&&a.id<s.nextId,"Actor observed only by a same-step admission and defeat receipt");
      }
      assert.equal(recurringSettlements[n],undefined);
      recurringSettlements[n]={receipt:structuredClone(receipt),wave,at:s.time,stepEndVisible:visible,credited:{
        before:before.bosses,after:s.stats.bosses,earnedBefore:before.spark,earnedAfter:s.revival!.earned,
        cardOrdinal:s.journey!.growth!.lastBossOrdinal,goldBefore:before.gold,goldAfter:s.journey!.gold}};
    }
    const desiredActive=[5,6,7,10,11,13,14];
    const label=wave===24?"wave24":wave===53?"wave53":
      live&&desiredActive.includes(live.ordinal)?"active"+wave:undefined;
    if(label&&!multiCheckpoints.has(label)){multiCheckpoints.add(label);reopen(label);}
    if(!prelimit&&wave===recurringCap&&multi?.compacted&&!multi.schedule.active&&
      multi.schedule.admitted===recurringCap/5&&
      s.time>=s.wave!.startedAt+s.wave!.duration-.8&&s.time<s.wave!.startedAt+s.wave!.duration){
      prelimit=true;write(outputName+".prelimit",decodeChapterSlot(nextChapterSlot(indexSlot,indexSlot.revision,{kind:"save",run:s})));
    }
  }else if(cross&&!recurring&&(s.phase==="playing"||((gardenProof||castleProof)&&s.phase==="upgrade"))&&!s.chapterFence){
    if(wave===24&&!boundary24){boundary24=true;reopen("wave24");}
    const own=chapterCrossState(s);
    if(own?.schedule.active){ownerAt??=s.time;}
    if(!active25&&ownerAt!==undefined&&own?.schedule.active&&s.time>=ownerAt+((gardenProof||castleProof)?0:.50)){
      active25=true;reopen("active25");
    }
    if(!prelimit&&(gardenProof||castleProof)&&wave===25&&own?.cleared&&
      s.time>=s.wave!.startedAt+s.wave!.duration-.80&&s.time<s.wave!.startedAt+s.wave!.duration) {
      prelimit=true;
      write(outputName+".prelimit",decodeChapterSlot(nextChapterSlot(indexSlot,indexSlot.revision,{kind:"save",run:s})));
    }
  }
  if(s.time>=nextProgress){
    console.log(JSON.stringify({chapter,phase:s.phase,at:s.time,wave,hp:s.player.hp,maxHp:s.player.maxHp,level:s.player.level,kills:s.stats.kills,bosses:s.stats.bosses,forges:s.journey!.rolls}));
    nextProgress+=60;
  }
}
try {
  const terminal=decodeChapterRun(s,lane);
  if (!chapterTerminal(terminal))throw new Error("No natural terminal in a bounded run.");
  if(Math.abs(frames/hz-s.time)>1e-6)throw new Error("Real step count differs from time.");
  const next=decodeChapterSlot(nextChapterSlot(indexSlot,indexSlot.revision,{kind:"settle",run:terminal},lane),lane);
  if(forestTalentProof){
    forestLedger=decodeForestLedger(next,transitionForestWithCampaign(indexSlot,next,forestLedger,"settle"),v=>decodeChapterRun(v,lane));
    write(outputName+".earned",{campaign:next,continuation:forestLedger});
  }
  const result=next.progress.results.at(-1)!;
  const expected=CHAPTER_ENCOUNTERS[chapter].slice(0,Math.floor(s.wave!.number/5)).flatMap(row=>[row.leader,...(row.partner?[row.partner]:[])]);
  const observed=Object.values(bossEntries).map(row=>row.kind);
  if(result.victory&&(expected.length!==observed.length||expected.some(kind=>!observed.includes(kind))))
    throw new Error("A victorious standard run missed an actual admitted encounter: "+expected+" vs "+observed);
  if(recurring&&terminal.chapterFence===expectedFence){
    assert.equal(terminal.wave!.number,recurringCap);
    assert.equal(terminal.stats.bosses,recurringCap/5);
    assert.equal(chapterBest(next.progress,chapter),3);assert.equal(result.stars,0);
    assert.deepEqual(skippedBadSaves,[]);
    const series=chapterRecurringState(terminal),receipts=series?.history,ordinal=recurringCap/5;
    assert.deepEqual(receipts?.map(x=>x.receipt.ordinal),Array.from({length:8},(_,i)=>ordinal-7+i));
    assert.equal(series?.compacted?.ordinal,ordinal-8);
    for(let n=5;n<=ordinal;n++){
      const receipt=recurringSettlements[n]?.receipt;
      const expected=selectEncounter(chapter,"endless",seed,n)?.encounter.members;
      assert.deepEqual(receipt?.actors.map(e=>e.kind),expected);
      if(n>ordinal-8)assert.deepEqual(receipt,receipts?.find(x=>x.receipt.ordinal===n)?.receipt);
    }
    for(const tag of ["wave24","active25","active30","active35","wave53","active55","active70"])assert.ok(multiCheckpoints.has(tag));
    assert.equal(nextChapterSlot(next,next.revision,{kind:"settle",run:terminal}),next);
    assert.throws(()=>nextChapterSlot(next,next.revision,{kind:"restore-backup"}));
    const frozen=new World(decodeChapterRun(next.current)), sealed=hash(frozen.s);
    for(let i=0;i<120;i++)frozen.step(dt,{x:.5,y:0,aim:{x:1800,y:1800},skills:[true,true,true],dash:true});
    assert.equal(hash(frozen.s),sealed,"wave 71 and repeated attacks must not begin");
    write(outputName+".settled",next);
  } else if(cross&&!recurring&&terminal.chapterFence===expectedFence){
    const chosen=selectEncounter(crossChapter,"endless",seed,5)?.encounter;
    const actual=Object.values(bossEntries).filter(e=>e.ordinal===5);
    assert.equal(terminal.wave!.number,25);
    assert.equal(chapterBest(next.progress,crossChapter),3);
    assert.equal(chapterCrossState(terminal)?.cleared?.receipt.encounter,chosen?.id);
    assert.deepEqual(actual.map(e=>e.kind),chosen?.members);
    assert.equal(resumed.length,2,"one real earlier and one in-flight checkpoint");
    assert.deepEqual(skippedBadSaves,[],"no intermediate save rejection");
    assert.equal(result.supportedStop,expectedFence);
    assert.equal(nextChapterSlot(next,next.revision,{kind:"settle",run:terminal}),next);
    assert.throws(()=>nextChapterSlot(next,next.revision,{kind:"restore-backup"}));
    const frozen=new World(decodeChapterRun(next.current));
    const sealed=hash(frozen.s);
    for(let i=0;i<120;i++)frozen.step(dt,{x:.5,y:0,skills:[true,true,true],dash:true});
    assert.equal(hash(frozen.s),sealed,"wave 26 and repeated attacks must not begin");
    write(outputName+".settled",next);
  }
  write(outputName+".ended",terminal);
  write(outputName+".summary",{chapter,role,seed,result,mode,resumed,fence:terminal.chapterFence??null,initialHash:initial,terminalHash:hash(terminal),
    stars:chapterBest(next.progress,chapter),activeFrames:frames,bossEntries,...(recurring?{recurringSettlements}:{}),ability,
    shops,cardChoices,transitions,skippedBadSaves,proof:"continuous native World, 60Hz fixed simulation, actual controls; no rendering"});
  console.log(JSON.stringify({chapter,mode,phase:terminal.phase,seconds:s.time,wave:s.wave!.number,result,
    fence:terminal.chapterFence,cleared:chapterCrossState(terminal)?.cleared,resumed,observed,
    runtimeSeconds:(performance.now()-began)/1000,midwaveValidationWarnings:skippedBadSaves}));
  return next;
} catch(err) {
  write(outputName+".failure",{phase:s.phase,at:s.time,wave:s.wave?.number,frames,bossEntries,...(recurring?{recurringSettlements}:{}),skippedBadSaves,error:String(err)});
  throw err;
}
}
let slot=emptyChapterSlot();
if(forestTalentProof){
  const seeds=process.argv.slice(4).map(Number);
  assert.ok(seeds.length&&seeds.every(seed=>Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff));
  for(const [i,seed] of seeds.entries()){
    slot=playCampaignChapter(slot,"forest",seed,i);
    console.log(JSON.stringify({proof:"same-version settled Forest economy",seed,stars:slot.progress.results.at(-1)?.stars,earned:forestDust(forestLedger)}));
    if(forestDust(forestLedger)>=480)break;
  }
  write("tour",{results:slot.progress.results,earned:forestDust(forestLedger),noInjectedResources:true,framesPerSecond:hz});
  process.exit(0);
}
const attempted:ChapterId[]=[];
const scoped = gardenProof||gardenRecurring ? PRIVATE_CHAPTERS.slice(0,3) : caveProof||caveRecurring ? PRIVATE_CHAPTERS.slice(0,2) : PRIVATE_CHAPTERS;
for(const [index,chapter] of scoped.entries()){
  if(!chapterAvailable(slot.progress,chapter,"standard"))break;
  attempted.push(chapter);
  slot=playCampaignChapter(slot,chapter,crossProof&&chapter==="cavern"?caveStandardSeed:castleProof&&chapter==="castle"?castleStandardSeed:4029+index,index);
}
if(crossProof){
  assert.equal(attempted.join(","),scoped.join(","));
  if(!chapterAvailable(slot.progress,crossChapter,"endless")){
    write("admission-denied",{attempted,results:slot.progress.results,unavailable:crossChapter,spentProfileHasNoSeededResults:true});
    throw new Error("Actual prior matches did not earn three stars: "+crossChapter);
  }
  slot=playCampaignChapter(slot,crossChapter,crossSeed,attempted.length,"endless");
  assert.equal(slot.progress.results.at(-1)?.supportedStop,expectedFence,"report the legitimate death if the ordinary scripted attempt loses");
}
write("tour",{attempted,results:slot.progress.results,revision:slot.revision,caveProof,gardenProof,castleProof,recurringProof,gardenRecurring,
  allFourAttempted:attempted.length===4, spentProfileHasNoSeededResults:true,
  mode:"real native fixed 60Hz, no rendering or human play; stop if a legitimate result fails to unlock next"});
