import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {buyChapterWeapon,chapterWeaponQuotes} from "../src/core/chapterUniversalShop";
import {World} from "../src/core/world";
import type {Input,Run} from "../src/core/types";
import {decodeChapterRun,decodeChapterSlot,emptyChapterSlot,nextChapterSlot,type ChapterSlot} from "../src/services/expeditionStorage";
import {decodeForestLedger,emptyForestLedger,transitionForestWithCampaign} from "../src/services/chapterForestContinuation";

const requested=process.argv[2], seedArg=process.argv[3];
assert.ok(requested,"Usage: tsx tools/qa-chapter-universal-shop.ts NEW-OUTPUT-DIRECTORY [fixed seed]");
const chosen=seedArg===undefined?undefined:Number(seedArg);
assert.ok(chosen===undefined||Number.isSafeInteger(chosen)&&chosen>=1&&chosen<=0xffffffff);
const lane="chapters-v2" as const, targets=["universal_orbital_satellite","universal_smite"] as const;
const change=(slot:ChapterSlot,s:Run)=>nextChapterSlot(slot,slot.revision,{kind:"save",run:s},lane);
const read=(s:Run)=>new World(decodeChapterRun(JSON.parse(JSON.stringify(s)),lane));
const input={x:0,y:0};
const dt=1/60;
function natural(seed:number){
 const empty=emptyChapterSlot(),start=nextChapterSlot(empty,0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed,id:seed.toString(16).padStart(32,"0")},lane);
 const l=transitionForestWithCampaign(empty,start,emptyForestLedger(),"start"), w=read(start.current!);
 const honestChoices:string[]=[];
 for(let tick=0;tick<60*115;tick++){
  const s=w.s;
  if(s.phase==="upgrade"){
   const card=targets.find(x=>s.choices.includes(x));
   if(card&&s.journey!.gold>=180){
    const pending=change(start,s);
    assert.ok(w.choose(card));assert.equal(s.player.upgrades[card],1);
    while(s.phase==="upgrade"&&s.choices.length)assert.ok(w.choose(s.choices[0]));
    const ready=change(pending,s);
    return {seed,card,tick,honestChoices,start,pending,ready,l};
   }
   const selected=s.choices[0];assert.ok(w.choose(selected));honestChoices.push(selected);
  }
  if(s.phase!=="playing")return;
  const nearby=s.enemies.find(e=>e.hp>0&&Math.hypot(e.x-s.player.x,e.y-s.player.y)<480);
  w.step(dt,{...input,aim:nearby,skills:[!!nearby&&s.player.cooldowns[0]<=0,false,false]});
 }
}
const seeds=chosen!==undefined?[chosen]:[6,1,27,13,33,42,...Array.from({length:32},(_,i)=>i+1).filter(x=>![6,1,27,13].includes(x))];
let run:ReturnType<typeof natural>;
for(const seed of seeds){run=natural(seed);if(run)break;}
assert.ok(run,"No honest eligible card found in the stated seed range");
const {seed,card,tick,honestChoices,start,pending,ready,l}=run;
const a=read(ready.current!), b=read(ready.current!);
const [quote]=chapterWeaponQuotes(b.s).filter(q=>q.id===(card==="universal_smite"?"smite":"orbitalSatellite"));
assert.ok(quote?.affordable&&quote.tier===1&&quote.cost===180);
assert.ok(buyChapterWeapon(b.s,quote));
assert.equal(buyChapterWeapon(b.s,quote),false);
const upgraded=change(ready,b.s);
assert.equal(a.s.journey!.gold-b.s.journey!.gold,180);
assert.equal(chapterWeaponQuotes(decodeChapterRun(upgraded.current!,lane)).find(x=>x.id===quote.id)?.tier,2);
type Hit={wave:number;at:number;id:number;kind:string;raw:number;hpBefore:number;hpAfter:number;credited:number};
function hits(w:World,frames:number,move:(s:Run)=>Input,limit=4){
 const native=w.damage,events:Hit[]=[];
 w.damage=function(e,raw,source,...args){
  const hpBefore=e.hp,previous=w.s.stats.bySource[card]??0;
  native.call(w,e,raw,source,...args);
  const credited=(w.s.stats.bySource[card]??0)-previous;
  if(source===card&&events.length<16)events.push({wave:w.s.wave!.number,at:w.s.time,id:e.id,kind:e.kind,raw,hpBefore,hpAfter:e.hp,credited});
 };
 try{
  for(let i=0;i<frames;i++){
   const s=w.s;
   if(s.phase==="upgrade"){if(!w.choose(s.choices[0]))break;}
   if(s.phase!=="playing")break;
   w.step(dt,move(s));
   if(events.length>=limit)break;
  }
 }finally{w.damage=native;}
 return events;
}
const comparison=[hits(a,600,()=>input),hits(b,600,()=>input)];
assert.ok(comparison.every(x=>x.length),"Native equipped weapon did not attack");
const [first,second]=comparison.map(events=>events[0]);
assert.equal(first.id,second.id);
assert.equal(first.at,second.at);
assert.ok(Math.abs(second.raw-first.raw*1.1)<1e-8&&first.credited>0&&second.credited>0);

