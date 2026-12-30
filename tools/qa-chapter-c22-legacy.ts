import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {blank} from "../src/core/campaign";
import {createRun} from "../src/core/create";
import {createChapterRun} from "../src/core/chapterProgress";
import {CHAPTER_C22_CARD_POOL} from "../src/core/chapterCardEdition";
import {chapterCrossStop,chapterModeScope,recurringModeFor} from "../src/core/chapterRules";
import {chapterSettlementCue} from "../src/core/chapterFeedbackCues";
import {placeDrop} from "../src/core/drops";
import {director,spawn} from "../src/core/director";
import {newWave} from "../src/core/waves";
import {forestMirrorRoll} from "../src/core/forestMirrorCard";
import {decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot} from "../src/services/expeditionStorage";

const [receiving,donor,cave,garden,castle,single]=process.argv.slice(2).map(p=>resolve(p));
const head=(root:string)=>execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
const base=head(receiving), source=head(donor);
assert.equal(base,"37a4295d5a90c3cd3de5b92a4d8927d4545922cc");
assert.equal(source,"080b35eb94272bdb20ec24ed01eb8f9d1a2a251e");
const load=(root:string,name:string)=>import(pathToFileURL(join(root,"src",name+".ts")).href);
const [priorWorld,priorStorage,priorChapter,priorCreate,priorMarket,priorCampaign,priorRules,priorCues]=await Promise.all([
  "core/world","services/expeditionStorage","core/chapterProgress","core/create","core/market","core/campaign","core/chapterRules","core/chapterFeedbackCues",
].map(p=>load(receiving,p)));
const [donorWorld,donorStorage,donorDrops,donorDirector,donorWaves]=await Promise.all([
  "core/world","services/expeditionStorage","core/drops","core/director","core/waves",
].map(p=>load(donor,p)));
const lane="chapters-c22" as const;
const digest=(s:string|Buffer)=>createHash("sha256").update(s).digest("hex");
const id=(n:number)=>n.toString(16).padStart(32,"0");
const idle={x:0,y:0,aim:{x:2010,y:1810}};
const encode=(s:unknown)=>JSON.stringify(s);
function equal(a:unknown,b:unknown,label:string) {assert.equal(encode(a),encode(b),label);}
const cases=[] as Record<string,unknown>[];
const capChecks=[] as Record<string,unknown>[];
let comparedFrames=0;

function drive(a:World,b:World,label:string,steps:number,fixed=false){
  if(a.s.chapterQa===1)a.chapterFeedback=new Set();
  if(b.s.chapterQa===1)b.chapterFeedback=new Set();
  const cues=new Set<string>();
  equal(a.s,b.s,label+" initial");
  for(let i=0;i<steps;i++){
    if(a.s.phase==="upgrade"&&a.s.choices[0])assert.equal(a.choose(a.s.choices[0]),b.choose(b.s.choices[0]!));
    if(a.s.phase==="dying"||a.s.phase==="reviving")assert.equal(a.advancePresentation(1/60),b.advancePresentation(1/60));
    else if(a.s.phase==="revive")assert.equal(a.revive(),b.revive());
    else {
      const input=fixed?idle:{x:i%142<71?1:-1,y:i%105<52?0:1,aim:{x:1970+i%221,y:1870+i%121},
        skills:[i%87===0,i%121===0,i%177===0],dash:i%151===0};
      a.step(1/60,input);b.step(1/60,input);
    }
    equal(a.s,b.s,label+" frame "+i);
    equal([...(a.chapterFeedback??[])],[...(b.chapterFeedback??[])],label+" feedback "+i);
    for(const cue of b.chapterFeedback??[])cues.add(cue);
    a.chapterFeedback?.clear();b.chapterFeedback?.clear();
  }
  comparedFrames+=steps;
  cases.push({label,steps,end:digest(encode(b.s)),wave:b.s.wave?.number, phase:b.s.phase,cues:[...cues]});
}

