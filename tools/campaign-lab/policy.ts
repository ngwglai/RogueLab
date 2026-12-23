import {buy, forge, fuse, price, ready} from "../../src/core/market";
import {WEAPONS, UPGRADES} from "../../src/data/content";
import {recipes} from "../../src/data/contracts";
import type {Run, WeaponId} from "../../src/core/types";
import {World} from "../../src/core/world";

export const strategies = ["random","balanced","weapon","forge","economy","contract","burst","survival"] as const;
export type Strategy = typeof strategies[number];
const weapons = Object.keys(WEAPONS) as WeaponId[];
const defense = /^(vitality|fortress|armor|renew|recovery|stride|march|skill_e|shield|guard)/;
const offense = /^(power|vigor|tempo|focus|critical|ascend|execution|skill_[qr]|haste|clock|fork|pierce|split|satellite|swarm)|_(power|quick|master)$/;
const income = /^(oath_gold|oath_study|scholar|magnet|reach|harvest|chest)/;

export function snapshot(s: Run) {
  const p=s.player,j=s.journey!;
  return {gold:j.gold, rolls:j.rolls, fused:[...j.fused], level:p.level, xp:p.xp,
    hp:p.hp, maxHp:p.maxHp, shield:p.shield, attack:p.attack, crit:p.crit,
    cooldown:p.cooldown, speed:p.speed, regen:p.regen, magnet:p.magnet,
    weapons:{...p.weapons}, cards:{...p.upgrades}, damage:s.stats.damage};
}

export function builder(w:World, strategy:Strategy, seed:number) {
  const s=w.s, j=s.journey!, p=s.player;
  let state=seed^0x5f3759df;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const decisions:object[]=[];
  function log(action:string, offered:unknown, execute:()=>boolean) {
    const before=snapshot(s), rng=s.rng;
    if(!execute()) throw Error("Rejected "+action+" at "+s.time);
    decisions.push({time:s.time,wave:s.wave!.number,action,offered,before,after:snapshot(s),rngBefore:rng,rngAfter:s.rng});
  }
  function score(id:string) {
    if(id.startsWith("hex_")){
      if(strategy==="survival")return id==="hex_damage"?8:1;
      if(strategy==="burst")return id==="hex_regen"?8:1;
      return id==="hex_xp"&&s.wave!.number>=15?8:id==="hex_regen"?5:2;
    }
    const recipe=recipes.find(r=>r.pair.includes(id));
    if(strategy==="contract" && recipe) return recipe.pair.some(x=>p.upgrades[x])?100:50;
    if(strategy==="economy" && s.wave!.number<10 && income.test(id)) return 45;
    if(id==="cleanse"||id==="baptism") return strategy==="survival"?40:12;
    if(strategy==="burst"&&/^(oath_blood|oath_clock|oath_hunt)$/.test(id))return 20;
    if(defense.test(id)) return strategy==="survival"?30:strategy==="burst"?1:p.hp<p.maxHp*.6?16:6;
    if(offense.test(id)) return strategy==="burst"?18:9;
    return 3+(UPGRADES.find(u=>u.id===id)?.rarity??0);
  }
  function pick<T>(items:T[], value:(x:T)=>number) {
    if(!items.length) throw Error("Empty choice");
    if(strategy==="random") return items[Math.floor(roll()*items.length)];
    return items.reduce((a,b)=>value(b)>value(a)?b:a);
  }
  function choose(){
    const id=pick(s.choices,score);
    log("card:"+id,[...s.choices],()=>w.choose(id));
  }
  function shop(){
    recipes.forEach((r,i)=>{if(ready(s,i))log("fuse:"+i,r.pair,()=>fuse(s,i))});
    for(let n=0;n<500;n++){
      const options=weapons.filter(id=>(p.weapons[id]??0)<3).map(id=>{
        const rank=p.weapons[id]??0;
        return {action:"buy:"+id, cost:price(s,id), value:
          strategy==="weapon"?60+rank:strategy==="forge"?2:
          strategy==="burst"?[25,10,8][rank]:strategy==="survival"?5:rank===0?13:10+rank,
          execute:()=>buy(s,id)};
      });
      const fee=price(s);
      j.offers.forEach(({id,layers},i)=>options.push({action:"forge:"+id,cost:fee,
        value:score(id)*layers+(strategy==="forge"?12:0),execute:()=>forge(s,i)}));
      const affordable=options.filter(o=>o.cost<=j.gold);
      if(!affordable.length)return;
      // Only random samples a prefiltered menu. Other strategies may save for a higher priority.
      const best=pick(strategy==="random"?affordable:options,o=>o.value);
      if(best.cost>j.gold)return;
      log(best.action,{offers:j.offers.map(x=>({...x})),cost:best.cost},best.execute);
    }
    throw Error("Shop did not converge");
  }
  return {choose,shop,decisions};
}
