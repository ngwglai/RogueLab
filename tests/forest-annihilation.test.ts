import {describe,expect,it} from "vitest";
import {createRun} from "../src/core/create";
import {World} from "../src/core/world";
import {begin} from "../src/core/market";
import {spawn} from "../src/core/director";
import {childSpawn} from "../src/core/creatureAI";
import {grantForestCard} from "../src/core/forestRewards";
import {eligibleForest} from "../src/core/forestCards";
import {placeDrop} from "../src/core/drops";
import {forestProjectile} from "../src/core/forestCombatState";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun,freshChapterProgress} from "../src/core/chapterProgress";
import {decodeChapterRun} from "../src/services/expeditionStorage";
import type {ForestSoloApproval} from "../src/core/forestAnnihilationCard";
import {DEFAULT_PROFILE,validateRun as ordinaryDecode} from "../src/services/storage";
import type {Run} from "../src/core/types";

const validateRun=(s:Run)=>s.chapterQa===1?decodeChapterRun(s,"chapters-v2"):ordinaryDecode(s);
const record=(n:number)=>n.toString(16).padStart(32,"0");
const dt=1/60,aim={x:2500,y:1800},idle={x:0,y:0,aim};
function demo(seed=67,role:"ranger"|"warrior"="ranger",old=false){
  const w=new World(old?begin(createRun("standard",role,seed,undefined,"ward","forest"),DEFAULT_PROFILE):
    createChapterRun(freshChapterProgress(),"forest",role,"standard",seed,record(seed),undefined,CHAPTER_V2_CARD_POOL));
  const wave=w.s.wave!;
  wave.spawned=wave.processed=wave.budget;wave.announced=true;wave.status="active";
  w.s.player.weaponTimers.bow=w.s.player.weaponTimers.blade=999;
  return w;
}
const give=(w:World,id="annihilation")=>expect(grantForestCard(w.s,id,"positive")).toBe(true);
function dummy(w:World,dx:number,dy=0){
  const p=w.s.player,e=spawn(w,"crawler",{x:p.x+dx,y:p.y+dy})!;
  e.hp=e.maxHp=100000;e.speed=0;return e;
}
function control(w:World) {
  const old=validateRun(w.s);
  delete old.player.upgrades.annihilation;
  return new World(validateRun(old));
}
function fire(w:World){
  const key=w.s.character==="warrior"?"blade":"bow";
  w.s.player.weaponTimers[key]=0;
  w.step(dt,idle);
  w.s.player.weaponTimers[key]=999;
}
const step=(w:World,n=60)=>{for(let i=0;i<n;i++)w.step(dt,idle);};
const loss=(w:World,id:number)=>100000-w.s.enemies.find(e=>e.id===id)!.hp;
const shot=(w:World)=>w.s.bullets.find(b=>forestProjectile(b)?.credit==="lief:auto");
const strikes=(w:World)=>w.s.journey!.growth!.universalRuntime!.effects;

