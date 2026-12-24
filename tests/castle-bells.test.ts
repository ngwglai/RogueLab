import { describe, expect, it, vi } from "vitest";
import { createRun } from "../src/core/create";
import { World } from "../src/core/world";
import { spawn, ai } from "../src/core/director";
import { MAPS, mapDefinition } from "../src/data/maps";
import { CASTLE_MAP_ID, CASTLE_RULESET, CASTLE_PILLARS, CASTLE_ARENA, CASTLE_BOSS_IDS } from "../src/data/castleMap";
import { CASTLE_BELLS, CASTLE_BELL_KINDS, CASTLE_BELL_BALANCE, type CastleBellKind } from "../src/data/castleBells";
import {
  castleBellView, castleBellSeconds, castleTollByOrdinal,
  castleBellStatusText, castleTollsAt, validCastleBellConfig,
} from "../src/core/castleBells";
import { CASTLE_BELL_SFX, CASTLE_SFX } from "../src/data/audio";
import { begin } from "../src/core/market";
import { route, blank } from "../src/core/campaign";
import { FOREST_SAMPLE_RULESET, runSlotKeys } from "../src/core/rulesets";
import { validateRun, DEFAULT_PROFILE } from "../src/services/storage";
import { newWave } from "../src/core/waves";
import { distance, move } from "../src/core/math";
import { castleVisualState, paintCastleBackdrop } from "../src/render/castleScene";
import { LIMITS } from "../src/data/content";
import { existsSync, readFileSync } from "node:fs";

const idle = { x: 0, y: 0, aim: { x: 1800, y: 1000 } };
const dt = 0.025;
const billing = (kind: CastleBellKind) => {
  for (let seed = 1; seed < 300; seed++)
    if (castleTollByOrdinal(seed, 1)?.kind === kind) return seed;
  throw new Error("test requires a real seed for " + kind);
};
function castle(seed: number, time = 0, economy = false) {
  const s = createRun("standard","ranger",seed,undefined,undefined,CASTLE_MAP_ID,CASTLE_RULESET);
  if (economy) begin(s, { ...DEFAULT_PROFILE, progress: { ...blank(), stars: {garden: 1} } });
  // Explicit elapsed time fixture. Does not set or call an active event; the real
  // World must cross it in the tests. Keeps unrelated normal wave spawns out.
  if (time) {
    s.time = time;
    s.environment!.castleBell!.elapsed = time;
    s.wave = newWave(1,time);
    s.wave.processed = s.wave.spawned = s.wave.budget;
    s.wave.status = "active";
    s.wave.announced = true;
    s.player.weaponTimers.bow = 999;
  }
  const w = new World(s);
  vi.spyOn(w,"sound");
  return w;
}
const nearToll = (kind: CastleBellKind, economy = true) => castle(billing(kind), 26 - dt / 2, economy);
function effects(g: World) {
  return vi.mocked(g.sound).mock.calls.filter(([name]) => name === CASTLE_BELL_SFX).length;
}
function paintLog() {
  const data: { method: string; args: unknown[] }[] = [];
  const g: any = new Proxy({}, { get: (_o, key) => (...args: unknown[]) => {
    data.push({ method: String(key), args }); return g;
  } });
  return { data, g };
}