// Find a stronger, naturally spawned target. Do not count extra overkill damage as extra credited damage.
function moveNear(s:Run):Input{
 const boss=s.enemies.find(e=>e.hp>115&&!e.forestTarget&&e.bossOrdinal!==undefined);
 const p=s.player, f=boss&&Math.hypot(boss.x-p.x,boss.y-p.y);
 return boss&&f&&f>270&&f<950?{x:(boss.x-p.x)/f,y:(boss.y-p.y)/f,aim:boss}:input;
}
function actualHeavy(){
 const native=read(ready.current!);
 for(let i=0;i<60*125;i++){
  const s=native.s;
  if(s.phase==="upgrade"){if(!native.choose(s.choices[0]))break;}
  if(s.phase!=="playing")break;
  const thick=s.enemies.some(e=>e.hp>115&&!e.forestTarget&&Math.hypot(e.x-s.player.x,e.y-s.player.y)<500);
  if(i%23===0&&thick){
   const left=read(s),right=read(s);
   const q=chapterWeaponQuotes(right.s).find(q=>q.id===quote.id)!;
   assert.ok(buyChapterWeapon(right.s,q));
   const control=hits(left,79,moveNear,10),treatment=hits(right,79,moveNear,10);
   for(const x of control){
    const y=treatment.find(z=>z.id===x.id&&z.at===x.at&&z.hpBefore===x.hpBefore&&z.credited>x.credited+1e-4&&Math.abs(z.raw-x.raw*1.1)<1e-8);
    if(y)return {checkpoint:change(ready,s),worldStepsAfterAward:i,one:x,two:y};
   }
  }
  native.step(dt,moveNear(s));
 }
}
const heavy=actualHeavy();
assert.ok(heavy,"No same-target increase on the natural tougher-target route");
const folder=resolve(requested);mkdirSync(folder);
for(const [name,campaign] of [["natural-pending",pending],["natural-one",ready],["natural-two",upgraded],["natural-heavy-one",heavy.checkpoint]] as const){
 const pair={campaign:decodeChapterSlot(JSON.parse(JSON.stringify(campaign)),lane),
   continuation:decodeForestLedger(campaign,l,v=>decodeChapterRun(v,lane))};
 writeFileSync(resolve(folder,name+".json"),JSON.stringify(pair)+"\n",{flag:"wx"});
}
const report={seed,card,worldStepsFromWaveOne:tick,noInjectedLootTimePositionGoldOrStars:true,priorChoices:honestChoices,
 pending:{wave:pending.current!.wave!.number,seconds:pending.current!.time,kills:pending.current!.stats.kills,
   level:pending.current!.player.level,offers:pending.current!.choices,offerSource:pending.current!.journey?.growth?.offers?.source,gold:pending.current!.journey!.gold},
 one:{revision:ready.revision,gold:ready.current!.journey!.gold,tier:1},
 two:{revision:upgraded.revision,gold:upgraded.current!.journey!.gold,tier:2},
 naturalAttackComparison:comparison,heavyTarget:{worldStepsAfterAward:heavy.worldStepsAfterAward,one:heavy.one,two:heavy.two},
 note:"No state/monster/loot edits. Compared first actual source attacks, real target health/credited damage as well as raw hit. Browser proof separate."};
writeFileSync(resolve(folder,"natural-receipt.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify(report,null,2));
