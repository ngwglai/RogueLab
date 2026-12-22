import {FOREST_WEAPONS,MASTERY} from "../src/data/cards/starlight";
import {buy} from "../src/core/market";
import {World} from "../src/core/world";
import {placeDrop} from "../src/core/drops";
import {syncForestGrowth} from "../src/core/forestGrowth";
import {addForestNegative,grantForestCard} from "../src/core/forestRewards";
import type {Run} from "../src/core/types";

export type Preset="warrior"|"mage"|"mixed"|"mixed-cut"|"cut"|"gear"|"rack";
export function makeMasteryFixture(s:Run,preset:Preset):Run {
  const w=new World(structuredClone(s)),r=w.s;
  if(preset==="gear"||preset==="rack"){
    // Controlled initial ownership and purse in this isolated fixture; real purchases and attacks.
    if(preset==="rack"&&!grantForestCard(r,"rack_expansion","positive"))throw Error("无法建立挂架夹具。");
    const stock=preset==="rack"?["orbGuard","orbitalSatellite","swordArray","smite"] as const:["windTome","smite"] as const;
    for(const weapon of stock)if(!grantForestCard(r,FOREST_WEAPONS[weapon].card,"positive"))throw Error("无法建立装备夹具。");
    r.journey!.gold=600;
    if(!buy(r,preset==="rack"?"swordArray":"windTome"))throw Error("原星铺未能强化夹具装备。");
    placeDrop(r,r.player,"positive",preset==="rack"?2:1);
    w.step(1/60,{x:0,y:0,aim:{x:r.player.x+500,y:r.player.y}});
    if(r.phase!=="upgrade"||!r.choices.length)throw Error("试验选牌未生成。");
  }else if(preset==="cut"){
    addForestNegative(r,"fragile");addForestNegative(r,"fragile");
    r.player.upgrades.pickup=2;
    syncForestGrowth(r);
    placeDrop(r,r.player,"positive",1);
    w.step(1/60,{x:0,y:0,aim:{x:r.player.x+500,y:r.player.y}});
    if(r.phase!=="upgrade"||!r.choices.length)throw Error("试验选牌未生成。");
  }else{
    const side=preset==="mage"?"mage":"warrior";
    for(const id of MASTERY[side].parts)r.player.upgrades[id]=1;
    if(preset==="mixed"||preset==="mixed-cut")r.player.upgrades[MASTERY.mage.parts[3]]=1;
    syncForestGrowth(r);
    // Fixed geometry reference, in the disposable fixture only.
    r.rocks.push({x:r.player.x+58,y:r.player.y,r:24});
    if(preset==="mixed-cut"){
      placeDrop(r,r.player,"positive",1);
      w.step(1/60,{x:0,y:0,aim:{x:r.player.x+500,y:r.player.y}});
      if(r.phase!=="upgrade"||!r.choices.length)throw Error("试验选牌未生成。");
    }
  }
  return r;
}
