import {readdirSync,readFileSync,writeFileSync} from "node:fs";
import type {match} from "./match";
import {strategies} from "./policy";
type Row=ReturnType<typeof match>&{sha:string};
const dir="lab-output";
const rows:Row[]=readdirSync(dir).filter(f=>f.endsWith(".json")).sort().map(f=>JSON.parse(readFileSync(dir+"/"+f,"utf8")));
const count=Number(process.argv[2]??100);
const version=rows[0]?.sha;
if(rows.length!==strategies.length*count||!version||rows.some(r=>r.sha!==version||r.hz!==rows[0].hz))throw Error("Mixed or incomplete batch");
const round=(v:number)=>Math.round(v*100)/100;
function dist(a:number[]){
  a.sort((a,b)=>a-b);
  return [a.length,...[10,25,50,75,90,99].map(p=>a.length?round(a[Math.ceil(a.length*p/100)-1]):null)];
}
const result=[];
for(const strategy of strategies){
  const group=rows.filter(r=>r.strategy===strategy).sort((a,b)=>a.seed-b.seed);
  if(group.length!==count||group.some((r,i)=>r.seed!==1120001+i))throw Error("Unpaired seed: "+strategy);
  const deaths=group.flatMap(r=>r.deaths);
  const entry={strategy,clear:group.filter(r=>r.clear).length,all:group.filter(r=>r.all).length,
    stars:[0,1,2,3].map(n=>group.filter(r=>r.stars===n).length),
    deaths:Array.from({length:20},(_,i)=>deaths.filter(w=>w===i+1).length),
    waves:Array.from({length:20},(_,i)=>{
      const w=group.flatMap(r=>r.waves.filter(x=>x.wave===i+1));
      return {dps:dist(w.map(x=>x.totalDps)),boss:dist(w.map(x=>x.bossDps))};
    }),
    bosses:[5,10,15,20].map((wave,i)=>{
      const a=group.map(r=>({...r.bosses[i],seed:r.seed})).filter(b=>b.status!=="unreached");
      const killed=a.filter(b=>b.ttk!=null).sort((x,y)=>x.ttk!-y.ttk!);
      const same=a.filter(b=>b.status==="same").length;
      const cycles=a.filter(b=>b.cycles!>=1).length;
      return {wave,n:a.length,unreached:count-a.length,same,later:killed.length-same,alive:a.length-killed.length,
        cycles,two:a.filter(b=>b.cycles!>=2).length,
        samePct:a.length?round(100*same/a.length):null,cyclePct:a.length?round(100*cycles/a.length):null,
        hp:dist(a.map(b=>b.hp!)),damage10:dist(a.map(b=>b.damage10!)),remaining:dist(a.map(b=>b.endHp![wave]??0)),
        ttk:dist(killed.map(b=>b.ttk!)),fast:killed[0]?.seed,slow:killed.at(-1)?.seed,
        unresolved:a.filter(b=>b.ttk==null).map(b=>b.seed)};
    })};
  result.push(entry);
  console.log("LABROW "+JSON.stringify(entry));
}
writeFileSync("summary.json",JSON.stringify({version,count,hz:rows[0].hz,result},null,2));

const offers:Record<string,[number,number,number,number]>={};
for(const row of rows){
  for(const d of row.decisions as {action:string,offered:string[]}[]){
    if(!d.action.startsWith("card:"))continue;
    for(const id of d.offered){
      const t=offers[id]??=[0,0,0,0];
      t[0]++;
      if(d.action==="card:"+id)t[1]++;
      if(row.strategy==="balanced"){
        t[2]++;
        if(d.action==="card:"+id)t[3]++;
      }
    }
  }
}
console.log("OFFERS "+JSON.stringify(offers));
writeFileSync("offers.json",JSON.stringify(offers));
