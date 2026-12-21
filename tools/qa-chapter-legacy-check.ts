import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { World } from "../src/core/world";
import { createRun } from "../src/core/create";
import { begin } from "../src/core/market";
import { blank } from "../src/core/campaign";

const base=process.argv[2];
if(!base)throw new Error("Provide the exact 7abf9bd source checkout.");
const match=async(path:string)=>import(pathToFileURL(resolve(base,"src/core",path+".ts")).href);
const older={...(await match("create")),...(await match("world")),...(await match("campaign")),...(await match("market"))};
const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const results:unknown[]=[];
const roles=["ranger","knight","mage"] as const;
const maps=["forest","cavern","garden","eclipse"] as const;
const steps=1080;
for(const [m,map] of maps.entries())for(const [r,role] of roles.entries()){
  const seed=4027+m*273+r*31,mode=r===1?"endless":"standard";
  const a=createRun(mode,role,seed,undefined,"ward",map);
  const b=older.createRun(mode,role,seed,undefined,"ward",map);
  const profileA={version:1 as const,records:[],unlocks:[],best:0,progress:blank()};
  const profileB={version:1,records:[],unlocks:[],best:0,progress:older.blank()};
  for(const p of [profileA,profileB])Object.assign(p.progress.stars,{forest:3,cavern:3,garden:3,eclipse:3});
  const x=new World(begin(a,profileA)), y=new older.World(older.begin(b,profileB));
  assert.equal(hash(x.s),hash(y.s),map+":"+role+":initial");
  for(let i=0;i<steps;i++){
    if(x.s.phase==="upgrade"&&x.s.choices[0])x.choose(x.s.choices[0]);
    if(y.s.phase==="upgrade"&&y.s.choices[0])y.choose(y.s.choices[0]);
    const dir=i%240<120?1:-1;
    const input={x:dir,y:i%90<44?.5:-.5,aim:{x:2100,y:1700},dash:i%140===0,
      skills:[i%45===0,i%110===0,i%180===0]};
    x.step(1/60,input);y.step(1/60,input);
    if(i%99===0)assert.equal(hash(x.s),hash(y.s),map+":"+role+":"+i);
  }
  assert.equal(hash(x.s),hash(y.s),map+":"+role+":final");
  results.push({map,role,mode,seed,steps,sha256:hash(x.s)});
}
console.log(JSON.stringify({passed:true,results,scope:"bit-identical ordinary World state checks, no renderer or timing claims"},null,2));
