import {mkdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {match} from "./match";
import {strategies} from "./policy";
const count=Number(process.argv[2]??1);
const offset=Number(process.argv[3]??0);
if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(offset)||offset<0)throw Error("Invalid schedule");
const lane=Number(process.argv[4]??0), lanes=Number(process.argv[5]??1);
if(!Number.isInteger(lanes)||lanes<1||!Number.isInteger(lane)||lane<0||lane>=lanes)throw Error("Invalid lane");
const dir="lab-output";
mkdirSync(dir,{recursive:true});
const sha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
for(let i=offset;i<count+offset;i++){
  const seed=1120001+i;
  for(const strategy of strategies){
    if((i+strategies.indexOf(strategy))%lanes!==lane)continue;
    const row=match(strategy,seed);
    if(row.waves.some(w=>w.income<0||w.end.gold<0||w.bossDps>w.totalDps+1e-6)
      ||row.waves.length!==(row.clear?20:row.deaths.at(-1))
      ||row.bosses.some(b=>b.ttk!=null&&(!Number.isFinite(b.ttk)||b.ttk<0)))
      throw Error("Invalid ledger "+strategy+" "+seed);
    writeFileSync(dir+"/"+strategy+"-"+seed+".json",JSON.stringify({sha,...row}));
    console.log(strategy,seed,row.reason,row.stars,row.waves.length,row.decisions.length,row.bosses.map(b=>b.ttk?.toFixed(2)??b.status).join(","));
  }
}
