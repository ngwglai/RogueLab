import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const roots = process.argv.slice(2);
assert.equal(roots.length, 2, "pass the exact released R6 checkout then the integrated checkout");
const open = (root, file) => import(pathToFileURL(resolve(root, "src", file + ".ts")).href);
const cases = [
  ["legacy-mage", "standard", "mage", "forest", undefined],
  ["legacy-knight", "standard", "knight", "forest", undefined],
  ["legacy-cavern", "endless", "ranger", "cavern", undefined],
  ["sample-ranger", "standard", "ranger", "forest", "forest-sample-v1"],
  ["sample-warrior", "standard", "warrior", "forest", "forest-sample-v1"],
];
async function arm(root) {
  const [{createRun}, {begin}, {newWave}, {World}, {DEFAULT_PROFILE, validateRun}] =
    await Promise.all(["core/create","core/market","core/waves","core/world","services/storage"].map(file=>open(root,file)));
  const results = [];
  for (const [name,mode,role,map,rules] of cases) {
    for (const seed of [4027,4029,86153]) {
      const s=createRun(mode,role,seed,undefined,"ward",map,rules);
      if (rules) begin(s,DEFAULT_PROFILE);
      if(map==="cavern"){
        s.wave=newWave(4,0);
        s.time=s.wave.duration-.035;
        s.bossIndex=0;
      }
      const w=new World(s), hash=createHash("sha256");
      for(let i=0;i<1080;i++){
        const t=i/60;
        w.step(1/60,{x: Math.cos(t*.6), y: Math.sin(t*.6), aim:{x:1750+Math.sin(t)*220,y:1740+Math.cos(t)*200},
         dash:i%197===0, skills:[i%300===90,i%460===150,i%720===360]});
        if(s.phase==="upgrade"&&s.choices.length)w.choose(s.choices[0]);
        if(!(i%20))hash.update(JSON.stringify([s,w.effects,w.lunaRelease])+"\n");
      }
      hash.update(JSON.stringify(validateRun(s)));
      results.push({name,seed,digest:hash.digest("hex"),time:s.time,kills:s.stats.kills,phase:s.phase,
        bosses:s.enemies.filter(e=>e.bossOrdinal!==undefined).map(e=>e.kind)});
    }
  }
  return results;
}
const baseline=await arm(roots[0]), candidate=await arm(roots[1]);
assert.deepEqual(candidate,baseline);
for (const row of candidate.filter(r=>r.name==="legacy-cavern")) assert.deepEqual(row.bosses,["warden"]);
console.log(JSON.stringify({passed:candidate.length,stepsPerCase:1080,systems:"actual shipped World state, effects and validated save against R6; not browser results",cases:candidate},null,2));
