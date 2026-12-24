import {it,expect} from "vitest";
import {fresh,match} from "../tools/campaign-lab/match";
import {builder,snapshot} from "../tools/campaign-lab/policy";
import {World} from "../src/core/world";
import {begin,buy,forge,fuse} from "../src/core/market";
import {createRun} from "../src/core/create";
import {DEFAULT_PROFILE} from "../src/services/storage";
import {spawn} from "../src/core/director";
import {grant} from "../src/core/rewards";

it("replays real purchases, evolution, damage and fusion without advancing the clock",()=>{
  const a=new World(fresh(341)),b=new World(begin(createRun("standard","ranger",341,"fire","ward","forest"),DEFAULT_PROFILE));
  expect(a.s.journey!.gold).toBe(150);
  const plan=builder(a,"weapon",341);
  // Fixture funding is exclusive to this unit test.
  for(const w of [a,b])w.s.journey!.gold=460;
  plan.shop();
  expect(buy(b.s,"bow")).toBe(true);
  expect(buy(b.s,"bow")).toBe(true);
  expect(a.s.player.weapons.bow).toBe(3);
  for(const w of [a,b]){
    grant(w.s,"oath_blood");
    grant(w.s,"oath_hunt");
  }
  plan.shop();
  expect(fuse(b.s,0)).toBe(true);
  for(const w of [a,b]){
    const e=spawn(w,"warden")!;
    expect(e.maxHp).toBe(9000);
    w.damage(e,100,"bow");
    expect(w.s.stats.damage).toBeGreaterThan(0);
  }
  expect(snapshot(a.s)).toEqual(snapshot(b.s));
  expect(a.s.time).toBe(0);
  const c=new World(fresh(99)),d=new World(fresh(99));
  c.s.journey!.gold=d.s.journey!.gold=70;
  const choice=builder(c,"forge",99);
  choice.shop();
  const id=(choice.decisions[0] as {action:string}).action.split(":")[1];
  expect(forge(d.s,d.s.journey!.offers.findIndex(o=>o.id===id))).toBe(true);
  expect(snapshot(c.s)).toEqual(snapshot(d.s));
});

it("reproduces a complete expedition and reconciles its ledgers",()=>{
  const a=match("balanced",1120001);
  expect(a).toEqual(match("balanced",1120001));
  expect(a.bosses).toHaveLength(4);
  expect(a.waves.length).toBe(a.clear?20:a.deaths.at(-1));
  expect(a.waves.reduce((v,w)=>v+w.seconds,0)).toBeCloseTo(a.time,5);
  for(const w of a.waves){
    expect(w.seconds).toBeGreaterThan(0);
    expect(w.income).toBeGreaterThanOrEqual(0);
    expect(w.end.gold).toBeGreaterThanOrEqual(0);
    expect(w.bossDps).toBeLessThanOrEqual(w.totalDps+1e-6);
  }
},120000);

import {newWave,tickWaves} from "../src/core/waves";
import {bossHpMultiplier,ENEMIES} from "../src/data/content";
it("scales only newly admitted standard forest bosses and preserves pursuit HP",()=>{
  for(const mode of ["standard","endless","legacy"] as const){
    const s=mode==="legacy"?createRun("standard","ranger",123):fresh(123);
    if(mode==="endless")s.mode="endless";
    const w=new World(s);
    for(const [i,factor] of [0.75,0.80,1.75,1.50].entries()){
      s.time=150+i*199;
      s.wave=newWave(5*(i+1),s.time);
      tickWaves(w,1/60,spawn);
      const e=s.enemies.find(x=>x.bossOrdinal===i+1)!;
      expect(e.maxHp).toBeCloseTo(ENEMIES[e.kind].hp*bossHpMultiplier(s.time)*(mode==="standard"?factor:1));
      expect(e.hp).toBe(e.maxHp);
      e.hp-=123;
      const hp=e.hp;
      tickWaves(w,1/60,spawn);
      expect(e.hp).toBe(hp);
      if(mode!=="standard")s.enemies=[];
    }
  }
});