const binds=[
  {name:"cavern",path:cave,prefix:"cavern-series-natural-r1.cavern-recurring.",phases:["wave24","active25","active30","active35","active55","active70","prelimit","settled"],cap:70},
  {name:"garden",path:garden,prefix:"run.garden-recurring.",phases:["wave24","active25","active30","active35","active55","active70","prelimit","settled"],cap:70},
  {name:"castle",path:castle,prefix:"",phases:["active25","active30","active35","first-twin","prelimit","settled"],cap:35},
];
function checkArchive(label:string,file:string,cap?:number,enteredFinal=false){
  const bytes=readFileSync(file);
  const raw=JSON.parse(bytes.toString("utf8"));
  const old=priorStorage.decodeChapterSlot(structuredClone(raw));
  const a=decodeChapterSlot(structuredClone(raw));
  const b=decodeChapterSlot(structuredClone(raw),lane);
  equal(old,a,label+" original DB lane");
  equal(old,b,label+" C22 compatible codec");
  assert.ok(old.current&&a.current&&b.current);
  assert.equal(b.current.chapterCardPool,undefined);
  const aw=new priorWorld.World(structuredClone(old.current)),bw=new World(structuredClone(b.current));
  drive(aw,bw,label,enteredFinal?150:240,enteredFinal);
  Object.assign(cases.at(-1)!,{inputSHA:digest(bytes)});
  if(!enteredFinal) return;
  const stop=chapterCrossStop(bw.s);
  assert.ok(stop&&cap);
  assert.equal(bw.s.wave?.number,cap);
  assert.equal(bw.s.stats.bosses,cap/5);
  const later=nextChapterSlot(b,b.revision,{kind:"settle",run:bw.s},lane);
  const oldLater=priorStorage.nextChapterSlot(old,old.revision,{kind:"settle",run:aw.s});
  equal(oldLater,later,label+" one settlement");
  const r=later.progress.results.at(-1)!;
  assert.equal(r.stars,0);assert.equal(r.victory,false);assert.equal(r.supportedStop,stop);
  assert.equal(r.bosses,cap/5);
  assert.equal(chapterSettlementCue(b.progress.results,later.progress.results,r.id),"victory");
  assert.equal(priorCues.chapterSettlementCue(old.progress.results,oldLater.progress.results,r.id),"victory");
  assert.equal(chapterSettlementCue(later.progress.results,later.progress.results,r.id),undefined);
  assert.equal(nextChapterSlot(later,later.revision,{kind:"settle",run:bw.s},lane),later);
  assert.throws(()=>nextChapterSlot(later,later.revision,{kind:"restore-backup"},lane));
  equal(decodeChapterSlot(JSON.parse(encode(later)),lane),later,label+" terminal reopen");
  const forged=structuredClone(later);
  forged.progress.results.at(-1)!.bosses++;
  assert.throws(()=>decodeChapterSlot(forged,lane));
  capChecks.push({label,wave:cap,bosses:r.bosses,stop,starAward:r.stars,settlementCue:"victory",notReplayable:true});
}
for(const group of binds)for(const phase of group.phases)checkArchive(
  group.name+"-"+phase,join(group.path,group.prefix+phase+".json"),group.cap,phase==="prelimit");
for(const [name,prefix] of [["cavern","cave-real3.cavern-endless"],["garden","garden-real4.garden-endless"],["castle","castle-real1.castle-endless"]]){
  for(const phase of ["active25","settled"])checkArchive(name+"-old-single-"+phase,join(single,prefix+"."+phase+".json"));
}
const modes=["standard","endless"] as const;
const chapterHeroes=["ranger","warrior","forest-luna","forest-meilu","forest-feiye"] as const;
for(const [m,name] of (["forest","cavern","garden","castle"] as const).entries())for(const [h,hero] of chapterHeroes.entries())
  for(const mode of modes)for(const available of [true,false]){
    const round=recurringModeFor(name,hero,mode);
    assert.equal(round,priorRules.recurringModeFor(name,hero,mode));
    assert.equal(chapterModeScope(name,hero,mode,available,round),priorRules.chapterModeScope(name,hero,mode,available,round));
    if(round)assert.match(chapterModeScope(name,hero,mode,available,round),new RegExp("第"+(m===3?35:70)+"波"));
  }

for(const [i,role] of chapterHeroes.entries()){
  const a=priorChapter.createChapterRun(priorChapter.freshChapterProgress(),"forest",role,"standard",5010+i*11,id(i+60));
  const b=createChapterRun(emptyChapterSlot().progress,"forest",role,"standard",5010+i*11,id(i+60));
  assert.equal(b.chapterCardPool,undefined);
  drive(new priorWorld.World(a),new World(b),"unmarked-forest-"+role,480);
}
for(const [mi,map] of (["forest","cavern","garden","eclipse"] as const).entries())
  for(const [ri,role] of (["ranger","knight","mage"] as const).entries()){
  const seed=9001+mi*619+ri*29;
  const profile=(p:ReturnType<typeof blank>)=>({version:1 as const,records:[],unlocks:[],best:0,progress:p});
  const older=profile(priorCampaign.blank()),newer=profile(blank());
  Object.assign(older.progress.stars,{forest:3,cavern:3,garden:3});
  Object.assign(newer.progress.stars,{forest:3,cavern:3,garden:3});
  const a=new priorWorld.World(priorMarket.begin(priorCreate.createRun("standard",role,seed,undefined,"ward",map),older));
  const b=new World(begin(createRun("standard",role,seed,undefined,"ward",map),newer));
  assert.equal(a.chapterFeedback,undefined);
  assert.equal(b.chapterFeedback,undefined);
  drive(a,b,"ordinary-"+map+"-"+role,600);
}