describe("distinct authored castle scene and saved boundary", () => {
  it("uses a separate map and edition; does not advertise or convert the original ruins", () => {
    const old = createRun("standard","ranger",47,undefined,undefined,"eclipse");
    const before = structuredClone(old);
    expect(validateRun(old).environment).toEqual(before.environment);
    expect(old).toEqual(before);
    expect(old.environment!.mapId).toBe("eclipse");
    expect(MAPS.eclipse.name).toBe("月蚀遗迹");
    expect(MAPS.eclipse.bosses).toEqual(["warden","eclipseSaint","mirrorMaiden","eclipseSaint"]);
    expect(Object.keys(MAPS)).toEqual(["forest","cavern","garden","eclipse"]);
    expect(route).toEqual(["forest","cavern","garden","eclipse"]);
    expect(mapDefinition("castle").name).toBe("永夜城堡");
    expect(mapDefinition("castle").bosses).toEqual([]);
    expect(CASTLE_BOSS_IDS).toEqual(["eina","shion","mia","selena"]);
    expect(castle(47).s.environment!.mapId).toBe("castle");
    expect(() => createRun("standard","ranger",47,undefined,undefined,"castle")).toThrow();
    expect(() => createRun("standard","ranger",47,undefined,undefined,"eclipse",CASTLE_RULESET)).toThrow();
    expect(() => createRun("standard","ranger",47,undefined,undefined,"castle",FOREST_SAMPLE_RULESET)).toThrow();
    expect(()=>runSlotKeys(CASTLE_RULESET)).toThrow();
    expect(new Set([undefined,FOREST_SAMPLE_RULESET].flatMap((x) => Object.values(runSlotKeys(x)))).size).toBe(4);
  });
  it("catches corrupt castle clocks, illegal terrain and cross-edition payloads", () => {
    const base = castle(299,.5,true).s;
    for (const edit of [
      (s: any) => delete s.environment.castleBell,
      (s: any) => s.environment.castleBell.elapsed = -1,
      (s: any) => s.environment.castleBell.elapsed = s.time + 1,
      (s: any) => s.environment.castleBell.schema = 2,
      (s: any) => s.environment.castleBell.active = "manaTide",
      (s: any) => s.rocks.splice(0,1),
      (s: any) => s.rocks[0].r += 1,
      (s: any) => delete s.ruleset,
      (s: any) => s.environment.mapId = "eclipse",
      (s: any) => s.version = 4,
      (s: any) => s.seed = 2 ** 32,
    ]) {
      const s = structuredClone(base); edit(s);
      expect(() => validateRun(s,"castle-base")).toThrow();
    }
    const old = createRun("standard", "ranger",42,undefined,undefined,"eclipse");
    old.environment!.castleBell = {schema:1,elapsed:0};
    expect(() => validateRun(old)).toThrow();
  });
  it("spawns on the red-carpet approach and leaves the central run and both circulation loops genuinely open", () => {
    const w = castle(2);
    expect(w.s.player).toMatchObject(CASTLE_ARENA.spawn);
    expect(w.s.rocks).toEqual(CASTLE_PILLARS);
    expect(Math.min(...w.s.rocks.map((r) => distance(r,CASTLE_ARENA.hallCenter)-r.r))).toBeGreaterThan(600);
    // These are real capsule walks on the authored solids, not texture-derived guesses.
    for (const side of [860,2740]) {
      const pos = { ...CASTLE_ARENA.spawn };
      for (const end of [{x:1800,y:1800},{x:1800,y:700},{x:side,y:700},{x:side,y:2515},{x:1800,y:2515}]) {
        const n = Math.ceil(distance(pos,end) / 8);
        const dx=(end.x-pos.x)/n, dy=(end.y-pos.y)/n;
        for (let i=0;i<n;i++) move(pos,dx,dy,16,w.s.rocks);
        expect(distance(pos,end)).toBeLessThan(1e-6);
      }
    }
    const r = w.s.rocks[0], p = {x:r.x-r.r-22,y:r.y};
    for(let i=0;i<15;i++) move(p,4,0,16,w.s.rocks);
    expect(distance(p,r)).toBeGreaterThanOrEqual(16+r.r-1e-7);
  });
});
describe("midnight schedule, gameplay effects, and re-entry", () => {
  it("has bounded phased seeded schedules, checkpoint-stable identities and a valid config", () => {
    expect(validCastleBellConfig(CASTLE_BELLS)).toBe(true);
    expect(validCastleBellConfig({ ...CASTLE_BELLS, warningS: 31 })).toBe(false);
    expect([...new Set(Array.from({length:40},(_,i)=>castleTollByOrdinal(i,1)!.kind))].sort())
      .toEqual([...CASTLE_BELL_KINDS].sort());
    const a = Array.from({length:80},(_,i)=>castleTollByOrdinal(542,i+1)!);
    expect(a.slice(0,6).map((m)=>m.at)).toEqual([26,66,106,146,184,216]);
    expect(a[15].at).toBe(540);
    expect(a.every((v,i)=>i===0 || v.at-CASTLE_BELLS.warningS > a[i-1].endsAt)).toBe(true);
    expect(a.every((v)=>castleTollsAt(542,v.at).last?.kind===v.kind)).toBe(true);
    expect(castleTollsAt(542,990e6).next?.at).toBeGreaterThan(990e6);
    expect(castleTollsAt(0,26).last).toEqual(castleTollsAt(0,26).last);
    const tuned = { ...CASTLE_BELLS, periods: [{ ...CASTLE_BELLS.periods[0], every: 56,
      weights: {bloodMoon:0,goldenNight:0,undeadRise:0,manaTide:1,blackout:0,timeStasis:0} }] };
    expect(validCastleBellConfig(tuned)).toBe(true);
    expect(castleTollByOrdinal(1,2,tuned)).toMatchObject({kind:"manaTide",at:82});
  });
  it("rings once at the real crossing (also after warning load), loses no clock to pause and never replays a toll on load", () => {
    const w = nearToll("bloodMoon");
    expect(castleBellView(w.s)).toMatchObject({stage:"warning",kind:"bloodMoon"});
    expect(castleBellStatusText(w.s)).toContain("血月");
    const archived = validateRun(w.s,"castle-base");
    w.s.phase = "upgrade";
    w.step(0.03,idle);
    expect(w.s.environment!.castleBell!.elapsed).toBe(26-dt/2);
    expect(effects(w)).toBe(0);
    const after = new World(archived);
    vi.spyOn(after,"sound");
    after.step(dt,idle);
    expect(castleBellView(after.s)).toMatchObject({stage:"active",kind:"bloodMoon"});
    expect(effects(after)).toBe(1);
    const copy = new World(validateRun(after.s,"castle-base"));
    vi.spyOn(copy,"sound");
    copy.step(dt,idle);
    after.step(dt,idle);
    expect(effects(copy)).toBe(0);
    expect(effects(after)).toBe(1);
    expect(copy.s).toEqual(after.s);
  });
  it("pauses just the combat clock and suppresses effect accrual during a real clear rest", () => {
    const w=nearToll("manaTide",false);
    w.s.wave!.status="resting"; w.s.wave!.restUntil=w.s.time+0.14;
    w.s.player.cooldowns=[5,6,7];
    for(let i=0;i<4;i++)w.step(dt,idle);
    expect(w.s.environment!.castleBell!.elapsed).toBe(26-dt/2);
    expect(castleBellView(w.s)?.stage).toBe("resting");
    expect(effects(w)).toBe(0);
    expect(w.s.player.cooldowns[0]).toBeCloseTo(4.9,8);
    for(let i=0;i<6;i++)w.step(dt,idle);
    expect(effects(w)).toBe(1);
    expect(w.s.environment!.castleBell!.elapsed).toBeGreaterThan(26);
  });
  it("actually speeds walkers and ranged ghost movement, not their attack clocks; effects do not change base stats", () => {
    const yes=nearToll("bloodMoon"), no=nearToll("blackout");
    const setup = (w:World) => [
      spawn(w,"crawler",{x:2000,y:2550})!, spawn(w,"ghost",{x:2050,y:2480})!,
    ];
    const a=setup(yes), b=setup(no);
    const begin=a.map(e=>({x:e.x,y:e.y,speed:e.speed}));
    for(const es of [a,b])for(const e of es)e.timer=2;
    for(let i=0;i<10;i++) { yes.step(dt,idle); no.step(dt,idle); }
    for(let i=0;i<a.length;i++) {
      expect(distance(a[i],begin[i])).toBeGreaterThan(distance(b[i],begin[i])*1.17);
      expect(a[i].timer).toBeCloseTo(b[i].timer,9);
      expect(a[i].speed).toBe(begin[i].speed);
    }
  });
  it("credits extra victim gold exactly once on the ordinary settlement path, preserving the base kill ledger", () => {
    const rich=nearToll("goldenNight"), control=nearToll("bloodMoon");
    for(const w of [rich,control]) {
      const enemies=[spawn(w,"crawler",{x:2060,y:2480})!,spawn(w,"runner",{x:2150,y:2500},true)!];
      for(const e of enemies)w.damage(e,1e6,"verification",false);
      w.step(dt,idle);
      expect(w.s.stats.kills).toBe(2);
    }
    const extra=CASTLE_BELL_BALANCE.goldCommon+CASTLE_BELL_BALANCE.goldElite;
    expect(rich.s.journey!.gold-control.s.journey!.gold).toBe(extra);
    expect(rich.effects.filter((e)=>e.kind==="castleGold")).toHaveLength(2);
    const recovered=new World(validateRun(rich.s,"castle-base")), gold=recovered.s.journey!.gold;
    recovered.step(dt,idle);
    expect(recovered.s.journey!.gold).toBe(gold);
    const f=spawn(recovered,"crawler",{x:2200,y:2500})!;
    f.hp=0;
    f.behavior={facing:0,shield:0,shieldTime:0,shieldOwner:0,summonOwner:1,child:true,rewardless:true,warning:0,target:null,reflecting:0,awakened:false,copied:[],healUntil:0};
    recovered.step(dt,idle);
    expect(recovered.s.journey!.gold).toBe(gold);
  });
  it("admits actual independently positioned wraiths, at most one bounded batch, with valid save receipts", () => {
    const w=nearToll("undeadRise");
    w.step(dt,idle);
    const group=w.s.enemies.filter(e=>e.castleBellOrdinal!==undefined);
    expect(group).toHaveLength(CASTLE_BELL_BALANCE.wraithBatch);
    expect(new Set(group.map(e=>e.id)).size).toBe(group.length);
    expect(group.every(e=>e.kind==="ghost" && e.hp>0 && e.castleBellOrdinal===1 &&
      distance(e,w.s.player)>=CASTLE_BELL_BALANCE.wraithMinPlayerDistance &&
      w.s.rocks.every(r=>distance(r,e)>r.r+e.r))).toBe(true);
    const re=new World(validateRun(w.s,"castle-base"));
    vi.spyOn(re,"sound");
    expect(re.s.enemies.map(e=>e.castleBellOrdinal)).toEqual(group.map(()=>1));
    re.step(dt,idle);
    expect(re.s.enemies.filter(e=>e.castleBellOrdinal!==undefined)).toHaveLength(group.length);
    expect(effects(re)).toBe(0);
    const forged=structuredClone(re.s);
    forged.enemies.find(e=>e.castleBellOrdinal)!.castleBellOrdinal=100;
    expect(()=>validateRun(forged,"castle-base")).toThrow();
    const capped=nearToll("undeadRise");
    while(capped.s.enemies.length<LIMITS.enemies-5) spawn(capped,"guard",{x:500,y:550});
    capped.step(dt,idle);
    expect(capped.s.enemies.filter(e=>e.castleBellOrdinal!==undefined)).toHaveLength(2);
    expect(capped.s.enemies.length).toBe(LIMITS.enemies-3);
    capped.s.enemies=[];
    capped.step(dt,idle);
    expect(capped.s.enemies).toHaveLength(0);
  });
  it("ticks actual Q/E/R cooldown faster during magic without shortening dash, invulnerability or the programmed base", () => {
    const c = nearToll("manaTide"), d = nearToll("bloodMoon");
    for(const w of [c,d]) { w.s.player.cooldowns=[8,9,10]; w.s.player.dashCd=2; w.s.player.invincible=2; }
    c.step(dt,idle); d.step(dt,idle);
    const extra = (CASTLE_BELL_BALANCE.manaTideRate-1)*dt/2;
    for(let i=0;i<3;i++)expect(d.s.player.cooldowns[i]-c.s.player.cooldowns[i]).toBeCloseTo(extra,10);
    expect(c.s.player.dashCd).toBe(d.s.player.dashCd);
    expect(c.s.player.invincible).toBe(d.s.player.invincible);
    expect(c.s.player.cooldown).toBe(d.s.player.cooldown);
    c.s.time=36-dt/2; c.s.environment!.castleBell!.elapsed=c.s.time; c.s.wave!.startedAt=c.s.time;
    expect(castleBellView(c.s)?.kind).toBe("manaTide");
    const before=c.s.player.cooldowns[0];
    c.step(dt,idle);
    expect(before-c.s.player.cooldowns[0]).toBeCloseTo(dt+extra,10);
    c.step(dt,idle);
    expect(castleBellSeconds(c.s,"manaTide",dt)).toBe(0);
  });
  it("blackout only grades backdrop commands; danger, moving enemies, and visual instructions remain distinct", () => {
    const dark=nearToll("blackout"), bright=nearToll("goldenNight");
    const before=castleVisualState(dark.s);
    expect(before.blackout).toBe(false);
    dark.step(dt,idle);bright.step(dt,idle);
    const state = castleVisualState(dark.s);
    expect(state).toMatchObject({blackout:true,foregroundGain:1});
    expect(state.floorLight).toBeLessThan(1);
    expect(state.lampStrength).toBeLessThan(.2);
    expect(castleBellStatusText(dark.s)).toMatch(/黑暗降临.*危险仍可看清/);
    const e=spawn(dark,"archer",{x:2095,y:2470})!;
    const c=paintLog(), d=paintLog();
    const view={x:870,y:1980,w:650,h:680};
    paintCastleBackdrop(c.g,dark.s,view,false);
    paintCastleBackdrop(d.g,bright.s,view,false);
    expect(c.data.length).toBeGreaterThan(70);
    expect(c.data.filter(({method})=>method==="strokeCircle")).not.toHaveLength(0);
    expect(c.data.filter(({method})=>method==="fillEllipse").length).toBeLessThan(d.data.filter(({method})=>method==="fillEllipse").length);
    const bell=paintLog(), at=CASTLE_ARENA.mobileBell;
    paintCastleBackdrop(bell.g,dark.s,{x:at.x-150,y:at.y-150,w:300,h:300},false);
    expect(bell.data.some(({method,args})=>method==="fillEllipse"&&args[2]===13&&args[3]===9)).toBe(true);
    expect(bell.data.some(({method,args})=>method==="strokeCircle"&&args[0]===150&&args[1]===160)).toBe(false);
    e.timer=0; ai(dark,dt);
    expect(dark.s.bullets.some((b)=>b.enemy)).toBe(true);
    expect(e.hp).toBeGreaterThan(0);
  });
  it("time stasis freezes ordinary actions and contact, not ongoing damage, elite actions, projectiles or player's clocks", () => {
    const w=nearToll("timeStasis");
    w.step(dt,idle);
    const o=spawn(w,"archer",{x:2220,y:2550})!, elite=spawn(w,"archer",{x:2250,y:2470},true)!;
    const contact=spawn(w,"crawler",{x:w.s.player.x,y:w.s.player.y})!;
    o.timer=0; elite.timer=0;
    w.s.player.invincible=0;
    const pos={x:o.x,y:o.y}, hp=w.s.player.hp;
    const beforeElite={x:elite.x,y:elite.y};
    const hpO=o.hp; o.burn=1; o.burnPower=3; o.burnSource="test-burn";
    w.s.player.cooldowns=[2,3,4];
    w.step(dt,idle);
    expect(o).toMatchObject(pos);
    expect(o.timer).toBe(0);
    expect(o.hp).toBeLessThan(hpO);
    expect(distance(elite,beforeElite)).toBeGreaterThan(0);
    expect(w.s.bullets.filter(b=>b.enemy)).toHaveLength(1);
    expect(w.s.player.hp).toBeGreaterThanOrEqual(hp);
    expect(w.s.player.cooldowns[0]).toBeCloseTo(2-dt,10);
    expect(contact.x).toBe(w.s.player.x);
    w.s.enemies=w.s.enemies.filter(e=>e!==contact);
    w.s.time=30;w.s.environment!.castleBell!.elapsed=30;w.s.wave!.startedAt=30;
    w.step(dt,idle);
    expect(o.timer).toBeGreaterThan(0);
    expect(distance(o,pos)).toBeGreaterThan(0);
  });
  it("unreleased boss schedule produces no pretend victory and does not invoke original lunar fields", () => {
    const w=castle(3,29,true);
    w.s.wave=newWave(20,w.s.time-100);
    w.step(dt,idle);
    expect(w.s.phase).toBe("playing");
    expect(w.s.bossIndex).toBe(0);
    expect(w.s.wave!.number).toBe(21);
    expect(w.s.environment!.fields).toHaveLength(0);
    expect(w.s.enemies.every(e=>e.kind!=="eclipseSaint")).toBe(true);
  });
  it("has a genuine local bell sound with a matching one-shot media entry", () => {
    expect(CASTLE_SFX[CASTLE_BELL_SFX]).toMatchObject({file:CASTLE_BELL_SFX,group:"environment"});
    const file=`qa/audio/sfx/${CASTLE_BELL_SFX}.mp3`;
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).length).toBeGreaterThan(8_000);
  });
});
