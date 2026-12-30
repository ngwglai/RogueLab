import {afterEach,expect,it,vi} from "vitest";
import {FOREST_LUNA_ID,FOREST_MEILU_ID,FOREST_FEIYE_ID} from "../src/data/characters";
import {emptyChapterSlot,nextChapterSlot,decodeChapterRun} from "../src/services/expeditionStorage";
import {forestCombat} from "../src/core/forestCombatState";
import type {ForestBullet} from "../src/core/forestCombatState";
import {lifecycleCutWait} from "../src/core/forestLifecycleCut";
import {forestTabooStage} from "../src/core/forestCooldownCards";
import {grantForestCard} from "../src/core/forestRewards";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {spawn} from "../src/core/director";
import type {Run} from "../src/core/types";

const lane="chapters-v2" as const;
const dt=1/60, idle={x:0,y:0};
const decode=(s:Run)=>decodeChapterRun(JSON.parse(JSON.stringify(s)),lane);
const enable=()=> {
  vi.stubEnv("VITE_CHAPTER_CARD_TRIAL","private-impact-v1");
  vi.stubEnv("VITE_CHAPTER_TIMELINE_TRIAL","private-timeline-v1");
};
afterEach(()=>vi.unstubAllEnvs());
function setup(hero:typeof FOREST_LUNA_ID |typeof FOREST_MEILU_ID | typeof FOREST_FEIYE_ID) {
  const s=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero,mode:"standard",
    seed:426,id:"a".repeat(32)},lane).current!;
  s.rocks=[];
  // Isolate native actions from automatic attack and later wave completion.
  for(const key of Object.keys(s.player.weaponTimers))s.player.weaponTimers[key]=1000;
  return new World(s);
}
function reach(w:World,stage:"ready"|undefined) {
  for(let n=0;n<600;n++){
    if(forestTabooStage(w.s)===stage)return;
    w.step(dt,idle);
  }
  throw new Error("Native ultimate did not complete");
}
it.each([[FOREST_LUNA_ID,1.5],[FOREST_FEIYE_ID,8],[FOREST_MEILU_ID,2]] as const)(
  "%s waits for its actual ultimate, round-trips the active cast, then finishes each lease exactly once",
  (hero,span)=>{
    expect(grantForestCard(setup(hero).s,"taboo_chant","positive")).toBe(false);
    enable();
    let w=setup(hero);
    const hit={x:w.s.player.x+140,y:w.s.player.y};
    const target=spawn(w,"crawler",hit)!;
    Object.assign(target,{hp:10000,maxHp:10000,speed:0});
    w.grid.rebuild(w.s.enemies);
    expect(grantForestCard(w.s,"taboo_chant","positive")).toBe(true);
    const start=w.s.time;
    expect(w.cast(2,hit)).toBe(true);
    expect(w.cast(2,hit)).toBe(false);
    for(let n=0;n<Math.round(span/dt)-2;n++)w.step(dt,idle);
    expect(forestTabooStage(w.s)).toBe("first");
    if(hero===FOREST_LUNA_ID)expect(w.s.stats.bySource["luna:r"]??0).toBe(0);
    const bad=structuredClone(w.s);bad.journey!.growth!.tabooChant={stage:"ready"};
    expect(()=>decode(bad)).toThrow();
    w=new World(decode(w.s));
    reach(w,"ready");
    expect(w.s.time-start).toBeCloseTo(span,6);
    const f=forestCombat(w.s)!;
    if(hero===FOREST_LUNA_ID){expect(w.s.stats.bySource["luna:r"]).toBeGreaterThan(0);expect(f.luna!.r).toBeUndefined();}
    if(hero===FOREST_FEIYE_ID)expect(f.feiye).toMatchObject({frenzyUntil:0,extra:0});
    if(hero===FOREST_MEILU_ID)expect(f.meilu!.rUntil).toBe(0);
    w.step(dt,idle);
    expect(forestTabooStage(w.s)).toBe("ready");
    expect(w.cast(2,hit)).toBe(true);
    const lease=w.s.journey!.growth!.tabooChant!;
    expect(lease.stage).toBe("second");
    if(lease.stage!=="second")throw new Error("Second native lease missing");
    w=new World(decode(w.s));
    reach(w,undefined);
    expect(w.s.player.cooldowns[2]).toBeCloseTo(lease.normal*1.5,8);
    w=new World(decode(w.s));
    expect(w.cast(2,hit)).toBe(false);
});

