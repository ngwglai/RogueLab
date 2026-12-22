import { xpNeeded } from "../data/content";
import type { Run } from "./types";
import { random } from "./math";
import { ensureDeck } from "./deckState";
import { buildState } from "./buildState";
import { eligibleForest } from "./forestCards";
import { forestGrowth,type ForestSource } from "./forestGrowthState";
import { grantForestCard,addForestGold } from "./forestRewards";
import { applyGrowthHeal,syncForestGrowth,FOREST_GROWTH_TUNING } from "./forestGrowth";
export const FOREST_DRAW_TUNING={negativeCancelGold:180,maxLevelStepsPerPass:512} as const;
const weight={common:6,rare:3,legend:1};
type Polarity="positive"|"negative";
function pick(s:Run,p:Polarity,exclude:readonly string[]){
  const a=eligibleForest(s,p,exclude);
  const w=a.map(x=>weight[x.rarity]*(["silver_chest","gold_chest","forbidden_book"].includes(x.id)?.55:1));
  if(!a.length)return;
  let r=random(s)*w.reduce((x,y)=>x+y,0);
  for(let i=0;i<a.length;i++){r-=w[i];if(r<0)return a[i].id;}
  return a[a.length-1].id;
}
function endDraw(s:Run) {
  const g=forestGrowth(s)!;
  delete g.offers;g.chosenInDraw=[];s.choices=[];s.phase="playing";ensureDeck(s).active=null;s.journey!.rerolled=[];
}
export {endDraw as closeForestDrawWithoutRoll};
function open(s:Run,source:ForestSource,polarity:Polarity){
  const g=forestGrowth(s)!;
  s.choices=[];
  for(let i=0;i<3;i++){const id=pick(s,polarity,s.choices);if(id)s.choices.push(id);}
  if(!s.choices.length)return false;
  const twice=polarity==="positive"&&g.deferred&&s.choices.length>1;
  g.offers={source,polarity,picks:twice?2:1};g.chosenInDraw=[];
  if(twice)g.deferred=false;
  ensureDeck(s).active=polarity;
  const draws=buildState(s).draws;
  if(source==="drop")draws[polarity]=Math.min(1e12,draws[polarity]+1);
  s.journey!.rerolled=[];s.phase="upgrade";return true;
}
/** New Journey only: a separate opening effect draw, never a natural pickup. */
export function openForestOpeningTalent(s:Run) {
  if(!forestGrowth(s)||s.phase!=="playing"||s.time!==0||s.wave?.number!==1||s.player.level!==1)return false;
  return open(s,"talent","positive");
}
export function queueBossReward(s:Run,ordinal:number) {
  const g=forestGrowth(s);
  if(!g||!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>s.bossIndex)return false;
  if(s.mode==="standard"){
    if(ordinal>4||(g.bossMask&(1<<(ordinal-1))))return false;
    g.bossMask|=1<<(ordinal-1);
  }else if(ordinal<=g.lastBossOrdinal)return false;
  g.lastBossOrdinal=Math.max(ordinal,g.lastBossOrdinal);
  g.pendingBosses=Math.min(1e12,g.pendingBosses+1);
  return true;
}
export function checkForestLevel(s:Run) {
  const g=forestGrowth(s);
  if(!g||s.phase!=="playing")return;
  const d=ensureDeck(s);
  for(const polarity of ["negative","positive"] as const){
    if(d.pending[polarity]>0){d.pending[polarity]--;if(open(s,"drop",polarity))return;}
  }
  const p=s.player;
  for(let n=0;n<FOREST_DRAW_TUNING.maxLevelStepsPerPass&&p.xp>=xpNeeded(p.level);n++){
    p.xp-=xpNeeded(p.level);p.level++;g.levels++;
    const draws=buildState(s).draws;draws.level=Math.min(1e12,draws.level+1);
    if(p.upgrades.midas)addForestGold(s,p.level*FOREST_GROWTH_TUNING.midasCoinsPerLevel);
    if(p.level%4===0)g.pendingLevels=Math.min(1e12,g.pendingLevels+1);
    syncForestGrowth(s);applyGrowthHeal(s,8);
  }
  if(g.pendingBosses>0){g.pendingBosses--;if(open(s,"boss","positive"))return;}
  if(g.pendingLevels>0){g.pendingLevels--;open(s,"level","positive");}
}
export function chooseForest(s:Run,id:string) {
  const g=forestGrowth(s), a=g?.offers;
  if(!g||!a||s.phase!=="upgrade"||!s.choices.includes(id)||!grantForestCard(s,id,a.polarity))return false;
  g.chosenInDraw.push(id);
  if(g.chosenInDraw.length<a.picks){
    const e=new Set(eligibleForest(s,a.polarity,g.chosenInDraw).map(c=>c.id)),next:string[]=[],remapped:number[]=[];
    const spent=new Set(s.journey!.rerolled);
    s.choices.forEach((old,priorIndex)=>{
      if(old===id)return;
      const replacement=e.has(old)&&!next.includes(old)?old:pick(s,a.polarity,[...next,...g.chosenInDraw,...s.choices]);
      if(replacement){
        if(spent.has(priorIndex))remapped.push(next.length);
        next.push(replacement);
      }
    });
    if(next.length){s.choices=next;s.journey!.rerolled=remapped;return true;}
  }
  endDraw(s);checkForestLevel(s);return true;
}
export function redrawForest(s:Run,i:number){
  const j=s.journey,g=forestGrowth(s),a=g?.offers;
  if(!j?.ranks.rewrite||!g||!a||s.phase!=="upgrade"||!Number.isInteger(i)||!s.choices[i]||j.rerolled.includes(i))return false;
  const next=pick(s,a.polarity,[...s.choices,...g.chosenInDraw]);
  if(!next)return false;
  s.choices[i]=next;j.rerolled.push(i);return true;
}
export function canDeferForestDraw(s:Run) {
  const g=forestGrowth(s);
  return !!g&&s.phase==="upgrade"&&!!s.player.upgrades.delayed_gratification&&!g.deferred&&g.offers?.polarity==="positive"&&g.offers.picks===1;
}
export function deferForestDraw(s:Run){
  if(!canDeferForestDraw(s))return false;
  forestGrowth(s)!.deferred=true;endDraw(s);checkForestLevel(s);return true;
}
export function forestCancelPrice(s:Run){
  return forestGrowth(s)?.offers?.polarity==="negative"&&!!s.player.upgrades.fate_exchange?FOREST_DRAW_TUNING.negativeCancelGold:null;
}
export function cancelForestNegative(s:Run){
  const fee=forestCancelPrice(s);
  if(fee===null||!s.journey||s.journey.gold<fee||s.phase!=="upgrade")return false;
  s.journey.gold-=fee;endDraw(s);checkForestLevel(s);return true;
}
