import {expect,it} from "vitest";
import {chapterAvailable} from "../src/core/chapterProgress";
import {CASTLE_25_FENCE,CROSS_CHAPTER_FENCE,chapterModeScope,type ChapterHero} from "../src/core/chapterRules";
import {decodeChapterRun,decodeChapterSlot,nextChapterSlot,emptyChapterSlot,type ChapterSlot} from "../src/services/expeditionStorage";
import {createCastleBossQaRun} from "../src/core/castleBossQaFixture";
import {decodeCastleBossQa} from "../src/services/castleBossQaStorage";
import {decodeCavernQa} from "../src/services/cavernQaStorage";
import {decodeGardenQa} from "../src/services/gardenQaStorage";
import {validateRun,saveRun,finishRun} from "../src/services/storage";
import {newWave} from "../src/core/waves";
import {selectEncounter} from "../src/core/endlessEncounterSchedule";
import {hasCavernBossContext} from "../src/core/cavernWorld";
import {prismPath} from "../src/core/cavernQueen";
import {twinLinkVisible} from "../src/core/cavernTwins";
import {World} from "../src/core/world";
import {existsSync,readFileSync} from "node:fs";
import {CASTLE_QA_VISUALS,CAVERN_QA_VISUALS,GARDEN_QA_VISUALS,VISUALS} from "../src/data/visuals";
import {chapterEncounterArtKeys,cross25BodyArt} from "../src/render/cross25Art";
import {artTasks} from "../src/render/prepareArt";
import {CASTLE_PILLARS} from "../src/data/castleMap";
import {worldCastleNotices} from "../src/core/castleBossWorld";
import {encounterPool,type EncounterId} from "../src/data/endlessEncounterRoster";
import {distance,segmentDistance} from "../src/core/math";
import type {Run} from "../src/core/types";