function presentation(w:World) {
  for(let n=0;n<60&&["dying","reviving"].includes(w.s.phase);n++)w.advancePresentation(.125);
  return w.s.phase;
}
it.each([FOREST_LUNA_ID,FOREST_FEIYE_ID,FOREST_MEILU_ID] as const)(
  "%s restores one real paid death and cancels only the old R, never an issued action",(hero)=>{
    expect(grantForestCard(setup(hero).s,"soul_return","positive")).toBe(false);
    enable();
    let w=setup(hero);
    w.s.wave=newWave(5,w.s.time);
    w.step(dt,idle);
    const boss=w.s.enemies.find(e=>e.hp>0&&e.bossOrdinal===1)!;
    expect(boss).toBeDefined();
    w.damage(boss,1e7,"proof",false,w.s.player,{damageType:"attack",attackId:w.forestAttack("attack").id});
    w.step(dt,idle);
    while(w.s.phase==="upgrade")expect(w.choose(w.s.choices[0])).toBe(true);
    expect(w.s.revival).toMatchObject({remaining:1,earned:1,used:0,deaths:0});
    expect(grantForestCard(w.s,"taboo_chant","positive")).toBe(true);
    expect(grantForestCard(w.s,"soul_return","positive")).toBe(true);
    const hit={x:w.s.player.x+140,y:w.s.player.y};
    expect(w.cast(2,hit)).toBe(true);
    expect(w.cast(0,hit)).toBe(true);
    if(hero===FOREST_MEILU_ID){
      w.s.player.hp-=80;
      w.s.player.invincible=0;
      const hp=w.s.player.hp;
      w.hurt(30);
      expect(w.s.player.hp).toBeCloseTo(hp+30,7); // living conversion, not a bypass
      reach(w,"ready");
    }
    if(hero===FOREST_FEIYE_ID){
      spawn(w,"crawler",{x:w.s.player.x+300,y:w.s.player.y});
      w.s.player.weaponTimers.ember=0;
      w.step(dt,idle);
      expect(w.s.bullets.some(b=>!b.enemy&&(b as ForestBullet).forestProjectile?.credit==="feiye:auto")).toBe(true);
    }
    const proof=forestCombat(w.s)!;
    const remainder=structuredClone({q:proof.luna?.q,pits:proof.feiye?.pits,qUntil:proof.meilu?.qUntil});
    const playerBullets=structuredClone(w.s.bullets.filter(b=>!b.enemy));
    w.s.player.invincible=0;
    w.hurt(1e6);
    expect(w.s.phase).toBe("dying");
    w=new World(decode(w.s));
    expect(presentation(w)).toBe("revive");
    expect(w.revive()).toBe(true);
    expect(w.revive()).toBe(false);
    w=new World(decode(w.s));
    expect(presentation(w)).toBe("playing");
    const f=forestCombat(w.s)!;
    expect({q:f.luna?.q,pits:f.feiye?.pits,qUntil:f.meilu?.qUntil}).toEqual(remainder);
    expect(w.s.bullets.filter(b=>!b.enemy)).toEqual(playerBullets);
    if(f.luna)expect(f.luna.r).toBeUndefined();
    if(f.feiye)expect(f.feiye).toMatchObject({frenzyUntil:0,extra:0});
    if(f.meilu)expect(f.meilu.rUntil).toBe(0);
    expect(w.s.player.hp).toBe(w.s.player.maxHp);
    expect(w.s.player.cooldowns).toEqual([0,0,0]);
    expect(forestTabooStage(w.s)).toBeUndefined();
    expect(w.s.revival).toMatchObject({remaining:0,earned:1,used:1,deaths:1});
    w=new World(decode(w.s));
    expect(w.revive()).toBe(false);
    expect(w.cast(2,hit)).toBe(true);
    expect(forestTabooStage(w.s)).toBe("first");
  });