const incoming=(w:World)=>{const p=w.s.player;
  assert.ok(w.shoot({x:p.x+32,y:p.y},{x:-1,y:0},20,"enemy","crawler",true,{status:"slow"}));
};
const dt=.05;
function prepare(w:World){
  const q=w.s.wave!;q.processed=q.spawned=q.budget;q.status="active";q.announced=true;
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=1000;
}
function make(slotApi:Pick<typeof import("../src/services/expeditionStorage"),"emptyChapterSlot"|"nextChapterSlot"|"decodeChapterRun">,w:typeof World,role:"ranger"|"warrior",seed:number){
  const start=slotApi.nextChapterSlot(slotApi.emptyChapterSlot(),0,
    {kind:"start",chapter:"forest",hero:role,mode:"standard",seed,id:id(4000+seed),cardPool:CHAPTER_C22_CARD_POOL},lane);
  return {world:new w(slotApi.decodeChapterRun(start.current!,lane)),slot:start};
}
function save(api:typeof import("../src/services/expeditionStorage"),start:ChapterSlot,w:World){
  return api.decodeChapterSlot(JSON.parse(encode(api.nextChapterSlot(start,start.revision,{kind:"save",run:w.s},lane))),lane);
}
const marked=[];
for(const [card,role] of [["life_overflow","warrior"],["reflection","ranger"],["one_life","warrior"]] as const){
  let chosen=false;
  for(let seed=1;seed<=600;seed++){
    if(card==="reflection"&&!forestMirrorRoll(seed,1))continue;
    const a=make(donorStorage,donorWorld.World,role,seed),b=make({emptyChapterSlot,nextChapterSlot,decodeChapterRun},World,role,seed);
    if(card==="one_life"){
      for(const [w,modules] of [[a.world,[donorDirector.director,donorWaves.newWave]],[b.world,[director,newWave]]] as const){
        const s=w.s;s.wave=modules[1](5,s.time);modules[0](w,1/60);
        const boss=s.enemies.find(e=>e.bossOrdinal===1)!;assert.equal(boss.kind,"warden");
        prepare(w);w.damage(boss,1e8,"qa-source-pair",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
        w.step(dt,idle);
        while(s.phase==="upgrade")assert.ok(w.choose(s.choices.find(c=>!["one_life","soul_return","life_overflow","reflection"].includes(c))??s.choices[0]!));
        assert.equal(s.revival?.remaining,1);
      }
    }
    prepare(a.world);prepare(b.world);
    donorDrops.placeDrop(a.world.s,a.world.s.player,"positive",1);
    placeDrop(b.world.s,b.world.s.player,"positive",1);
    a.world.step(dt,idle);b.world.step(dt,idle);
    equal(a.world.s,b.world.s,card+" same weighted direct draw "+seed);
    if(!b.world.s.choices.includes(card))continue;
    assert.ok(a.world.choose(card));assert.ok(b.world.choose(card));
    a.world.chapterFeedback=new Set();b.world.chapterFeedback=new Set();
    for(let n=0;n<22;n++){a.world.step(dt,idle);b.world.step(dt,idle);}
    for(const side of [a,b]){
      const w=side.world,p=w.s.player;
      if(card==="life_overflow"){w.heal(300);assert.ok(w.cast(1,idle.aim));w.hurt(150);assert.ok(w.s.journey?.growth?.overflowShield);}
      if(card==="one_life"){w.hurt(1e8);assert.equal(w.s.phase,"dying");}
      if(card==="reflection"){
        const makeTarget=side===a?donorDirector.spawn:spawn;
        const e=makeTarget(w,"crawler",{x:p.x+145,y:p.y})!;e.hp=e.maxHp=600;e.speed=0;
        incoming(w);w.step(dt,idle);assert.equal(w.s.journey?.growth?.mirrorContacts,1);
      }
    }
    equal(a.world.s,b.world.s,card+" paid effect");
    equal([...a.world.chapterFeedback],[...b.world.chapterFeedback],card+" exact D8");
    const oldSave=save(donorStorage,a.slot,a.world);
    const newSave=decodeChapterSlot(JSON.parse(encode(nextChapterSlot(b.slot,b.slot.revision,{kind:"save",run:b.world.s},lane))),lane);
    equal(oldSave,newSave,card+" same owned save");
    assert.throws(()=>decodeChapterSlot(newSave));
    const ar=new donorWorld.World(oldSave.current!),br=new World(newSave.current!);
    drive(ar,br,"marked-reopening-"+card,280,true);
    if(card==="reflection")assert.equal(br.s.stats.bySource.reflection,60);
    if(card==="one_life"){assert.equal(br.s.player.hp,1);assert.equal(br.s.revival?.used,1);}
    if(card==="life_overflow")assert.ok(br.s.journey?.growth?.overflowShield);
    marked.push({card,role,seed,equalOnReopen:true,source:source.slice(0,7),archive:digest(encode(newSave))});
    chosen=true;break;
  }
  assert.ok(chosen,"no legal weighted entry for "+card);
}
console.log(JSON.stringify({baseline:base,cardDonor:source,origin:"Previously generated natural non-user checkpoint envelopes plus fixed seeded real World transactions. No browser or distribution.",
  comparedFrames,uiScopeComparisons:80,capChecks,marked,cases},null,2));
