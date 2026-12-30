import assert from "node:assert/strict";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { chapterRerollQuotes, CHAPTER_REWRITE_COST, CHAPTER_TALENT_ROUTE } from "../src/core/chapterForestTalents";
import { World } from "../src/core/world";
import { changeChapterForestGrowth,decodeChapterRun,decodeChapterSlot,nextChapterSlot,type ChapterForestSnapshot } from "../src/services/expeditionStorage";
import { decodeForestLedger,forestDust,forestTalentBalance,transitionForestWithCampaign } from "../src/services/chapterForestContinuation";

// Produce a real normal-input card checkpoint from the legitimate same-version
// terminal pair emitted by qa-chapter-continuous --forest-talents.
const [, , earned, output] = process.argv;
assert.ok(earned&&output,"Pass a native *.earned.json and a new output directory.");
const raw=readFileSync(earned), starter=JSON.parse(raw.toString()), lane="chapters-v2" as const;
const decode=(r:unknown)=>decodeChapterRun(r,lane);
const campaign=decodeChapterSlot(starter.campaign,lane);
const base={campaign,continuation:decodeForestLedger(campaign,starter.continuation,decode)};
const hash=(x:Buffer|string)=>createHash("sha256").update(x).digest("hex");
assert.ok(campaign.current?.phase==="victory"&&campaign.progress.results.at(-1)?.stars===3);
assert.ok(forestDust(base.continuation)>=CHAPTER_REWRITE_COST&&!base.continuation.talents);
const dir=resolve(output);mkdirSync(dir);
const files:Record<string,string>={};
function put(name:string,value:ChapterForestSnapshot){
  const payload=JSON.stringify(value)+"\n";
  writeFileSync(resolve(dir,name+".json"),payload,{flag:"wx"});files[name]=hash(payload);
}
let trained:ChapterForestSnapshot=base;
for(const talent of CHAPTER_TALENT_ROUTE)trained=changeChapterForestGrowth(trained,{kind:"train-forest-talent",talent});
assert.deepEqual(trained.campaign.current,base.campaign.current,"No running/settled run is upgraded in place.");
assert.equal(forestTalentBalance(trained.continuation),forestDust(base.continuation)-480);
put("trained-camp",trained);
const seed=27, id=seed.toString(16).padStart(32,"0");
const created=nextChapterSlot(trained.campaign,trained.campaign.revision,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed,id},lane,trained.continuation.talents);
const l=transitionForestWithCampaign(trained.campaign,created,trained.continuation,"start"), newRun={campaign:created,continuation:l};
put("trained-fresh",newRun);
const world=new World(decode(created.current)), s=world.s;
assert.equal(s.journey?.gold,185);assert.ok(s.journey.ranks.rewrite);
const ms=1/60;
let tick=0;
while(tick<55*120&&s.phase==="playing"){
  const nearby=s.enemies.find(e=>e.hp>0&&Math.hypot(e.x-s.player.x,e.y-s.player.y)<480);
  world.step(ms,{x:0,y:0,aim:nearby,skills:[!!nearby&&s.player.cooldowns[0]<=0,false,false]});
  tick++;
}
assert.equal(s.phase,"upgrade");assert.equal(s.choices.length,3);assert.equal(s.journey.growth?.offers?.source,"level");
const pendingCampaign=nextChapterSlot(created,created.revision,{kind:"save",run:s},lane);
const pending={campaign:pendingCampaign,continuation:l};
put("natural-pending",pending);
const ctrl=decode(pending.campaign.current), options=chapterRerollQuotes(ctrl,"draw");
assert.ok(options[1]?.available&&!options[1].used);
const one=changeChapterForestGrowth(pending,{kind:"reroll-forest",quote:options[1].quote,run:ctrl,carrying:false});
const a=decode(one.campaign.current);
assert.notEqual(a.choices[1],ctrl.choices[1]);assert.equal(a.choices[0],ctrl.choices[0]);assert.equal(a.choices[2],ctrl.choices[2]);
assert.equal(a.journey?.gold,ctrl.journey?.gold);
assert.deepEqual(a.journey?.rerolled,[1]);
put("natural-single-rerolled",one);
const report={earnedInput:hash(raw),settlement:campaign.progress.results.at(-1),payout:base.continuation.standard.at(-1),
  earned:forestDust(base.continuation),spent:CHAPTER_REWRITE_COST,balance:forestTalentBalance(trained.continuation),
  noInjectedStarsDustKillsPositionsOrTime:true,newGame:{seed,id,tick,at:s.time,kills:s.stats.kills,level:s.player.level,forge:created.current?.journey?.offers},
  draw:{before:ctrl.choices,after:a.choices,spentSlots:a.journey?.rerolled,gold:a.journey?.gold,revision:one.campaign.revision},files};
writeFileSync(resolve(dir,"native-talent-receipt.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify(report,null,2));
