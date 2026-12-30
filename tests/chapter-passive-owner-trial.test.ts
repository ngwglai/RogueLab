import {afterEach,expect,it,vi} from "vitest";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
import {PRIVATE_CHAPTER_HEROES,PRIVATE_CHAPTERS,ownsChapterForestPool} from "../src/core/chapterRules";
import {supportsForestCardInRun} from "../src/core/rulesets";
import {World} from "../src/core/world";
import {spawn} from "../src/core/director";
import {forestGrowth} from "../src/core/forestGrowthState";
import {forestMirrorRoll} from "../src/core/forestMirrorCard";
import {eligibleForest} from "../src/core/forestCards";
import {grantForestCard} from "../src/core/forestRewards";
import type {Run} from "../src/core/types";

const lane="chapters-v2" as const;
const cards=["life_overflow","reflection","one_life"];
const dt=1/60;
const seed=Array.from({length:80},(_,i)=>i+1).find(x=>forestMirrorRoll(x,1))!;
const decode=(r:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(r)),lane);
const base={...emptyChapterSlot(),progress:{version:1 as const,results:PRIVATE_CHAPTERS.map((chapter,i)=>({
 id:(80+i).toString(16).padStart(32,"0"),chapter,hero:"ranger" as const,mode:"standard" as const,
 victory:true,stars:3 as const,bosses:4,deaths:0,seconds:800,
}))}};
function world(chapter:typeof PRIVATE_CHAPTERS[number],hero:typeof PRIVATE_CHAPTER_HEROES[number],tag:number){
 const started=nextChapterSlot(base,0,{kind:"start",chapter,hero,seed,mode:"standard",id:tag.toString(16).padStart(32,"0")},lane);
 return new World(decode(started.current!));
}
afterEach(()=>vi.unstubAllEnvs());

it("universal life cards keep original admission unless both opt-ins and actual new-run owner match; role-specific cards do not widen",()=>{
 const pre=world("garden","forest-meilu",310);
 expect(cards.every(id=>!supportsForestCardInRun(pre.s,id))).toBe(true);
 vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");
 expect(cards.every(id=>!supportsForestCardInRun(world("garden","forest-meilu",311).s,id))).toBe(true);
 vi.stubEnv("VITE_CHAPTER_LIFE_TRIAL","private-life-v1");
 expect(cards.every(id=>!supportsForestCardInRun(pre.s,id))).toBe(true);
 for(const [m,map] of PRIVATE_CHAPTERS.entries())for(const [h,hero] of PRIVATE_CHAPTER_HEROES.entries()){
   let w=world(map,hero,340+m*5+h),s=w.s,p=s.player;
   expect(cards.every(id=>eligibleForest(s,"positive").some(x=>x.id===id))).toBe(true);
   expect(supportsForestCardInRun(s,"duet")).toBe(ownsChapterForestPool(s));
   expect(supportsForestCardInRun(s,"annihilation")).toBe(ownsChapterForestPool(s));
   expect(supportsForestCardInRun(s,"taboo_chant")).toBe(hero==="ranger"||hero==="warrior");
   expect(supportsForestCardInRun(s,"soul_return")).toBe(hero==="ranger"||hero==="warrior");

   expect(grantForestCard(s,"life_overflow","positive")).toBe(true);
   p.hp=p.maxHp;w.heal(45);
   expect(forestGrowth(s)?.overflowShield).toBeCloseTo(45);
   expect(p.shield).toBeCloseTo(45);expect(decode(s).journey?.growth?.overflowShield).toBeCloseTo(45);
   expect(grantForestCard(s,"reflection","positive")).toBe(true);
   p.invincible=0;
   const e=spawn(w,"archer",{x:p.x+24,y:p.y})!;
   expect(w.shoot(e,{x:-1,y:0},5,"enemy","enemy",true)).toBe(true);
   w.grid.rebuild(s.enemies);w.projectiles(dt);
   const reflected=s.bullets.find(b=>b.reflected===true)!;
   expect(reflected).toBeDefined();expect(reflected.damage).toBe(15);
   expect(reflected.forestTimeOwner).toBeUndefined();
   expect(forestGrowth(s)?.mirrorContacts).toBe(1);
   expect(decode(s).bullets.some(b=>b.reflected===true)).toBe(true);
   expect(grantForestCard(s,"one_life","positive")).toBe(true);
   expect(p.hp).toBe(1);expect(p.maxHp).toBe(1);
   const owned=forestGrowth(s)!.oneLifeShield!;
   const taken=s.stats.taken;
   if(hero==="forest-meilu"){
     owned.balance-=100;p.shield-=100;
     const before=owned.balance;p.invincible=0;
     expect(w.cast(2,{x:p.x+1,y:p.y})).toBe(true);
     w.hurt(40);
     expect(owned.balance).toBeCloseTo(before+40);expect(p.hp).toBe(1);
     expect(s.stats.taken).toBe(taken);
     expect(forestGrowth(s)?.overflowShield).toBeLessThanOrEqual(1);
   }
   w=new World(decode(s));s=w.s;p=s.player;
   expect(forestGrowth(s)?.oneLifeShield?.basis).toBe(owned.basis);
   expect(p.maxHp).toBe(1);
 }
});
