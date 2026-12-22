import { MASTERY, MASTERY_PATHS } from "../data/cards/starlight";
import { activeForestSolids } from "./forestGeometry";
import { syncForestGrowth } from "./forestGrowth";
import { findMasteryGround, masteryLandingCheck, ownedMastery, privateMasteryRun, type Mastery } from "./forestMasteryPrivate";
import type { Run } from "./types";

export function synthesizePrivateMastery(s:Run,side:Mastery):Run|undefined{
  if(!privateMasteryRun(s)||!Object.hasOwn(MASTERY,side)||s.phase!=="playing"||s.player.hp<=0||s.player.dash>0)return;
  const u=s.player.upgrades, own=MASTERY[side];
  if(MASTERY_PATHS.some(k=>Object.hasOwn(u,MASTERY[k].result))||!own.parts.every(id=>u[id]===1)||
      MASTERY_PATHS.some(k=>k!==side&&MASTERY[k].parts.some(id=>Object.hasOwn(u,id))))return;
  const next=structuredClone(s);
  for(const id of own.parts)delete next.player.upgrades[id];
  next.player.upgrades[own.result]=1;
  return syncForestGrowth(next)?next:undefined;
}

export function removePrivateMastery(s:Run):Run|undefined{
  const side=ownedMastery(s);
  if(!side||s.phase!=="playing"||s.player.hp<=0||s.player.dash>0)return;
  const foot=side==="warrior"?findMasteryGround(s.player,masteryLandingCheck([
    ...s.rocks,...activeForestSolids(s),...s.enemies.filter(e=>e.hp>0),
  ])):undefined;
  if(side==="warrior"&&!foot)return;
  const next=structuredClone(s);
  if(foot){next.player.x=foot.x;next.player.y=foot.y;}
  delete next.player.upgrades[MASTERY[side].result];
  return syncForestGrowth(next)?next:undefined;
}
