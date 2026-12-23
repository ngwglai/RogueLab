import {World} from "../../src/core/world";
import {createRun} from "../../src/core/create";
import {begin} from "../../src/core/market";
import {blank,rating} from "../../src/core/campaign";
import {DEFAULT_PROFILE} from "../../src/services/storage";
import {CombatPolicy,COMBAT_V3} from "../../src/ai/combat";
import {observe} from "../../src/ai/types";
import {BOSS_MOVES} from "../../src/core/bossPatterns";
import {ENEMIES} from "../../src/data/content";
import type {Enemy,Input,Run} from "../../src/core/types";
import {builder,snapshot,type Strategy} from "./policy";

export function fresh(seed:number){
  return begin(createRun("standard","ranger",seed,"fire","ward","forest"),
    {...DEFAULT_PROFILE,progress:blank()});
}

function arrival(s:Run,e:Enemy){
  return {id:e.id,kind:e.kind,wave:s.wave!.number,time:s.time,hp:e.maxHp,build:snapshot(s),
    firstCast:null as number|null, casts:{} as Record<string,number>, cycles:0,
    damageToPlayer:0,endHp:{} as Record<number,number>,killWave:null as number|null,
    ttk:null as number|null,remaining:e.maxHp,damage10:0};
}
class Meter extends World {
  bosses=new Map<number,ReturnType<typeof arrival>>();
  live=new Map<number,Enemy>();
  single=0;
  track(e:Enemy){
    if(this.bosses.has(e.id))return;
    this.bosses.set(e.id,arrival(this.s,e));
    this.live.set(e.id,e);
  }
  override damage(...args:Parameters<World["damage"]>){
    const e=args[0],boss=ENEMIES[e.kind].boss;
    if(boss)this.track(e);
    super.damage(...args);
  }
  override hurt(amount:number,kind?:"ambient",owner?:number){
    const before=this.s.stats.taken;
    super.hurt(amount,kind);
    if(owner!==undefined){
      const b=this.bosses.get(owner);
      if(b)b.damageToPlayer+=this.s.stats.taken-before;
    }
  }
  read(){
    const s=this.s;
    if(s.bossIndex>this.bosses.size)
      for(const e of s.enemies)if(ENEMIES[e.kind].boss)this.track(e);
    for(const [id,e] of this.live){
      const b=this.bosses.get(id)!;
      this.single+=b.remaining-Math.max(0,e.hp);
      b.remaining=Math.max(0,e.hp);
      if(s.time-b.time<=10)b.damage10=b.hp-b.remaining;
      if(e.phase){
        b.firstCast??=s.time-b.time;
        BOSS_MOVES[e.kind].forEach((name,i)=>b.casts[name]=Math.floor((e.phase+2-i)/3));
        b.cycles=Math.floor(e.phase/3);
      }
      if(e.hp<=0){
        b.ttk=s.time-b.time;
        b.killWave=s.wave!.number;
        this.live.delete(id);
      }
    }
  }
}

function mark(w:Meter){
  const s=w.s;
  return {wave:s.wave!.number,time:s.time,build:snapshot(s),single:w.single,
    stats:{...s.stats,bySource:{...s.stats.bySource}},rng:s.rng};
}
export function match(strategy:Strategy,seed:number,hz:20|60=60){
  const s=fresh(seed),w=new Meter(s),ai=new CombatPolicy({...COMBAT_V3,directions:12}),build=builder(w,strategy,seed);
  let start=mark(w),spent=0,frames=0,guard=0,nextShop=0;
  const waves:ReturnType<typeof waveRow>[]=[],deaths:number[]=[];
  let input:Input={x:0,y:0,aim:s.player};
  function waveRow(end:ReturnType<typeof mark>){
    const seconds=end.time-start.time,delta=end.stats.damage-start.stats.damage;
    if(seconds<=0)throw Error("Invalid wave clock");
    const bySource=Object.fromEntries(Object.entries(end.stats.bySource).map(([id,v])=>{
      const damage=v-(start.stats.bySource[id]||0);
      return [id,{damage,share:delta?damage/delta:0}];
    }));
    return {wave:start.wave,seconds,totalDps:delta/seconds,bossDps:(end.single-start.single)/seconds,
      bySource,kills:end.stats.kills-start.stats.kills,taken:end.stats.taken-start.stats.taken,
      healed:end.stats.healed-start.stats.healed,spent,income:end.build.gold-start.build.gold+spent,
      start:start.build,end:end.build,rng:end.rng};
  }
  function finish(end:ReturnType<typeof mark>){
    waves.push(waveRow(end));
    spent=0;
  }
  while(s.phase!=="dead"&&s.phase!=="victory"){
    if(++guard>hz*1000+5000)throw Error("Clock stalled "+seed+" "+s.phase);
    if(s.phase==="dying"||s.phase==="reviving"){w.advancePresentation(1/hz);continue}
    if(s.phase==="revive"){if(!w.revive())throw Error("Revival rejected");continue}
    if(s.phase==="upgrade"){build.choose();nextShop=frames;continue}
    if(frames>=nextShop){
      const balance=s.journey!.gold;
      build.shop();
      spent+=balance-s.journey!.gold;
      nextShop=frames+hz;
    }
    if(frames%(hz/10)===0)input=ai.act(observe(s));
    const wave=s.wave!;
    const boundary=s.time+2/hz>=wave.startedAt+wave.duration?mark(w):undefined;
    const previousDeaths=s.revival!.deaths;
    w.step(1/hz,input);
    frames++;
    if(s.revival!.deaths>previousDeaths)deaths.push(s.wave!.number);
    if(s.wave!.number!==start.wave){
      if(!boundary)throw Error("Unexpected early transition");
      for(const id of w.live.keys()){
        const b=w.bosses.get(id)!;
        b.endHp[start.wave]=b.remaining;
      }
      finish(boundary);
      start={...boundary,wave:s.wave!.number};
      nextShop=frames;
    }
    w.read();
  }
  finish(mark(w));
  for(const b of w.bosses.values()){
    if(b.ttk===null)b.endHp[s.wave!.number]=b.remaining;
    else b.endHp[b.killWave!]=0;
  }
  const bosses=[5,10,15,20].map(wave=>{
    const b=[...w.bosses.values()].find(x=>x.wave===wave);
    return {...b,wave,status:!b?"unreached":b.ttk===null?"alive":b.killWave===wave?"same":"later"};
  });
  if(w.bosses.size!==s.bossIndex||bosses.filter(x=>x.ttk!=null).length!==s.stats.bosses)
    throw Error("Boss accounting mismatch "+seed);
  return {strategy,seed,hz,investmentSwitch:strategy==="economy"?(waves[9]?10:null):null,decisionHz:10,directions:12,character:s.character,skills:s.player.skills,map:"forest",mode:s.mode,
    ranks:s.journey!.ranks,reason:s.phase,clear:s.phase==="victory",stars:rating(s),all:s.stats.bosses===4,
    deaths,revives:s.revival!.used,time:s.time,rng:s.rng,waves,bosses,decisions:build.decisions};
}