it.each([FOREST_LUNA_ID,FOREST_MEILU_ID,FOREST_FEIYE_ID] as const)(
  "%s copies one genuine ordinary action without pushing the attack counter twice",(hero)=>{
    expect(grantForestCard(setup(hero).s,"duet","positive")).toBe(false);
    enable();vi.stubEnv("VITE_CHAPTER_DUET_TRIAL","private-duet-v1");
    let w=setup(hero);
    expect(grantForestCard(w.s,"duet","positive")).toBe(true);
    expect(grantForestCard(w.s,"triple_beat","positive")).toBe(true);
    const p=w.s.player;
    const enemy=spawn(w,"crawler",{x:p.x+40,y:p.y})!;
    Object.assign(enemy,{hp:200000,maxHp:200000,speed:0});
    w.grid.rebuild(w.s.enemies);
    const weapon=hero===FOREST_MEILU_ID?"blade":"ember";
    let n=0,copied=false;
    for(;n<40&&!copied;){
      w.s.player.weaponTimers[weapon]=0;
      w.step(dt,idle);
      n++;
      expect(w.s.journey!.growth!.attackCards?.duetActions).toBe(n);
      const copy=w.s.bullets.find(b=>(b as ForestBullet).forestProjectile?.duetFireball);
      if(copy){
        expect(lifecycleCutWait(w.s,"duet")).toBeDefined();
        expect(lifecycleCutWait(decode(w.s),"duet")).toBeDefined();
        const forged=structuredClone(w.s);
        (forged.bullets.find(b=>b.id===copy.id)! as ForestBullet).forestProjectile!.duetFireball!.carrier++;
        expect(()=>decode(forged)).toThrow();
        w=new World(decode(w.s));
      }
      w.s.player.weaponTimers[weapon]=1000;
      for(let k=0;k<8;k++)w.step(dt,idle);
      copied=(w.s.stats.bySource.duet??0)>0;
      expect(w.s.journey!.growth!.attackCards?.duetActions).toBe(n);
    }
    expect(copied).toBe(true);
    expect(w.s.journey!.growth!.attackCards?.tripleCount).toBe(n%3);
    expect(w.s.stats.bySource["double_music"]??0).toBe(0);
    expect(decode(w.s).stats.bySource.duet).toBe(w.s.stats.bySource.duet);
    expect(lifecycleCutWait(w.s,"duet")).toBeUndefined();
  });

it.each([FOREST_LUNA_ID,FOREST_MEILU_ID,FOREST_FEIYE_ID] as const)(
  "%s isolation boosts one reachable native attack, but never two, a barrier, or fake flight",(hero)=>{
    expect(grantForestCard(setup(hero).s,"annihilation","positive")).toBe(false);
    enable();vi.stubEnv("VITE_CHAPTER_ANNIHILATION_TRIAL","private-annihilation-v1");
    function output(withCard:boolean,scene:"solo"|"two"|"wall"|"late"){
      let w=setup(hero);
      if(withCard)expect(grantForestCard(w.s,"annihilation","positive")).toBe(true);
      const p=w.s.player;
      const target=spawn(w,"crawler",{x:p.x+100,y:p.y})!;
      Object.assign(target,{hp:50000,maxHp:50000,speed:0});
      if(scene==="two"){const other=spawn(w,"crawler",{x:p.x+90,y:p.y+35})!;other.speed=0;}
      if(scene==="wall")w.s.rocks=[{x:p.x+45,y:p.y,r:19}];
      w.s.player.weaponTimers[hero===FOREST_MEILU_ID?"blade":"ember"]=0;
      w.step(dt,idle);
      if(hero===FOREST_FEIYE_ID&&["solo","late"].includes(scene)&&withCard){
        const original=w.s.bullets.find(b=>(b as ForestBullet).forestProjectile?.solo)!;
        expect(original).toBeDefined();
        const wrong=structuredClone(w.s);
        (wrong.bullets.find(b=>b.id===original.id)! as ForestBullet).forestProjectile!.solo!.bullet++;
        expect(()=>decode(wrong)).toThrow();
        w=new World(decode(w.s));
      }
      if(scene==="late"){const other=spawn(w,"crawler",{x:p.x+36,y:p.y})!;other.speed=0;}
      for(let k=0;k<15;k++)w.step(dt,idle);
      return w.s.stats.bySource[hero===FOREST_LUNA_ID?"luna:auto":hero===FOREST_MEILU_ID?"meilu:auto":"feiye:auto"]??0;
    }
    const base=output(false,"solo");
    expect(base).toBeGreaterThan(0);
    expect(output(true,"solo")).toBeCloseTo(base*3,7);
    expect(output(true,"two")).toBeCloseTo(output(false,"two"),7);
    expect(output(true,"wall")).toBeCloseTo(output(false,"wall"),7);
    if(hero===FOREST_FEIYE_ID)expect(output(true,"late")).toBeCloseTo(output(false,"late"),7);
  });
