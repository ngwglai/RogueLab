import {writeFileSync} from "node:fs";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {COMPLETE_CHAPTER_EDITION} from "../src/core/chapterEdition";
import {chapterResult} from "../src/core/chapterProgress";
import type {Run} from "../src/core/types";
import {World} from "../src/core/world";
import {applyForestAction,canJoinForest,emptyForestLedger,forestInProgress,transitionForestWithCampaign} from "../src/services/chapterForestContinuation";
import {applyCavernAction,canJoinCavern,cavernInProgress,emptyCavernLedger,observeCavernCampaign} from "../src/services/chapterCavernContinuation";
import {applyGardenAction,canJoinGarden,gardenInProgress,emptyGardenLedger,observeGardenCampaign} from "../src/services/chapterGardenContinuation";
import {applyCastleAction,canJoinCastle,castleInProgress,emptyCastleLedger,observeCastleCampaign} from "../src/services/chapterCastleContinuation";
import {abandonChapterEdition,decodeChapterRun,emptyChapterSlot,nextChapterSlot,type ChapterEditionSnapshot} from "../src/services/expeditionStorage";

const lane="chapters-v2" as const;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const empty=():ChapterEditionSnapshot=>({campaign:emptyChapterSlot(),continuation:emptyForestLedger(),
  cavern:emptyCavernLedger(),garden:emptyGardenLedger(),castle:emptyCastleLedger()});
const decode=(r:unknown)=>decodeChapterRun(r,lane), recurring=()=>true;
const command=(runId:string)=>({kind:"abandon-chapter",runId} as const);
function start(before:ChapterEditionSnapshot,map:"forest"|"cavern"|"garden"|"castle",n:number){
  const c=before.campaign;
  const campaign=nextChapterSlot(c,c.revision,{kind:"start",chapter:map,hero:"ranger",mode:"standard",seed:4027,id:id(n)},lane);
  return {
    campaign,continuation:transitionForestWithCampaign(c,campaign,before.continuation,"start"),
    cavern:observeCavernCampaign(c,campaign,before.cavern,"start"),
    garden:observeGardenCampaign(c,campaign,before.garden,"start"),
    castle:observeCastleCampaign(c,campaign,before.castle,"start"),
  };
}
beforeEach(()=>{
  vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_EDITION",COMPLETE_CHAPTER_EDITION);
  vi.stubEnv("VITE_PROGRESS_MODE","preview");
});
afterEach(()=>vi.unstubAllEnvs());

it("abandons only the exact active ordinary run and retains an unrelated restorable backup",()=>{
  const a=start(empty(),"forest",1),b=start(a,"cavern",2),body=b.campaign.current!;
  const preserved=structuredClone(b);
  expect(()=>abandonChapterEdition(b,1,command(id(2)))).toThrow(/过期/);
  expect(()=>abandonChapterEdition(b,2,command(id(1)))).toThrow(/活跃/);
  expect(b).toEqual(preserved);
  const removed=abandonChapterEdition(b,2,command(id(2)));
  expect(removed.campaign.current).toBeUndefined();
  expect(removed.campaign.backup?.recordId).toBe(id(1));
  expect(removed.campaign.progress).toEqual(b.campaign.progress);
  expect(removed.cavern.enrolled).toBeUndefined();
  expect(removed.cavern.standard).toEqual(b.cavern.standard);
  expect(b).toEqual(preserved);
  expect(()=>abandonChapterEdition(removed,3,command(id(2)))).toThrow();
  expect(()=>nextChapterSlot(removed.campaign,3,{kind:"save",run:body},lane)).toThrow();
  expect(nextChapterSlot(removed.campaign,3,{kind:"restore-backup"},lane).current?.recordId).toBe(id(1));
});
it("cannot recover a same-id backup, cannot abandon a finished run, and is not a legacy entry",()=>{
  const b=start(empty(),"forest",33),snapshot=structuredClone(b);
  snapshot.campaign.backup=structuredClone(snapshot.campaign.current);
  const removed=abandonChapterEdition(snapshot,1,command(id(33)));
  expect(removed.campaign.backup).toBeUndefined();
  expect(()=>nextChapterSlot(removed.campaign,2,{kind:"restore-backup"},lane)).toThrow();
  const dead=structuredClone(b.campaign.current!);
  dead.player.hp=0;dead.phase="dead";dead.revival!.deaths=1;dead.time=20;
  dead.choices=[];dead.journey!.growth!.offers=undefined;
  expect(()=>abandonChapterEdition({...b,campaign:{...b.campaign,current:dead}},1,command(id(33)))).toThrow();
  vi.stubEnv("MODE","chapter-forest-v2");
  expect(()=>abandonChapterEdition(b,1,command(id(33)))).toThrow();
});

