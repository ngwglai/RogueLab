import assert from "node:assert/strict";
import { begin } from "../src/core/market";
import { createRun } from "../src/core/create";
import { FOREST_SAMPLE_RULESET } from "../src/core/rulesets";
import { World } from "../src/core/world";
import { DEFAULT_PROFILE, validateRun } from "../src/services/storage";
const interesting=["star_dash","echo_q","shadowstep","final_overture","extreme_focus","mana_return"];
const profiles=[
  {delay:0,stride:8},{delay:2,stride:7},{delay:3,stride:8},{delay:5,stride:8},
  {delay:6,stride:9},{delay:8,stride:7},{delay:10,stride:8},{delay:4,stride:10},
];
function replay(seed:number,profile:(typeof profiles)[number]){
  const w=new World(begin(createRun("standard","ranger",seed,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
  let born=0,bornFrame=0, point:{x:number;y:number}|undefined,direction={x:0,y:0};
  for(let i=0;i<60*18&&w.s.phase==="playing";i++){
    const p=w.s.player,d=w.s.rewardDrops?.find(d=>d.kind==="positive");
    if(d){
      if(!born){born=w.s.time;bornFrame=i;point={x:d.x,y:d.y};}
      const elapsed=i-bornFrame-profile.delay;
      if(elapsed>=0&&elapsed%profile.stride===0)direction={x:Math.abs(d.x-p.x)>17?Math.sign(d.x-p.x):0,
        y:Math.abs(d.y-p.y)>17?Math.sign(d.y-p.y):0};
    }
    w.step(1/60,direction);
  }
  if(!born||w.s.phase!=="upgrade"||w.s.journey?.growth?.offers?.source!=="drop")return;
  assert.equal(w.s.deck?.earned.positive,1);assert.ok(w.s.stats.kills>0);
  return {w,born,point,choices:[...w.s.choices],worldSeconds:w.s.time,kills:w.s.stats.kills};
}
for(let seed=1;seed<=6000;seed++){
  const first=replay(seed,profiles[0]);if(!first)continue;
  let remaining=interesting.filter(id=>first.choices.includes(id));if(!remaining.length)continue;
  const variants=[{...profiles[0],choices:first.choices,worldSeconds:first.worldSeconds}];
  for(const profile of profiles.slice(1)){
    const result=replay(seed,profile);
    if(!result){remaining=[];break;}
    variants.push({...profile,choices:result.choices,worldSeconds:result.worldSeconds});
    remaining=remaining.filter(id=>result.choices.includes(id));
    if(!remaining.length)break;
  }
  const [card]=remaining;if(!card)continue;
  const retained=validateRun(JSON.parse(JSON.stringify(first.w.s)));
  const archive={seed,card,born:first.born,point:first.point,choices:first.choices,
    worldSeconds:first.worldSeconds,kills:first.kills,noInjectedLootOrState:true,variants};
  assert.ok(first.w.choose(card));assert.equal(first.w.s.player.upgrades[card],1);
  assert.equal(validateRun(JSON.parse(JSON.stringify(first.w.s))).player.upgrades[card],1);
  console.log(JSON.stringify({archive,preChoice:retained},null,2));
  process.exit(0);
}
throw Error("No stable organically earned new card in the bounded timing-variation seed scan");