const id="8".repeat(32);
/** Controlled test-only rank/early checkpoint; no live entry, score, time or actor is forged by the product. */
function gateFixture(stars:2|3=3){
 const slot=emptyChapterSlot();
 slot.progress.results=(["forest","cavern","garden","castle"] as const).map((chapter,i)=>({
   id:String(i+1).repeat(32),chapter,hero:"ranger",mode:"standard",victory:true,
   stars:chapter==="castle"?stars:1,bosses:chapter==="castle"?4:0,deaths:chapter==="castle"&&stars===3?0:1,seconds:797,
 }));
 return slot;
}
function openCastle(seed:number,hero:ChapterHero="ranger"){
 return nextChapterSlot(gateFixture(),0,{kind:"start",chapter:"castle",hero,mode:"endless",seed,id});
}
function createCastle25QaRun(seed:number,hero:ChapterHero="ranger"){
 const s=decodeChapterRun(openCastle(seed,hero).current),w=s.wave=newWave(24,0);
 w.status="active";w.processed=w.spawned=w.budget;w.announced=true;
 s.time=w.duration-.12;s.bossIndex=4;s.stats.bosses=4;
 s.player.invincible=40;s.player.weaponTimers.bow=1000;
 return s;
}
function tick(w:World,input={x:0,y:0,aim:{x:1800,y:1800}}){
 for(let attempts=0;w.s.phase==="upgrade";attempts++){
  expect(attempts).toBeLessThan(20);
  expect(w.choose(w.s.choices[0])).toBe(true);
 }
 w.step(1/60,input);
}
const dt=1/60,input={x:0,y:0,aim:{x:1800,y:1800}};
const reopen=(value:unknown)=>decodeChapterRun(JSON.parse(JSON.stringify(value)));
function seedFor(id:EncounterId){
 for(let s=1;s<1024;s++)if(selectEncounter("castle","endless",s,5)?.encounter.id===id)return s;
 throw new Error("No exact seed");
}
function at25(id:EncounterId){
 const first=new World(reopen(createCastle25QaRun(seedFor(id))));
 for(let f=0;f<180;f++)tick(first,input);
 expect(first.s.wave?.number).toBe(24);expect(first.s.bossIndex).toBe(4);
 const prior=JSON.stringify(first.s);
 const w=new World(reopen(first.s));
 for(let f=0;f<235&&w.s.bossIndex<5;f++){
  tick(w,input);tick(first,input);
 }
 const over=w.s;
 expect(first.s.environment?.castleBell).toEqual(over.environment?.castleBell);
 expect(over.stats.bosses).toBe(4);
 expect(over.wave?.number).toBe(25);expect(over.bossIndex).toBe(5);
 expect(over.castle25?.schedule.active?.encounter).toBe(id);
 expect(over.castle25?.schedule.active).toEqual(first.s.castle25?.schedule.active);
 expect(over.rng).toBe(first.s.rng);
 return {w,prior,group:over.enemies.filter(e=>e.bossOrdinal===5)};
}
for(const e of encounterPool("castle"))it("naturally selects "+e.id+" in real Castle World, not a borrowed map marker",()=>{
 const {w,group}=at25(e.id),s=w.s;
 expect(s.environment?.mapId).toBe("castle");expect(s.cavernQa).toBeUndefined();expect(s.gardenQa).toBeUndefined();expect(s.ruleset).toBe("forest-sample-v1");
 expect(group.map(x=>x.kind)).toEqual(e.members);
 for(const x of group){
  expect(s.rocks.every(r=>distance(r,x)>=x.r+r.r-.01)).toBe(true);
  expect(s.rocks.every(r=>segmentDistance(r,s.player,x)>r.r+18)).toBe(true);
 }
 const ids=group.map(x=>x.id);
 const beforeArt=JSON.stringify(s),keys=chapterEncounterArtKeys(s);
 expect(JSON.stringify(s)).toBe(beforeArt);
 expect(keys.filter(x=>x.split(".").length===3)).toEqual(group.map(member=>e.home+".enemy."+member.kind));
 const registry={...VISUALS,...CAVERN_QA_VISUALS,...GARDEN_QA_VISUALS,...CASTLE_QA_VISUALS};
 for(const key of keys){
  const file=registry[key];
  expect(file).toBeDefined();
  const folder=["garden-qa/","cavern-qa/","castle-boss-qa/"].some(x=>file.startsWith(x))?"qa/assets/":"public/assets/";
  expect(existsSync(folder+file)).toBe(true);
  expect(readFileSync(folder+file).subarray(8,12).toString()).toBe("WEBP");
 }
 const textures={exists:()=>false} as Parameters<typeof artTasks>[0];
 const queued=artTasks(textures,false,false,false,new Set(keys));
 expect(queued.map(x=>x.name).sort()).toEqual(keys.map(k=>registry[k]).sort());
 expect(artTasks(textures).some(x=>/^(garden-qa|cavern-qa|castle-boss-qa)\//.test(x.name))).toBe(false);
 for(const e of group){
  const base=encounterPool("castle").find(row=>row.members.includes(e.kind))!.home+".enemy."+e.kind,canDraw=(k:string)=>keys.includes(k);
  expect(cross25BodyArt(s,e,canDraw)).toBe(base);
  expect(cross25BodyArt(s,{...e,id:e.id+4100},canDraw)).toBeUndefined();
  expect(cross25BodyArt(s,e,()=>false)).toBeUndefined();
 }
 for(let f=0;f<72;f++)tick(w,input);
 const current=reopen(s);
 expect(current.enemies.filter(x=>x.bossOrdinal===5).map(x=>x.id)).toEqual(ids);
 const lead=current.enemies.find(x=>x.id===ids[0])!;
 if(e.home==="forest")expect(lead.forestBoss?.initialized).toBe(true);
 if(e.home==="cavern")expect(hasCavernBossContext(current,lead.id)).toBe(true);
 if(e.id==="twins")expect(lead.cavernTwin?.partner).toBe(ids[1]);
 if(e.id==="crystalQueen")expect(lead.cavernQueen).toBeDefined();
 if(e.id==="mimi"||e.id==="pudding")expect(lead.gardenBoss?.kind).toBe(e.id);
 if(e.id==="nicole")expect(lead.gardenNicole?.id).toBe(lead.id);
 if(e.id==="aili")expect(lead.gardenAili?.id).toBe(lead.id);
 if(e.id==="eina"||e.id==="shion")expect(lead.castleBoss?.kind).toBe(e.id);
 if(e.id==="mia"||e.id==="selena")expect(lead.castleLate?.kind).toBe(e.id);
 const pillars=s.rocks.filter(x=>!x.cavernObstacle).map(x=>[x.x,x.y,x.r]);
 for(const id of ids){
   const target=s.enemies.find(x=>x.id===id)!;
   w.damage(target,1e9,"bow",false,w.s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
   tick(w,input);
 }
 expect(s.stats.bosses).toBe(5);
 expect(s.castle25?.cleared?.receipt.encounter).toBe(e.id);
 expect(s.rocks.filter(x=>!x.cavernObstacle).map(x=>[x.x,x.y,x.r])).toEqual(pillars);
 expect(s.rocks.every(x=>!x.cavernObstacle)).toBe(true);
 expect(s.enemies.every(x=>!x.gardenProp&&!x.gardenFood&&!x.castleProp&&!x.forestTarget)).toBe(true);
 expect(reopen(s).castle25?.cleared?.bosses).toBe(5);
 expect(s.victoryClaimed).not.toBe(true);
 expect(chapterEncounterArtKeys(s)).toEqual([]);
 const rewards={bosses:s.stats.bosses,xp:s.player.xp};
 tick(w,input);
 expect({bosses:s.stats.bosses,xp:s.player.xp}).toEqual(rewards);


});

it("rejects old castle, empty and foreign slots bidirectionally before recording a formal outcome",()=>{
 const old=createCastleBossQaRun(0),now=createCastle25QaRun(123);
 expect(()=>decodeCastleBossQa(old)).not.toThrow();
 expect(()=>reopen(old)).toThrow();
 expect(()=>decodeCastleBossQa(now)).toThrow();
 expect(()=>decodeCavernQa(now)).toThrow();
 expect(()=>saveRun(now)).toThrow();
 expect(()=>finishRun(now,{} as never)).toThrow();
 expect(()=>decodeGardenQa(now)).toThrow();
 for(const changed of [{...now,gardenQa:1},{...now,castleBossQa:1},{...now,ruleset:undefined}])
  expect(()=>reopen(changed)).toThrow();
});
it("refuses a real pillar-bound position without consuming the Cave twin draw; resumes with original clock and IDs",()=>{
 const {w}=at25("twins"); // independent witness of the eventual selection
 const run=new World(reopen(createCastle25QaRun(seedFor("twins"))));
 const origin={x:run.s.player.x,y:run.s.player.y};
 const p=CASTLE_PILLARS[0];
 // Setup exactly in a disallowed capsule next to an unchanged, authored pillar.
 Object.assign(run.s.player,{x:p.x+p.r+17,y:p.y});
 for(let i=0;i<425&&run.s.wave?.number!==25;i++)run.step(dt,input);
 const s=run.s;
 expect(s.castle25?.waiting).toBe("placement");
 expect(s.bossIndex).toBe(4);
 expect(s.enemies.length).toBe(0);
 const originalRng=s.rng,originalId=s.nextId;
 const recovered=new World(reopen(s));
 recovered.step(dt,input);
 expect(recovered.s.rng).toBe(originalRng);expect(recovered.s.nextId).toBe(originalId);
 expect(recovered.s.castle25?.waiting).toBe("placement");
 Object.assign(recovered.s.player,origin);
 recovered.step(dt,input);
 expect(recovered.s.castle25?.schedule.active).toEqual(w.s.castle25?.schedule.active);
});
it("keeps Castle's fixed eighteen pillars while a real borrowed Queen builds optically functioning lenses",()=>{
 const {w,group}=at25("crystalQueen"),s=w.s,e=group[0];
 const original=s.rocks.slice();
 for(let i=0;i<220&&!s.rocks.some(r=>r.cavernObstacle?.owner===e.id);i++)tick(w,input);
 const built=s.rocks.filter(r=>r.cavernObstacle?.owner===e.id);
 expect(built.length).toBeGreaterThan(1);
 expect(built.every(x=>original.every(r=>distance(r,x)>r.r+x.r))).toBe(true);
 const violet=built.find(x=>x.cavernObstacle?.kind==="violet")!,d=distance(e,violet);
 expect(prismPath(s,e,{x:(violet.x-e.x)/d,y:(violet.y-e.y)/d}).length).toBeGreaterThan(1);
 expect(reopen(s).rocks.filter(r=>!r.cavernObstacle)).toEqual(original);
 const tamper=structuredClone(s);tamper.rocks[0].r++;
 expect(()=>reopen(tamper)).toThrow();
 const foreign=structuredClone(s);foreign.rocks.at(-1)!.cavernObstacle!.owner=e.id+1;
 expect(()=>reopen(foreign)).toThrow();
});
it("uses a real Castle pillar for the same native twin beam line and movement",()=>{
 const {w,group:[a,b]}=at25("twins");
 const s=w.s,p=CASTLE_PILLARS[0];
 Object.assign(a,{x:p.x-p.r-70,y:p.y});Object.assign(b,{x:p.x+p.r+70,y:p.y});
 expect(twinLinkVisible(s,a,b)).toBe(false);
 a.cavernTwin!.beam=.7;
 tick(w,input);
 expect(a.cavernTwin?.beam).toBeUndefined();
 expect(reopen(s).rocks).toEqual(s.rocks);
});
it("Pudding's isolated food supplies never populate the Castle environment candy table",()=>{
 const {w,group:[e]}=at25("pudding"),s=w.s;
 const local=s.castle25!.sweets!;
 expect(local.length).toBeGreaterThan(1);
 expect(reopen(s).castle25!.sweets).toEqual(local);
 expect(s.environment!.candies).toEqual([]);
 const fake=structuredClone(s);fake.castle25!.sweets![0].p={...CASTLE_PILLARS[0]};
 expect(()=>reopen(fake)).toThrow();
 for(let i=0;i<240&&!e.gardenBoss?.kind;i++)tick(w,input);
 const st=e.gardenBoss!;
 if(st.kind!=="pudding")throw Error("wrong encounter");
 // Select the genuine move on the original actor, then use only the real arena kernel to resolve it.
 const candy=local[0];st.move="vacuum";st.stage="active";st.timer=1;
 st.dir={x:(candy.p.x-e.x)/distance(candy.p,e),y:(candy.p.y-e.y)/distance(candy.p,e)};
 for(let i=0;i<15&&s.castle25!.sweets!.some(x=>x.id===candy.id);i++)tick(w,input);
 expect(st.sweetsEaten).toContain(candy.id);
 expect(s.castle25!.sweets!.some(x=>x.id===candy.id)).toBe(false);
 expect(s.environment!.candies).toEqual([]);
 const p=s.player.xp;st.purse.xp=5;
 w.damage(e,1e10,"bow",false,w.s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});tick(w,input);
 expect(s.player.xp).toBeGreaterThan(p);expect(st.purse.xp).toBe(0);
 expect(s.castle25!.sweets).toBeUndefined();
 expect(reopen(s).castle25!.cleared?.receipt.encounter).toBe("pudding");
});

it("a true Nicole placed red box is a destroyable, reloadable owner prop rather than a Castle object",()=>{
 const {w,group:[e]}=at25("nicole"),s=w.s;
 for(let i=0;i<200&&!s.enemies.some(x=>x.gardenProp?.type==="box");i++)tick(w,input);
 const echo=s.enemies.find(x=>x.gardenProp?.type==="box")!,id=echo.id;
 expect(echo.gardenProp?.owner).toBe(e.id);
 const internal=echo.gardenProp!.local;
 expect(reopen(s).enemies.find(x=>x.id===id)?.gardenProp?.local).toBe(internal);
 expect(s.rocks.every(o=>distance(o,echo)>o.r+echo.r)).toBe(true);
 w.damage(echo,1234,"bow",false,w.s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
 for(let i=0;i<80;i++)tick(w,input);
 expect(e.gardenNicole?.boxes.some(x=>x.id===internal)).toBe(false);
 expect(s.enemies.some(x=>x.gardenProp?.owner===e.id&&x.gardenProp.local===internal)).toBe(false);
 expect(s.rocks).toEqual(CASTLE_PILLARS);
});
it("a true Eina paint-frame cue belongs to her receipt, is shootable, and leaves no warping Castle geometry after defeat",()=>{
 const {w,group:[e]}=at25("eina"),s=w.s;
 if(e.castleBoss?.kind!=="eina")throw Error("wrong encounter");
 // Enter the genuine portrait cast through its scheduler; the fixture grants no frame, release or collision.
 e.castleBoss.cool=0;e.castleBoss.cycle=3;
 for(let i=0;i<390&&!s.enemies.some(x=>x.castleProp?.owner===e.id);i++)tick(w,input);
 const paint=s.enemies.find(x=>x.castleProp?.owner===e.id)!;
 expect(paint?.hp).toBeGreaterThan(0);
 expect(worldCastleNotices(s).length).toBeGreaterThan(0);
 expect(s.rocks.every(o=>distance(paint,o)>=o.r+paint.r)).toBe(true);
 const restored=new World(reopen(s)),original=restored.s.enemies.find(x=>x.id===paint.id)!;
 restored.damage(original,1e8,"bow",false);
 tick(restored,input);
 expect(restored.s.enemies.some(x=>x.id===paint.id)).toBe(false);
 restored.damage(restored.s.enemies.find(x=>x.id===e.id)!,1e8,"bow",false);
 tick(restored,input);
 expect(restored.s.rocks).toEqual(CASTLE_PILLARS);
 expect(restored.s.castleTrap).toBeUndefined();
 expect(reopen(restored.s).castle25?.cleared?.bosses).toBe(5);
});

it("preserves locked stage24 archives and shows the same selected scope as the real eligibility",()=>{
 const locked=gateFixture(2),allowed=gateFixture();
 expect(chapterAvailable(locked.progress,"castle","endless")).toBe(false);
 expect(chapterModeScope("castle","ranger","endless",false)).toContain("尚未取得3星");
 expect(()=>nextChapterSlot(locked,0,{kind:"start",chapter:"castle",hero:"ranger",mode:"endless",seed:3,id})).toThrow();
 expect(chapterAvailable(allowed.progress,"castle","endless")).toBe(true);
 for(const map of ["cavern","garden","castle"] as const){
  expect(chapterModeScope(map,"ranger","endless",true)).toContain("第26波未开放");
  expect(chapterModeScope(map,"warrior","endless",true)).toContain("第24波末暂停");
 }
 expect(chapterModeScope("forest","ranger","endless",true)).not.toContain("第24波末暂停");
 const old=createCastle25QaRun(3),world=new World(old);
 old.time=old.wave!.duration;old.chapterFence=CROSS_CHAPTER_FENCE;
 const before=decodeChapterRun(old);expect(before.chapterFence).toBe(CROSS_CHAPTER_FENCE);expect(before.castle25).toBeUndefined();
 const candidate=new World(before);
 candidate.step(0,input);expect(before.chapterFence).toBe(CROSS_CHAPTER_FENCE);
 candidate.step(dt,input);expect(before.castle25?.schedule.active?.encounter).toBe("pudding");
 expect(old.chapterFence).toBe(CROSS_CHAPTER_FENCE);
 const another=new World(createCastle25QaRun(3,"warrior"));
 for(let i=0;i<420;i++)tick(another,input);
 expect(another.s.wave?.number).toBe(24);
 expect(another.s.chapterFence).toBe(CROSS_CHAPTER_FENCE);
});

it("restores a half-defeated pair and writes just one terminal no-star record, then never advances",()=>{
 const {w,group:[a,b]}=at25("twins"),s=w.s;
 let slot=openCastle(s.seed);
 const save=(run:Run)=>decodeChapterSlot(nextChapterSlot(slot,slot.revision,{kind:"save",run}));
 slot=save(s);
 const firstGold=s.journey!.gold;
 w.damage(a,1e8,"bow",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});tick(w,input);
 expect(s.castle25?.defeated).toEqual([a.id]);expect(s.stats.bosses).toBe(4);
 expect(s.journey!.gold).toBe(firstGold);
 slot=save(s);
 const after=new World(decodeChapterRun(slot.current)),t=after.s,beforeBell=t.environment!.castleBell!.elapsed;
 after.damage(t.enemies.find(e=>e.id===b.id)!,1e8,"bow",false,t.player,{kind:"hit",damageType:"skill",attackId:t.nextId++});
 tick(after,input);
 expect(t.stats.bosses).toBe(5);expect(t.castle25?.cleared?.receipt.actors.map(x=>x.id)).toEqual([a.id,b.id]);
 expect(t.environment!.castleBell!.elapsed).toBeGreaterThan(beforeBell);
 t.time=t.wave!.startedAt+t.wave!.duration;tick(after,input);
 expect(t.chapterFence).toBe(CASTLE_25_FENCE);expect(t.wave?.number).toBe(25);
 expect(()=>nextChapterSlot(slot,slot.revision,{kind:"save",run:t})).toThrow();
 const sealed=decodeChapterSlot(nextChapterSlot(slot,slot.revision,{kind:"settle",run:t}));
 expect(sealed.progress.results.at(-1)).toMatchObject({supportedStop:CASTLE_25_FENCE,stars:0,victory:false,bosses:5});
 expect(nextChapterSlot(sealed,sealed.revision,{kind:"settle",run:t})).toBe(sealed);
 expect(()=>nextChapterSlot(sealed,sealed.revision,{kind:"restore-backup"})).toThrow();
 const frozen=JSON.stringify(t);
 for(let i=0;i<180;i++)after.step(dt,{x:1,y:0,dash:true,skills:[true,true,true]});
 expect(JSON.stringify(t)).toBe(frozen);
});
