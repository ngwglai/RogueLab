import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const groups=new Map();
for(let seed=2120001;seed<=2120024;seed++){
  const rows=JSON.parse(readFileSync("card-output/"+seed+".json"));
  for(const {id,name,scene,rarity,reference:r,after:a,seed:s} of rows){
    assert.equal(seed,s);
    const key=id+":"+scene;
    const g=groups.get(key)??{id,name,scene,rarity,d:[],k:[],h:[],proc:[],f:[],shield:[]};
    g.proc.push(100*a.proc/a.damage);g.d.push(100*(a.damage/r.damage-1));
    g.k.push(a.kills-r.kills);g.h.push(a.healed-r.healed);g.f.push(a.frozen-r.frozen);g.shield.push(a.shield-r.shield);
    groups.set(key,g);
  }
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const round=x=>Number(x.toFixed(3));
const result={};
for(const {id,name,scene,rarity,d,k,h,f,shield,proc} of groups.values()){
  assert.equal(d.length,24);
  assert(d.every(Number.isFinite));
  const avg=mean(d),se=Math.sqrt(mean(d.map(x=>(x-avg)**2))/23);
  d.sort((a,b)=>a-b);
  const card=result[id]??={name,rarity};
  card[scene]=[avg,(d[11]+d[12])/2,avg-2.069*se,avg+2.069*se,mean(k),mean(h),mean(f),mean(shield),d.filter(v=>Math.abs(v)<1e-8).length,mean(proc)].map(round);
}
for(const [id,card] of Object.entries(result))console.log("MARGINAL "+JSON.stringify([id,card]));
writeFileSync("card-summary.json",JSON.stringify(result,null,2));
