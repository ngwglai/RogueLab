import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {World} from "../src/core/world";
import {blank} from "../src/core/campaign";
import {DEFAULT_PROFILE} from "../src/services/storage";
import type {ReleasedMapId} from "../src/data/maps";

const base=resolve(process.argv[2]??"");
const oldHead=execFileSync("git",["-C",base,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
assert.equal(oldHead,"1223322c3f2d369c28bac573fe7e01441d4466ee");
const old=async(path:string)=>import(pathToFileURL(join(base,"src",path+".ts")).href);
const [oldCreate,oldMarket,oldWorld]=await Promise.all([old("core/create"),old("core/market"),old("core/world")]);
const fresh=structuredClone(DEFAULT_PROFILE);fresh.progress=blank();
// Controlled state merely admits the stock maps for a comparative gameplay run.
// In particular, this does not pass any real chapter unlock or browser gate.
fresh.progress.stars={forest:1,cavern:1,garden:1};
const report:{map:string;role:string;steps:number;sha256:string;level:number;paidKills:number}[]=[];
for(const [i,map] of (["forest","cavern","garden","eclipse"] as ReleasedMapId[]).entries())
 for(const [j,role] of ["ranger","knight","mage"].entries()){
  const seed=4027+i*17+j*3;
  const a=new oldWorld.World(oldMarket.begin(oldCreate.createRun("standard",role,seed,undefined,"ward",map),structuredClone(fresh)));
  const b=new World(begin(createRun("standard",role,seed,undefined,"ward",map),structuredClone(fresh)));
  assert(!b.chapterFeedback);
  for(let t=0;t<600;t++){
    const input={x:t%108<54?1:-1,y:t%190<100?1:0,aim:{x:1980+(t%199),y:1840+t%124},
      skills:[t%193===0,t%218===0,t%321===0]};
    if(a.s.phase==="upgrade"&&a.s.choices[0])assert.equal(a.choose(a.s.choices[0]),b.choose(b.s.choices[0]!));
    a.step(1/60,input);b.step(1/60,input);
    if(JSON.stringify(a.s)!==JSON.stringify(b.s))assert.deepEqual(a.s,b.s,JSON.stringify({map,role,t}));
  }
  report.push({map,role,steps:600,sha256:createHash("sha256").update(JSON.stringify(b.s)).digest("hex"),level:b.s.player.level,paidKills:b.s.journey!.paidKills});
 }
console.log(JSON.stringify({baseline:oldHead,source:"Both exact worlds with identical fixed inputs; ordinary gate granted in the comparison fixture only.",
  noBrowser:true,frames:report.reduce((n,c)=>n+c.steps,0),cases:report},null,2));
