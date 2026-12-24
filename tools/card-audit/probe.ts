/** Marginal one-card probe. Only fixture setup changes state outside the game APIs. */
import {mkdirSync,writeFileSync} from "node:fs";
import {createRun} from "../../src/core/create";
import {World} from "../../src/core/world";
import {begin,buy,forge} from "../../src/core/market";
import {grant} from "../../src/core/rewards";
import {blank} from "../../src/core/campaign";
import {DEFAULT_PROFILE} from "../../src/services/storage";
import {newWave} from "../../src/core/waves";
import {behavior} from "../../src/core/enemyBehavior";
import {spawn} from "../../src/core/director";
import {eligible} from "../../src/core/cardPool";
import {catalogue,isBody} from "../../src/data/contracts";
import type {Run} from "../../src/core/types";
import {strict as assert} from "node:assert";

function add(s:Run,id:string){
  const card=catalogue.find(c=>c.id===id)!;
  if(!isBody(card))return assert(grant(s,id),id);
  s.journey!.offers[0]={id,layers:1};
  assert(forge(s,0),id);
}

const stress=process.argv.includes("--stress");
const duration=stress?45:10;
const scenes=stress?["far","pack","ice","bow","evolved"] as const:["far","finish","pack","ice","bow","evolved"] as const;
type Scene=typeof scenes[number];
function fixture(seed:number,scene:Scene){
  const s=begin(createRun("standard","ranger",seed,scene==="ice"?"ice":"fire","ward","forest"),
    {...DEFAULT_PROFILE,progress:blank()});
  s.journey!.gold=50000;
  s.player.level=30;
  if(scene!=="bow"){
    for(const id of ["blade","ember","orbit","drone"] as const)assert(buy(s,id));
  }
  if(scene==="evolved"){
    for(const id of ["bow","blade","ember","orbit","drone"] as const){
      assert(buy(s,id));assert(buy(s,id));
    }
  }
  for(const id of ["critical","burn","shatter"])add(s,id);
  if(stress){
    // Remove event backlog, vary synergy and tankiness, then sample a longer window.
    s.nextEvent=9999;
    if(scene==="far"||scene==="bow"){
      for(let i=0;i<6;i++)add(s,"critical");
      for(let i=0;i<3;i++)add(s,"burn");
    }
    if(scene==="ice")add(s,"twin_resonance");
  }
  s.time=350;
  s.wave=newWave(10,s.time);
  s.wave.processed=s.wave.budget;
  s.bossIndex=2;
  s.rocks=[];
  s.player.invincible=duration+1;
  s.player.hp=s.player.maxHp/2;
  const w=new World(s);
  const delta=(seed%11-5)*3;
  if(scene==="far"||scene==="finish"){
    const e=spawn(w,"warden",{x:s.player.x+(scene==="far"?325:105)+delta,y:s.player.y})!;
    e.speed=0;e.timer=99;e.hp=scene==="far"?1000000:200000;e.maxHp=1000000;
  }
  return s;
}

function trial(base:Run,scene:Scene,id:string){
  const s=structuredClone(base);
  if(id==="final_judgment"||id==="execution-control")add(s,"execution");
  if(id&&id!=="execution-control")add(s,id);
  // Equalise RNG after buying a layer / awarding a card. No future rolls inspected.
  s.rng=base.rng;
  const w=new World(s),p=s.player;
  let frozen=0;
  for(let f=0;f<duration*60;f++){
    if(scene!=="far"&&scene!=="finish"&&f%(stress?169:120)===0){
      for(let i=0;i<(stress?5:10);i++){
        const a=i*2.39996+f/90+s.seed%19;
        const d=90+(i*47+s.seed)%260;
        const e=spawn(w,"crawler",{x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})!;
        e.hp=e.maxHp=stress?1800:500;
        behavior(e).rewardless=true;
      }
    }
    const near=s.enemies.filter(e=>e.hp>0).sort((a,b)=>
      Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
    const aim=near?{x:near.x,y:near.y}:{x:p.x+100,y:p.y};
    w.step(1/60,{x:0,y:0,aim,skills:[true,true,true]});
    frozen+=s.enemies.filter(e=>e.freeze>0).length/60;
    assert.equal(s.phase,"playing");
  }
  return {damage:s.stats.damage,kills:s.stats.kills,shield:p.shield,healed:s.stats.healed,frozen,proc:s.stats.bySource[id]||0};
}

const start=Number(process.argv[2]??0),count=Number(process.argv[3]??1);
mkdirSync("card-output",{recursive:true});
for(let n=start;n<start+count;n++){
  const seed=2120001+n;
  const rows=[];
  for(const scene of scenes){
    const s=fixture(seed,scene);
    const control=trial(s,scene,"");
    if(n===0)assert.deepEqual(control,trial(s,scene,""));
    assert(control.damage>0);
    const cards=[...eligible(s),...eligible(s,"positive",true)]
      .filter(c=>["技能","机制","属性"].includes(c.type));
    for(const id of [...cards.map(c=>c.id),"final_judgment"]){
      if(stress&&!["star_chain","ember_cycle","orbit_resonance","frostfire","crystal_fracture","blood_hunt","satellite","split","haste","power","specialist","pierce","wildfire"].includes(id))continue;
      const reference=id==="final_judgment"?trial(s,scene,"execution-control"):control;
      const after=trial(s,scene,id);
      const card=catalogue.find(c=>c.id===id)!;
      rows.push({id,name:card.name,rarity:card.rarity,scene,seed,reference,after});
    }
  }
  console.log("Probed",seed,rows.length);
  writeFileSync("card-output/"+seed+".json",JSON.stringify(rows));
}