function controlledStandard(r:Run){
  const world=new World(structuredClone(r)),s=world.s,input={x:0,y:0,aim:{x:s.player.x+150,y:s.player.y}};
  for(let i=0;i<25000&&s.phase!=="victory";i++){
    while(s.phase==="upgrade"){
      const next=s.choices.find(c=>c!=="star_cut"&&c!=="one_life");
      if(!next)throw Error("Controlled run has no safe ordinary choice");
      if(!world.choose(next))throw Error("Real option was refused");
    }
    if(s.phase!=="playing")throw Error("Controlled run suffered "+s.phase+" at "+s.time);
    world.heal(s.player.maxHp);
    for(const enemy of s.enemies)
      if(enemy.hp>0&&!enemy.behavior?.rewardless&&!enemy.forestTarget)
        world.damage(enemy,1e9,"lance",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
    world.step(.05,input);
  }
  expect(chapterResult(s)).toMatchObject({stars:3,bosses:4,deaths:0,victory:true});
  return s;
}
it.each(["forest","cavern","garden","castle"] as const)("%s controlled real terminal and legal continuation can close without another payment",map=>{
  const old=start(empty(),"forest",95);
  const before=start(old,map,96);
  const active=controlledStandard(before.campaign.current!);
  const c=before.campaign,campaign=nextChapterSlot(c,c.revision,{kind:"settle",run:active},lane);
  let ended:ChapterEditionSnapshot={
    campaign,
    continuation:transitionForestWithCampaign(c,campaign,before.continuation,"settle"),
    cavern:observeCavernCampaign(c,campaign,before.cavern,"settle"),
    garden:observeGardenCampaign(c,campaign,before.garden,"settle"),
    castle:observeCastleCampaign(c,campaign,before.castle,"settle"),
  };
  if(map==="forest"){
    expect(canJoinForest(campaign,ended.continuation)).toBe(true);
    ended={...ended,continuation:applyForestAction(campaign,ended.continuation,{kind:"continue-forest"},decode)};
    expect(forestInProgress(ended.continuation)).toBe(true);
  }else if(map==="cavern"){
    expect(canJoinCavern(campaign,ended.cavern)).toBe(true);
    ended={...ended,cavern:applyCavernAction(campaign,ended.cavern,{kind:"continue-cavern"},decode,recurring)};
    expect(cavernInProgress(ended.cavern)).toBe(true);
  }else if(map==="garden"){
    expect(canJoinGarden(campaign,ended.garden)).toBe(true);
    ended={...ended,garden:applyGardenAction(campaign,ended.garden,{kind:"continue-garden"},decode,recurring)};
    expect(gardenInProgress(ended.garden)).toBe(true);
  }else{
    expect(canJoinCastle(campaign,ended.castle)).toBe(true);
    ended={...ended,castle:applyCastleAction(campaign,ended.castle,{kind:"continue-castle"},decode,recurring)};
    expect(castleInProgress(ended.castle)).toBe(true);
  }
  const copy=structuredClone(ended),out=abandonChapterEdition(ended,campaign.revision,command(id(96)));
  expect(ended).toEqual(copy);
  expect(out.campaign.current).toEqual(campaign.current);
  // Settlement's same-run pre-terminal backup is also prohibited after abandon;
  // a distinct backed-up run remains exactly as it was.
  expect(campaign.backup?.recordId).toBe(id(96));
  expect(out.campaign.backup).toBeUndefined();
  const unrelated=before.campaign.backup;
  expect(unrelated?.recordId).toBe(id(95));
  const alternate=abandonChapterEdition({...ended,campaign:{...campaign,backup:unrelated}},campaign.revision,command(id(96)));
  expect(alternate.campaign.backup).toEqual(unrelated);
  expect(out.campaign.progress.results).toEqual(campaign.progress.results);
  expect(out.continuation.standard).toEqual(ended.continuation.standard);
  expect(out.continuation.endless).toEqual(ended.continuation.endless);
  for(const key of ["cavern","garden","castle"] as const){
    expect(out[key].standard).toEqual(ended[key].standard);
    expect(out[key].receipts).toEqual(ended[key].receipts);
    expect(out[key].fresh).toEqual(ended[key].fresh);
    expect(out[key].current).toBeUndefined();
  }
  expect(out.continuation.current).toBeUndefined();
  expect(canJoinForest(out.campaign,out.continuation)).toBe(false);
  expect(canJoinCavern(out.campaign,out.cavern)).toBe(false);
  expect(canJoinGarden(out.campaign,out.garden)).toBe(false);
  expect(canJoinCastle(out.campaign,out.castle)).toBe(false);
  expect(()=>abandonChapterEdition(out,out.campaign.revision,command(id(96)))).toThrow();
},55000);

/** Builds a real release pre-terminal checkpoint for isolated browser
 * settlement proof. Export is optional, assertions run in normal unit tests. */
it("can cold-read the native frames just before a real victory and a real death",()=>{
  vi.stubEnv("VITE_PROGRESS_MODE","release");
  const victory=start(empty(),"forest",106);
  const w=new World(structuredClone(victory.campaign.current!)),s=w.s;
  const input={x:0,y:0,aim:{x:s.player.x+155,y:s.player.y}};
  let prior:Run|undefined;
  for(let i=0;i<18000&&s.phase!=="victory";i++){
    while(s.phase==="upgrade"){
      const choice=s.choices.find(id=>id!=="star_cut"&&id!=="one_life");
      expect(choice).toBeTruthy();expect(w.choose(choice!)).toBe(true);
    }
    expect(s.phase).toBe("playing");w.heal(s.player.maxHp);
    for(const enemy of s.enemies)if(enemy.hp>0&&!enemy.behavior?.rewardless&&!enemy.forestTarget)
      w.damage(enemy,1e9,"lance",false,s.player,{kind:"hit",damageType:"skill",attackId:s.nextId++});
    if(!prior&&s.wave?.number===20&&s.stats.bosses===4&&s.time>=s.wave.startedAt+s.wave.duration-.90)
      prior=structuredClone(s);
    w.step(.05,input);
  }
  expect(prior?.phase).toBe("playing");
  expect(chapterResult(s)).toMatchObject({victory:true,stars:3});
  const winSave=nextChapterSlot(victory.campaign,victory.campaign.revision,{kind:"save",run:prior!},lane);
  const defeat=start(empty(),"forest",107);
  const lost=new World(structuredClone(defeat.campaign.current!));
  const lt=lost.s;
  for(let i=0;i<80&&lt.player.invincible>0;i++)lost.step(.05,input);
  lost.hurt(1e8);
  expect(lt.phase).toBe("dying");
  const lossSave=nextChapterSlot(defeat.campaign,defeat.campaign.revision,{kind:"save",run:lt},lane);
  const archive=(before:ChapterEditionSnapshot,campaign:ChapterEditionSnapshot["campaign"])=>({
    campaign,"forest-continuation-v1":transitionForestWithCampaign(before.campaign,campaign,before.continuation,"save"),
  });
  if(process.env.ROGUELAB_V04_WITNESSES)
    writeFileSync(process.env.ROGUELAB_V04_WITNESSES,JSON.stringify({win:archive(victory,winSave),loss:archive(defeat,lossSave)}));
},26000);
