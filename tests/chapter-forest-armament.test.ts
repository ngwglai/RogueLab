import {describe,expect,it} from "vitest";
import {chapterRerollQuotes,chapterTalentPath,chapterTalentSpend,CHAPTER_ARMAMENT_MAX_SPEND,CHAPTER_ARMAMENT_TALENTS,
  CHAPTER_REWRITE_COST,readChapterTalentRanks,rerollChapterOption,trainChapterTalent,type ChapterTalentRanks} from "../src/core/chapterForestTalents";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {buyChapterWeapon,chapterWeaponQuotes} from "../src/core/chapterUniversalShop";
import {begin,buy,equippedWeaponRank,price} from "../src/core/market";
import {grantForestCard,receiveForgeLayers,setUniversalActive} from "../src/core/forestRewards";
import {forestGrowth} from "../src/core/forestGrowthState";
import {checkForestLevel} from "../src/core/forestProgression";
import {forestSkill} from "../src/data/forestSkills";
import {forestCharacter} from "../src/data/characters";
import {FOREST_WEAPONS,universalIds} from "../src/data/cards/starlight";
import {spawn} from "../src/core/director";
import {World} from "../src/core/world";
import {decodeChapterRun,emptyChapterSlot,nextChapterSlot} from "../src/services/expeditionStorage";
import {DEFAULT_PROFILE} from "../src/services/storage";
import {createRun} from "../src/core/create";
import {createChapterRun,readChapterProgress} from "../src/core/chapterProgress";
import type {Input,Run} from "../src/core/types";

const dt=1/60,lane="chapters-v2" as const,clone=structuredClone;
const id=(i:number)=>i.toString(16).padStart(32,"0");
const armAll={power:5,rapid:5,smith:5,arsenal:1,salvage:1,omen:1,crit:5,speed:5,haste:1,precision:5} as const;
const core={power:1,rapid:1} as const,right={...core,crit:1,speed:1,haste:1} as const;
const left={...core,smith:5,arsenal:1,salvage:1} as const;
const expedition={capital:1,bounty:1,study:1,draw:1,magnet:1,rewrite:1} as const;
const start=(ranks:ChapterTalentRanks={},seed=27,hero="ranger")=>nextChapterSlot(emptyChapterSlot(),0,
 {kind:"start",chapter:"forest",hero,mode:"standard",seed,id:id(seed+1)},lane,ranks);
const decoded=(s:Run)=>decodeChapterRun(clone(s),lane);
const game=(ranks:ChapterTalentRanks={})=>new World(decoded(start(ranks).current!));
const center:Input={x:0,y:0,aim:{x:1800,y:1800}};
function target(w:World,x=80,y=0){
 const s=w.s,p=s.player;
 s.rocks=[]; // Deliberately clear a test beam lane, not a portable playable save.
 const e=spawn(w,"guard",{x:p.x+x,y:p.y+y})!;
 w.grid.rebuild(s.enemies);
 return e;
}
const source=(s:Run)=>forestGrowth(s)?.offers?.source;

