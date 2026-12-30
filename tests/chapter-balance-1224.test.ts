import {test,expect,vi} from "vitest";
import { createChapterRun, freshChapterProgress } from "../src/core/chapterProgress";
import {PRIVATE_CHAPTER_HEROES} from "../src/core/chapterRules";
import {chapterSkillQuotes,buyChapterSkill} from "../src/core/chapterSkillGrowth";
import {World} from "../src/core/world";
import {chapterForgeFee,chapterForgeLayers,CHAPTER_FORGE_1224} from "../src/core/chapterBalance1224";
import {forestForgePrice,forgeForest,buyForestWeapon,forestWeaponPrice,receiveForgeLayers,grantForestCard} from "../src/core/forestRewards";
import {chapterForgeSingleQuote,applyChapterShopQuote,chapterForgeBatchQuote} from "../src/core/chapterShopActions";
import {growthStats,conditionalDamageMultiplier} from "../src/core/forestGrowth";
import {forestSkill} from "../src/data/forestSkills";
import {forestGrowth} from "../src/core/forestGrowthState";
import {forestCharacter} from "../src/data/characters";
import { decodeChapterRun } from "../src/services/expeditionStorage";
import { spawn } from "../src/core/director";
import {writeFileSync} from "node:fs";
import {join} from "node:path";
import type {Run} from "../src/core/types";
function init(hero:"ranger"|typeof PRIVATE_CHAPTER_HEROES[number]="ranger",mode:"standard"|"endless"="standard",seed=12){
 vi.stubEnv("MODE","chapter-complete"); vi.stubEnv("VITE_CHAPTER_EDITION","chapters-complete-v1");vi.stubEnv("VITE_CHAPTER_TERRAIN","chapter-terrain-04-v1");vi.stubEnv("VITE_PROGRESS_MODE","preview");
 const r=createChapterRun(freshChapterProgress(),"forest",hero,mode,seed,"1".padStart(32,"0"),undefined,hero==="ranger"||hero==="warrior"?"forest-cards-v2":undefined,undefined,true);
 const w=new World(r);while(r.phase==="upgrade"){if(!w.choose(r.choices.find(id=>id!=="star_cut")!))throw Error("opening");}
 return r;
}
test("all five roles can buy Q/E/R on wave 1 with real purchase and decode",()=>{
 for(const hero of PRIVATE_CHAPTER_HEROES){
   const s=init(hero);expect(s.journey!.bossMask).toBe(0);expect(s.wave!.number).toBe(1);
   expect(chapterSkillQuotes(s).map(q=>q.stage)).toEqual([0,1,2]);
   const before=s.journey!.gold;const q=chapterSkillQuotes(s)[0];expect(q.cost).toBe(100);
   expect(buyChapterSkill(s,q)).toBe(true);expect(s.journey!.gold).toBe(before-q.cost);
   expect(forestSkill(s,0)!.level).toBe(2);expect(buyChapterSkill(s,q)).toBe(false);
   expect(decodeChapterRun(s,"chapters-v2").player.skillLevels[s.player.skills[0]]).toBe(2);
   const r=chapterSkillQuotes(s).find(q=>q.stage===2)!;s.journey!.gold=r.cost-1;expect(buyChapterSkill(s,r)).toBe(false);
 }
 const s=init("ranger","endless");expect(chapterSkillQuotes(s).map(q=>q.stage)).toEqual([0,1,2]);
 vi.unstubAllEnvs();
});
test("same-stat returns decline, paid batch uses current quote, price has no 420 ceiling",()=>{
 const s=init();const q=chapterForgeSingleQuote(s,0)!;
 const before=s.journey!.gold;expect(applyChapterShopQuote(s,q.quote)).toBe(true);expect(s.journey!.gold).toBe(before-q.quote.cost);
 expect(applyChapterShopQuote(s,q.quote)).toBe(false);
 expect(forestForgePrice(s)).toBe(chapterForgeFee(1,s.journey!.ranks.discount??0));
 expect(chapterForgeFee(30,0)).toBeGreaterThan(420);
 expect(chapterForgeLayers(6)-chapterForgeLayers(5)).toBeLessThan(1);
 expect(chapterForgeLayers(16)-chapterForgeLayers(15)).toBeLessThan(chapterForgeLayers(6)-chapterForgeLayers(5));
 const g=growthStats(s)!;s.player.upgrades.aspect_power=0;const g0=growthStats(s)!;
 expect(receiveForgeLayers(s,"aspect_power",1)).toBe(true);
 expect(growthStats(s)!.rawPower-g0.rawPower).toBe(CHAPTER_FORGE_1224.aspect_power);
 s.journey!.gold=2000;const batch=chapterForgeBatchQuote(s)!;expect(applyChapterShopQuote(s,batch.quote)).toBe(true);expect(s.journey!.rolls).toBe(6);
 vi.unstubAllEnvs();
});
test("budget-matched legal forging and actual repeated hit resolution",()=>{
 const results:any[]=[];
 for(const revised of [false,true])for(const budget of [1500,6000,15000,30000,60000])for(const hero of ["ranger","forest-luna","warrior"] as const){
   const s=init(hero,"standard",111);if(!revised)delete s.chapterEdition;
   // Bounded laboratory, not a natural run: same level, budget and actual shop RNG.
   s.player.level=40;forestGrowth(s)!.levels=39;s.journey!.gold=budget;
   const weapon=forestCharacter(hero)!.weapon;
   while(s.journey!.gold>=forestWeaponPrice(s,weapon))expect(buyForestWeapon(s,weapon)).toBe(true);
   const weights:Record<string,number>={aspect_power:10,power:12,critical:8,crit_damage:9,weapon_frequency:8,boss_damage:9,haste:5,attack_radius:4,experience:2,vitality:2,reduction:2,regen:2,speed:2,pickup:1};
   while(s.journey!.gold>=forestForgePrice(s)&&s.journey!.rolls<1000){
    const idx=s.journey!.offers.map((a,i)=>({i,v:(weights[a.id]??1)*a.layers})).sort((a,b)=>b.v-a.v)[0].i;
    expect(forgeForest(s,idx)).toBe(true);
   }
   const base=growthStats(s)!;
   // Actual engine damage on fixed-health target. The raw normal attack uses a common 1.2x power tier-3 input.
   const world=new World(s);spawn(world,"warden",{x:s.player.x+100,y:s.player.y});const e=s.enemies.at(-1)!;e.hp=e.maxHp=1e9;
   let peak=0;let sum=0;
   for(let i=0;i<100;i++){const old=e.hp;world.damage(e,1.2*base.power,"balance-probe",true,s.player,{kind:"hit",damageType:"attack",attackId:world.forestAttack("attack").id});let hit=old-e.hp;sum+=hit;peak=Math.max(peak,hit);}
   results.push({revised,budget,hero,rolls:s.journey!.rolls,power:base.power,damage:base.allDamage,crit:base.critChance,criticalMultiplier:base.normalCritMultiplier,meanHit:Math.round(sum/100),peak:Math.round(peak),gold:s.journey!.gold});
 }
 if(process.env.LAB_REPORT_DIR)writeFileSync(join(process.env.LAB_REPORT_DIR,"rl-budget-probe.json"),JSON.stringify(results,null,2));
 const big=results.filter(x=>x.budget===60000);
 for(const x of big.filter(x=>x.revised)){const old=big.find(y=>!y.revised&&y.hero===x.hero);expect(x.meanHit).toBeLessThan(old.meanHit);expect(x.rolls).toBeLessThan(old.rolls);}
 vi.unstubAllEnvs();
},30000)