describe("歼灭模式: actual per-weapon geometry proves one living ordinary enemy and only boosts that ID",()=>{
  it("uses the real weighted positive pickup; never appears in forge or an unmarked load",()=>{
    let found=false;
    for(let seed=1;seed<=400;seed++){
      const w=demo(seed);expect(eligibleForest(w.s,"forge").some(c=>c.id==="annihilation")).toBe(false);
      placeDrop(w.s,w.s.player,"positive",1);w.step(dt,idle);
      if(!w.s.choices.includes("annihilation"))continue;
      expect(w.choose("annihilation")).toBe(true);
      expect(w.choose("annihilation")).toBe(false);
      expect(validateRun(w.s).player.upgrades.annihilation).toBe(1);
      found=true;break;
    }
    expect(found).toBe(true);
    const old=demo(55,"ranger",true);
    expect(grantForestCard(old.s,"annihilation","positive")).toBe(false);
    dummy(old,80);fire(old);
    expect(old.s.bullets.every(b=>!forestProjectile(b))).toBe(true);
  });
  it("one reachable bow target is boosted while an actor behind solid rock/out of actual range is not counted",()=>{
    const w=demo(101);give(w);
    const visible=dummy(w,175),hidden=dummy(w,130,100),far=dummy(w,655,12),p=w.s.player;
    w.s.rocks.push({x:p.x+65,y:p.y+50,r:26});
    const baseline=control(w);
    fire(w);fire(baseline);
    expect(forestProjectile(shot(w)!)?.soloTarget).toBe(visible.id);
    const copy=validateRun(w.s),loaded=new World(copy);
    for(const edit of [
      (s:Run)=>forestProjectile(s.bullets[0])!.soloTarget=s.nextId,
      (s:Run)=>forestProjectile(s.bullets[0])!.kind="skill",
      (s:Run)=>delete s.player.upgrades.annihilation,
    ]){
      const corrupt=structuredClone(copy);edit(corrupt);expect(()=>validateRun(corrupt)).toThrow();
    }
    step(loaded);step(baseline);
    expect(loss(baseline,visible.id)).toBeGreaterThan(0);
    expect(loss(loaded,visible.id)).toBeCloseTo(loss(baseline,visible.id)*3,6);
    expect(loss(loaded,hidden.id)).toBe(0);expect(loss(loaded,far.id)).toBe(0);
  });
  it("two open targets or an unreachable release cannot earn a solo stamp; later interceptors do not inherit one",()=>{
    const crowded=demo(110);give(crowded);const a=dummy(crowded,115),b=dummy(crowded,165,98);
    const base=control(crowded);fire(crowded);fire(base);step(crowded);step(base);
    expect(loss(crowded,a.id)).toBeCloseTo(loss(base,a.id));expect(loss(crowded,b.id)).toBe(0);
    const blocked=demo(111);give(blocked);const p=blocked.s.player;
    const hidden=dummy(blocked,144);
    blocked.s.rocks.push({x:p.x+74,y:p.y,r:26});
    fire(blocked);expect(shot(blocked)).toBeUndefined();step(blocked);expect(loss(blocked,hidden.id)).toBe(0);
    const armed=demo(112);give(armed);const target=dummy(armed,230);
    const unheld=control(armed);fire(armed);fire(unheld);
    expect(forestProjectile(shot(armed)!)?.soloTarget).toBe(target.id);
    const newBody=dummy(armed,85),other=dummy(unheld,85);
    step(armed);step(unheld);
    expect(loss(armed,target.id)).toBe(0);
    expect(loss(armed,newBody.id)).toBeCloseTo(loss(unheld,other.id),6);
    expect(loss(armed,newBody.id)).toBeGreaterThan(0);
  });
  it("props don't count, a real summoned actor does, and a real prop can physically intercept the attack",()=>{
    const w=demo(16);give(w);
    const owner=spawn(w,"warden",{x:w.s.player.x+1050,y:w.s.player.y+60})!;
    const a=dummy(w,180),prop=dummy(w,216,100);
    prop.forestTarget={kind:"bramble",owner:owner.id,born:0,ready:0,expires:8,pulse:0};
    fire(w);expect(forestProjectile(shot(w)!)?.soloTarget).toBe(a.id);
    w.s.bullets=[];
    const child=childSpawn(w,owner,"crawler",{x:w.s.player.x+231,y:w.s.player.y-115});
    expect(child?.behavior?.rewardless).toBe(true);
    fire(w);expect(forestProjectile(shot(w)!)?.soloTarget).toBeUndefined();
    w.s.enemies=w.s.enemies.filter(e=>e.id!==child!.id);
    w.s.bullets=[];
    prop.x=w.s.player.x+77;prop.y=w.s.player.y;
    fire(w);
    expect(forestProjectile(shot(w)!)?.soloTarget).toBeUndefined();
    step(w,18);expect(loss(w,a.id)).toBe(0);expect(loss(w,prop.id)).toBeGreaterThan(0);
  });
  it("a foe behind the real cleave cone does not count for a normal swing but counts when the real R reaches it",()=>{
    const w=demo(206,"warrior");give(w);
    const front=dummy(w,85,18),rear=dummy(w,-127,-5),copy=control(w);
    fire(w);fire(copy);
    expect(loss(w,front.id)).toBeCloseTo(loss(copy,front.id)*3,6);
    expect(loss(w,rear.id)).toBe(0);
    const a=demo(207,"warrior");give(a);
    const one=dummy(a,90),two=dummy(a,-115),no=control(a);
    for(const k of [a,no])k.step(dt,{...idle,skills:[false,false,true]});
    expect(loss(a,one.id)).toBeCloseTo(loss(no,one.id),6);
    expect(loss(a,two.id)).toBeCloseTo(loss(no,two.id),6);
    expect(loss(a,two.id)).toBeGreaterThan(0);
  });
  it("satellite, a whole twelve-sword volley and a real orbit each apply the same valid single-target logic",()=>{
    const beam=demo(400);give(beam);give(beam,"universal_orbital_satellite");
    const a=dummy(beam,180,-34),other=control(beam);
    beam.step(dt,idle);other.step(dt,idle);
    expect(strikes(beam)[0].attack.soloTarget).toBeUndefined(); // resolved visual-only beams store no attack claim
    expect(loss(beam,a.id)).toBeCloseTo(loss(other,a.id)*3,6);
    const wide=demo(401);give(wide);give(wide,"universal_orbital_satellite");
    const x=dummy(wide,180,-34);dummy(wide,194,153); // viable in its firing radius, but not this beam's first target
    const no=control(wide);wide.step(dt,idle);no.step(dt,idle);
    expect(strikes(wide)[0].attack.soloTarget).toBeUndefined();
    expect(loss(wide,x.id)).toBeCloseTo(loss(no,x.id),6);
    const swords=demo(412);give(swords);give(swords,"universal_sword_array");
    const target=dummy(swords,141,9),compare=control(swords);
    swords.step(dt,idle);compare.step(dt,idle);
    expect(strikes(swords)).toHaveLength(12);
    expect(strikes(swords).every(s=>s.attack.soloTarget===target.id&&s.soloSword?.claim.body.id===target.id)).toBe(true);
    const archived=new World(validateRun(swords.s));
    step(archived,110);step(compare,110);
    expect(loss(compare,target.id)).toBeGreaterThan(0);
    expect(loss(archived,target.id)).toBeCloseTo(loss(compare,target.id)*3,6);
    const orb=demo(510);give(orb);give(orb,"universal_orb_guard");
    const onRing=dummy(orb,97,3),inside=dummy(orb,0,2),normal=control(orb);
    orb.step(dt,idle);normal.step(dt,idle);
    expect(orb.s.journey!.growth!.universalRuntime!.clocks.orbGuard?.soloOrbit).toMatchObject({state:"claimed",claim:{body:{id:onRing.id}}});
    expect(loss(orb,onRing.id)).toBeCloseTo(loss(normal,onRing.id)*3,6);
    expect(loss(orb,inside.id)).toBe(0);expect(validateRun(orb.s).player.upgrades.annihilation).toBe(1);
  });
  it("skill Q, skill-type smite and card terminal damage never benefit from an ordinary-only allowance",()=>{
    for(const use of ["q","universal_smite","card"]){
      const w=demo(54);give(w);
      if(use==="universal_smite")give(w,"universal_smite");
      const e=dummy(w,100),compare=control(w);
      for(const k of [w,compare]) {
        if(use==="q")expect(k.cast(0,aim)).toBe(true);
        if(use==="card") {
          const target=k.s.enemies.find(x=>x.id===e.id)!;
          k.damage(target,20,"reflection",false,k.s.player,{damageType:"card",kind:"proc",soloApproval:{} as ForestSoloApproval});
        }
        step(k,80);
      }
      expect(loss(w,e.id)).toBeCloseTo(loss(compare,e.id),6);
      expect(loss(w,e.id)).toBeGreaterThan(0);
    }
  });
});