describe("four-chapter Forest Armament",()=>{
 it("exposes only the separate ten-node branch, retains the right Expedition cost and charges exact rank steps",()=>{
  expect(CHAPTER_ARMAMENT_TALENTS).toEqual(["power","rapid","smith","arsenal","salvage","omen","crit","speed","haste","precision"]);
  expect(CHAPTER_ARMAMENT_MAX_SPEND).toBe(2520);expect(CHAPTER_REWRITE_COST).toBe(480);
  expect(chapterTalentPath({},2520,"armament").map(x=>[x.key,x.branch,x.previous,x.fee,x.state])).toEqual([
    ["power","主干",undefined,30,"ready"],["rapid","主干","强攻",30,"locked"],
    ["smith","左支","疾奏",30,"locked"],["arsenal","左支","匠心",180,"locked"],
    ["salvage","左支","开锋",180,"locked"],["omen","左支","回炉",180,"locked"],
    ["crit","右支","疾奏",30,"locked"],["speed","右支","星瞳",30,"locked"],
    ["haste","右支","轻盈",180,"locked"],["precision","右支","流光",30,"locked"],
  ]);
  expect(()=>trainChapterTalent({power:5},300,"rapid")).toThrow(/星尘不足/);
  expect(()=>trainChapterTalent({power:5,rapid:5},4000,"arsenal")).toThrow();
  expect(()=>trainChapterTalent({power:5,rapid:1},4000,"body")).toThrow();
  expect(()=>readChapterTalentRanks({...core,crit:6})).toThrow();
  expect(()=>readChapterTalentRanks({...core,omen:1})).toThrow();
  let ranks=readChapterTalentRanks(expedition);
  for(const key of CHAPTER_ARMAMENT_TALENTS){
    const costs=[];
    for(let i=0;i<armAll[key];i++){
      const row=chapterTalentPath(ranks,3000,"armament").find(r=>r.key===key)!;
      costs.push(row.fee);
      ranks=trainChapterTalent(ranks,3000,key);
    }
    expect(costs).toEqual(armAll[key]===1?[180]:[30,45,60,75,90]);
  }
  expect(ranks).toEqual({...expedition,...armAll});expect(chapterTalentSpend(ranks)).toBe(3000);
  expect(chapterTalentPath(ranks,3000,"expedition").find(x=>x.key==="capital")?.state).toBe("unfunded");
  expect(chapterTalentPath(ranks,3000,"armament").every(x=>x.state==="learned")).toBe(true);
 });

 it("offers exactly one real positive opening choice without counting a drop; persists it through a reload, uses one reroll, and cannot replay it",()=>{
  let slot=start({...expedition,...left,omen:1});
  const opened=decoded(slot.current!),oldChoices=[...opened.choices],g=opened.journey!;
  expect(opened.time).toBe(0);expect(opened.phase).toBe("upgrade");
  expect(opened.journey?.growth?.offers).toEqual({source:"talent",polarity:"positive",picks:1});
  expect(new Set(oldChoices).size).toBe(3);
  expect(opened.build!.draws.positive).toBe(0);expect(opened.build!.draws.level).toBe(0);
  expect(opened.deck?.pending).toEqual({positive:0,negative:0});
  expect(opened.rewardDrops??[]).toEqual([]);expect(g.gold).toBe(185);
  const before=decoded(opened);before.time=1;
  expect(()=>decoded(before)).toThrow(/星兆/);
  const noRank=decoded(opened);delete noRank.journey!.ranks.omen;
  expect(()=>decoded(noRank)).toThrow(/星兆/);
  const rng=opened.rng;
  const quote=chapterRerollQuotes(opened,"draw")[1].quote;
  expect(rerollChapterOption(opened,quote)).toBe(true);expect(opened.rng).not.toBe(rng);
  expect(opened.choices.filter((_,i)=>i!==1)).toEqual(oldChoices.filter((_,i)=>i!==1));
  expect(oldChoices).not.toContain(opened.choices[1]);
  slot=nextChapterSlot(slot,slot.revision,{kind:"save",run:opened},lane);
  const w=new World(decoded(slot.current!)),s=w.s;
  expect(chapterRerollQuotes(s,"draw")[1].used).toBe(true);
  expect(rerollChapterOption(s,quote)).toBe(false);
  const choice=s.choices[0];
  expect(w.choose(choice)).toBe(true);expect(w.choose(choice)).toBe(false);
  expect(s.phase).toBe("playing");expect(source(s)).toBeUndefined();expect(s.time).toBe(0);
  slot=nextChapterSlot(slot,slot.revision,{kind:"save",run:s},lane);
  expect(()=>nextChapterSlot(slot,slot.revision,{kind:"save",run:opened},lane)).toThrow();
  const resumed=new World(decoded(slot.current!));
  checkForestLevel(resumed.s);resumed.step(dt,center);checkForestLevel(resumed.s);
  expect(source(resumed.s)).toBeUndefined();expect(resumed.s.build!.draws.positive).toBe(0);
  expect(()=>begin(resumed.s,DEFAULT_PROFILE)).toThrow();
  console.info("ARMAMENT_OPENING",JSON.stringify({choices:oldChoices,choice,snapshotReady:opened.recordId,
    after:resumed.s.time,pickups:resumed.s.build!.draws.positive}));
 });

 it("opens the real class weapon at tier two in every new official chapter, not the legacy lane",()=>{
  for(const hero of PRIVATE_CHAPTER_HEROES){
    const w=forestCharacter(hero)!.weapon;
    const base=start({},29,hero).current!,advanced=decoded(start(armAll,29,hero).current!);
    expect(base.player.weapons).toEqual({[w]:1});expect(advanced.player.weapons).toEqual({[w]:2});
    expect(advanced.deck?.baseWeapons[w]).toBe(2);expect(advanced.journey?.ranks).toEqual(armAll);
    expect(forestGrowth(advanced)?.universals).toEqual({});
    expect(source(advanced)).toBe("talent");
    expect(advanced.journey?.gold).toBe(150);
  }
  const progress=readChapterProgress({version:1,results:["forest","cavern","garden"].map((chapter,i)=>({
    id:id(100+i),chapter,hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:797
  }))});
  for(const [i,chapter] of ["cavern","garden","castle"].entries()){
    const a=createChapterRun(progress,chapter,"ranger","standard",27,id(300+i),undefined,undefined,armAll);
    const b=createChapterRun(progress,chapter,"ranger","standard",27,id(300+i));
    expect(a.journey!.ranks).toEqual(armAll);expect(source(a)).toBe("talent");
    expect(a.player.weapons.bow).toBe(2);expect(forestGrowth(a)?.universals).toEqual({});
    expect(b.journey!.ranks).toEqual({});expect(source(b)).toBeUndefined();
  }
  const legacy=begin(createRun("standard","ranger",27),DEFAULT_PROFILE);
  expect(source(legacy)).toBeUndefined();
 });

 it("discounts actual equipped upgrades and refunds each weapon only after paying the full third-tier price",()=>{
  const slot=start(left),w=new World(decoded(slot.current!)),s=w.s,j=s.journey!;
  expect(equippedWeaponRank(s,"bow")).toBe(2);
  expect(price(s,"bow")).toBe(238);expect(price(s,"smite")).toBe(Infinity);expect(price(s)).toBe(70);
  j.gold=193;const short=clone(s); // Exactly the net amount after 45, but not the required upfront price.
  expect(buy(s,"bow")).toBe(false);expect(s).toEqual(short);
  j.gold=238;expect(buy(s,"bow")).toBe(true);expect(j.gold).toBe(45);
  expect(equippedWeaponRank(s,"bow")).toBe(3);expect(buy(s,"bow")).toBe(false);expect(j.gold).toBe(45);
  expect(grantForestCard(s,"universal_smite","positive")).toBe(true);
  j.gold=391;
  const first=chapterWeaponQuotes(s)[0];
  expect(first).toMatchObject({id:"smite",tier:1,cost:153});
  expect(buyChapterWeapon(s,first)).toBe(true);expect(j.gold).toBe(238);
  expect(buyChapterWeapon(s,first)).toBe(false);
  const third=chapterWeaponQuotes(s)[0];expect(third).toMatchObject({tier:2,cost:238});
  expect(buyChapterWeapon(s,third)).toBe(true);expect(j.gold).toBe(45);
  expect(buyChapterWeapon(s,third)).toBe(false);
  expect(setUniversalActive(s,third.id,false)).toBe(true);expect(setUniversalActive(s,third.id,true)).toBe(true);
  expect(buyChapterWeapon(s,third)).toBe(false);expect(j.gold).toBe(45);
  const e=nextChapterSlot(slot,slot.revision,{kind:"save",run:s},lane),saved=decoded(e.current!);
  expect(saved.journey!.gold).toBe(45);expect(equippedWeaponRank(saved,"bow")).toBe(3);
  expect(chapterWeaponQuotes(saved)[0]).toMatchObject({tier:3,cost:null,affordable:false});
  expect(price(saved)).toBe(70);
  console.info("ARMAMENT_MARKET",JSON.stringify({tier2:153,tier3:238,balanceAfterEachFullTier3:45}));
 });

 it("changes actual ordinary/skill damage and attack crit only; never applies Strength or Precision to card damage",()=>{
  const observed=(ranks:ChapterTalentRanks,type:"attack"|"skill"|"card",canCrit=false)=>{
    const w=game(ranks),s=w.s,e=target(w);
    if(canCrit){
      expect(receiveForgeLayers(s,"critical",10)).toBe(true); // Legal forge grant for the deterministic boundary.
      expect(grantForestCard(s,"spell_crit","positive")).toBe(true);
    }
    const start=e.hp,a=w.forestAttack(type);
    w.damage(e,10,"test-armament-damage",canCrit,s.player,{kind:type==="card"?"proc":"hit",damageType:type,attackId:a.id});
    expect(s.stats.damage).toBeCloseTo(start-e.hp,8);
    return start-e.hp;
  };
  expect(observed({power:5},"attack")/observed({},"attack")).toBeCloseTo(1.15,8);
  expect(observed({power:5},"skill")/observed({},"skill")).toBeCloseTo(1.15,8);
  expect(observed({power:5},"card")).toBe(observed({},"card"));
  const finer={...right,precision:5};
  const a=observed(right,"attack",true), b=observed(finer,"attack",true);
  const x=observed(right,"skill",true), y=observed(finer,"skill",true);
  expect((b/a)).toBeCloseTo((1+(2.4-1)*1.09)/(1+(2-1)*1.09),8);
  expect(y).toBe(x);
  expect(observed(finer,"card",true)).toBe(observed(right,"card",true));
  expect(game({...core,crit:5}).s.player.crit).toBeCloseTo(.13,10);
  const noSpell=game(finer),e=target(noSpell),hp=e.hp;
  receiveForgeLayers(noSpell.s,"critical",10);
  noSpell.damage(e,10,"noncritical-skill",true,noSpell.s.player,{kind:"hit",damageType:"skill"});
  expect(hp-e.hp).toBeCloseTo(observed(finer,"skill"),8);
  console.info("ARMAMENT_CRIT",JSON.stringify({ordinary:[a,b],spell:[x,y],card:observed(finer,"card",true)}));
 });

 it("feeds real class timers and all eight universal rates, while movement and native cast consume their own stats",()=>{
  for(const hero of PRIVATE_CHAPTER_HEROES){
    const setup=(ranks:ChapterTalentRanks)=>{
      const s=decoded(start(ranks,47,hero).current!),w=new World(s),role=forestCharacter(hero)!;
      target(w,70);s.player.weaponTimers[role.weapon]=0;
      w.auto(dt);
      const actual=s.player.weaponTimers[role.weapon];expect(actual).toBeGreaterThan(.1);
      return actual+dt;
    };
    expect(setup({power:1,rapid:5})/setup({power:1})).toBeCloseTo(1/1.2,8);
  }
  for(const universal of universalIds){
    const setup=(ranks:ChapterTalentRanks)=>{
      const w=game(ranks),s=w.s;
      expect(grantForestCard(s,FOREST_WEAPONS[universal].card,"positive")).toBe(true);
      target(w,80,1);s.player.weaponTimers.bow=200;
      w.step(dt,center);
      const clock=forestGrowth(s)!.universalRuntime!.clocks[universal]!;
      if(universal==="orbGuard")return clock.angle;
      expect(clock.left).toBeGreaterThan(.17);return clock.left;
    };
    expect(setup({power:1,rapid:5})/setup({power:1})).toBeCloseTo(universal==="orbGuard"?1.2:1/1.2,8);
  }
  const travel=(ranks:ChapterTalentRanks)=>{
    const w=game(ranks),s=w.s,x=s.player.x;s.rocks=[];
    w.step(dt,{...center,x:1});return (s.player.x-x)/dt;
  };
  expect(travel({...core,crit:1,speed:5})-travel(core)).toBeCloseTo(25,8);
  for(const slot of [0,1,2] as const){
    const w=game(right),p=w.s.player,skill=forestSkill(w.s,slot)!;
    expect(w.cast(slot,{x:p.x+300,y:p.y})).toBe(true);
    expect(p.cooldowns[slot]).toBeCloseTo(skill.cooldown/1.06,8);
    const unequipped=game({...core,crit:1,speed:1});
    expect(unequipped.cast(slot,{x:p.x+300,y:p.y})).toBe(true);
    expect(unequipped.s.player.cooldowns[slot]).toBeCloseTo(skill.cooldown,8);
  }
 });
});