describe("the saved proof owns the real attack carrier, not an inferred target",()=>{
  it("keeps original arrow position, velocity, range and base power through an untouched reload",()=>{
    const w=demo(1024);give(w);
    const actor=dummy(w,270,14),plain=control(w),hp=actor.hp;
    fire(w);fire(plain);
    const bullet=shot(w)!,f=forestProjectile(bullet)!;
    expect(f.solo).toMatchObject({bullet:bullet.id,claim:{body:{id:actor.id},action:f.attackId,record:w.s.recordId}});
    const raw=JSON.parse(JSON.stringify(w.s)) as Run, reopened=new World(validateRun(raw));
    for(const edit of [
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.bullet++,
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.claim.record="b".repeat(32),
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.claim.action++,
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.claim.body.id--,
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.claim.body.y+=600,
      (s:Run)=>forestProjectile(s.bullets[0])!.solo!.clearThrough=.0001,
      (s:Run)=>delete forestProjectile(s.bullets[0])!.solo,
      (s:Run)=>delete forestProjectile(s.bullets[0])!.soloTarget,
      (s:Run)=>{forestProjectile(s.bullets[0])!.solo!.paid=true;},
      (s:Run)=>{s.bullets[0].vx*=.5;},(s:Run)=>{s.bullets[0].x+=80;},
      (s:Run)=>{s.bullets[0].reflected=true;},(s:Run)=>{s.bullets[0].homing=true;},
      (s:Run)=>{s.bullets[0].pierce++;},
      (s:Run)=>{(forestProjectile(s.bullets[0])!.solo!.direction as unknown as {x:string}).x="1";},
      (s:Run)=>{s.time+=10;},
    ]){
      const corrupt=structuredClone(raw);edit(corrupt);expect(()=>validateRun(corrupt)).toThrow();
    }
    const motion=(b:NonNullable<ReturnType<typeof shot>>)=>[b.id,b.x,b.y,b.vx,b.vy,b.life,b.r,b.damage,forestProjectile(b)?.left];
    for(let frame=0;frame<41;frame++){
      const a=shot(w),b=shot(reopened),c=shot(plain);
      expect(!!a).toBe(!!b);expect(!!a).toBe(!!c);
      if(a&&b&&c){expect(motion(a)).toEqual(motion(b));expect(motion(a)).toEqual(motion(c));}
      w.step(dt,idle);reopened.step(dt,idle);plain.step(dt,idle);
      expect(reopened.s).toEqual(w.s);
    }
    expect(hp-actor.hp).toBeCloseTo(loss(plain,actor.id)*3,6);
    expect(actor.hp).toBeLessThan(hp);
  });
  it("does not award a pre-card missile retroactively after spending a real card and reloading",()=>{
    const w=demo(1025),e=dummy(w,240);
    fire(w);expect(forestProjectile(shot(w)!)?.solo).toBeUndefined();give(w);
    const verified=new World(validateRun(w.s)),plain=control(w);
    step(verified,43);step(plain,43);
    expect(loss(verified,e.id)).toBeGreaterThan(0);
    expect(loss(verified,e.id)).toBeCloseTo(loss(plain,e.id),6);
  });
  it("settles a normal arrow once with no remaining attack to resurrect through loading",()=>{
    const w=demo(2027);give(w);
    const e=dummy(w,99);fire(w);step(w,11);
    expect(shot(w)).toBeUndefined();
    const damage=loss(w,e.id);expect(damage).toBeGreaterThan(0);
    const restored=new World(validateRun(w.s));
    step(w,40);step(restored,40);
    expect(restored.s).toEqual(w.s);
    expect(loss(restored,e.id)).toBe(damage);
  });
  it("rejects copied delayed-sword slots and a forged ordinary damage dispatch",()=>{
    const w=demo(1955);give(w);give(w,"universal_sword_array");
    const target=dummy(w,180,20);step(w,1);
    const saved=validateRun(w.s),normal=new World(saved);
    expect(strikes(w).some(e=>e.soloSword)).toBe(true);
    const invalid=structuredClone(saved),fx=invalid.journey!.growth!.universalRuntime!.effects;
    fx[1]=structuredClone(fx[0]);expect(()=>validateRun(invalid)).toThrow();
    const replacement=structuredClone(saved);
    replacement.journey!.growth!.universalRuntime!.effects[0].soloSword!.claim.record="a".repeat(32);
    expect(()=>validateRun(replacement)).toThrow();
    for(let i=0;i<70;i++){step(w,1);step(normal,1);expect(w.s).toEqual(normal.s);}
    expect(loss(w,target.id)).toBeGreaterThan(0);
    const solo=demo(1960);give(solo);const e=dummy(solo,60),plain=control(solo);
    for(const k of [solo,plain])k.damage(k.s.enemies[0],100,"bow",false,k.s.player,
      {kind:"hit",damageType:"attack",attackId:k.s.nextId++,soloApproval:{} as ForestSoloApproval});
    expect(loss(solo,e.id)).toBe(loss(plain,e.id));
  });
  it("keeps a denied orbit denied when the second body subsequently leaves, even through save",()=>{
    const w=demo(4027);give(w);give(w,"universal_orb_guard");
    const a=dummy(w,97,4),b=dummy(w,-36,101),plain=control(w);
    step(w,1);step(plain,1);
    const c=w.s.journey!.growth!.universalRuntime!.clocks.orbGuard!;
    expect(c.soloOrbit?.state).toBe("denied");
    expect(loss(w,a.id)).toBe(loss(plain,a.id));
    w.s.enemies=w.s.enemies.filter(e=>e.id!==b.id);
    const restored=new World(validateRun(w.s));
    step(w,12);step(restored,12);
    expect(restored.s).toEqual(w.s);
    expect(restored.s.journey!.growth!.universalRuntime!.clocks.orbGuard).toMatchObject({cycle:c.cycle,soloOrbit:{state:"denied"}});
  });
});
