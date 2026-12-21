import { LIMITS } from "../data/content";
import { segmentCircleTime } from "./attackGeometry";
import type { ForestGrowthState } from "./forestGrowthState";
import { segmentDistance } from "./math";
import { FOREST_SAMPLE_RULESET } from "./rulesets";
import type { Enemy, Rock, Run, Vec } from "./types";

const growth = (s:Run) => s.ruleset===FOREST_SAMPLE_RULESET?s.journey?.growth:undefined;
const owns = (s:Run,id:string) => !!growth(s)&&s.player.upgrades[id]===1;
export const forestTravelRatio = (s:Run) => owns(s,"long_dash")?1.25:1;
export const forestPickupRatio = (s:Run,active:boolean) => active&&owns(s,"distant_pickup")?4:1;
export const forestBlinkPickup = (s:Run,confirmed:boolean) => confirmed&&owns(s,"distant_pickup");

export const FOREST_DASH_CARD_RULES = Object.freeze({
  responseDuration:2, responseFrequency:1.20, starPower:2, bodyRadius:16,
  dodgeWindow:0.30, maxNormalRecharge:2.70, chargeCapacity:2,
});
export interface ForestMobilityState {
  starHits?: number[];
  // FIFO natural recharge clocks. Missing stock = number of debts, never an extra timer in Player.
  dashDebts?: number[];
  dodgeWindow?: {until:number;otherUntil:number;used:boolean};
  responseUntil?: number;
}
const state = (s:Run) => {
  const g=growth(s);
  return g ? g.mobilityCards??={} : undefined;
};
const clean = (s:Run) => {
  const g=growth(s);
  if(g?.mobilityCards && Object.keys(g.mobilityCards).length===0)delete g.mobilityCards;
};

export function initializeForestMobilityCard(s:Run,id:string) {
  // Drops may pause a live dash. Never retroactively visit its earlier path.
  if(id==="star_dash"&&owns(s,id)&&s.player.dash>0)state(s)!.starHits??=[];
  if(id==="shadowstep"&&owns(s,id)){
    const m=state(s)!;
    // Grant the new slot; preserve the exact debt on the original slot.
    m.dashDebts??=s.player.dashCd>0?[s.player.dashCd]:[];
    showDashDebt(s,m.dashDebts);
  }
}
export function beginForestDashCards(s:Run) {
  if(owns(s,"star_dash"))state(s)!.starHits=[];
  if(owns(s,"perfect_dodge"))state(s)!.dodgeWindow={
    until:s.time+FOREST_DASH_CARD_RULES.dodgeWindow,
    otherUntil:s.time+s.player.invincible,used:false,
  };
}
export function endForestDashCards(s:Run,endedAt:number) {
  const m=growth(s)?.mobilityCards;
  if(m)delete m.starHits;
  if(owns(s,"dodge_response"))
    state(s)!.responseUntil=endedAt+FOREST_DASH_CARD_RULES.responseDuration;
  clean(s);
}
/** Interrupted movement, such as revival, is not a successful landing. */
export function interruptForestDashCards(s:Run) {
  const m=growth(s)?.mobilityCards;
  if(!m)return;
  delete m.starHits;
  delete m.dodgeWindow;
  clean(s);
}
export function tickForestMobilityCards(s:Run) {
  const m=growth(s)?.mobilityCards;
  if(!m)return;
  if(m.responseUntil!==undefined&&m.responseUntil<=s.time)delete m.responseUntil;
  if(m.dodgeWindow&&m.dodgeWindow.until<=s.time)delete m.dodgeWindow;
  clean(s);
}
export function forestDodgeAttackRate(s:Run,current:number,existingCap:number) {
  const stop=growth(s)?.mobilityCards?.responseUntil;
  return stop!==undefined && stop>s.time && owns(s,"dodge_response")
    ? Math.max(current,Math.min(existingCap,current*FOREST_DASH_CARD_RULES.responseFrequency))
    : current;
}
export function forestDashReady(s:Run) {
  const p=s.player;
  return p.dashCd<=0 && (p.dash<=0 || !owns(s,"shadowstep")&&!owns(s,"perfect_dodge"));
}
const dashDebts=(s:Run) => owns(s,"shadowstep")?growth(s)?.mobilityCards?.dashDebts:undefined;
const showDashDebt=(s:Run,debt:readonly number[]) => {
  s.player.dashCd=debt.length>=FOREST_DASH_CARD_RULES.chargeCapacity?debt[0]:0;
};
export function forestDashStock(s:Run) {
  const debt=dashDebts(s);
  return debt?{available:FOREST_DASH_CARD_RULES.chargeCapacity-debt.length,
    capacity:FOREST_DASH_CARD_RULES.chargeCapacity,recharge:debt[0]??0}:undefined;
}
export function tickForestDashRecharge(s:Run,dt:number) {
  const debt=dashDebts(s);
  if(!debt){s.player.dashCd=Math.max(0,s.player.dashCd-dt);return;}
  let elapsed=dt;
  while(debt.length&&elapsed>0){
    if(debt[0]>elapsed+1e-9){debt[0]-=elapsed;break;}
    elapsed=Math.max(0,elapsed-debt.shift()!);
  }
  showDashDebt(s,debt);
}
export function commitForestDashCost(s:Run,duration:number) {
  const debt=dashDebts(s);
  if(!debt){s.player.dashCd=duration;return;}
  if(debt.length<FOREST_DASH_CARD_RULES.chargeCapacity)debt.push(duration);
  showDashDebt(s,debt);
}
/** Called only by a confirmed non-dash spell that really grants its own invulnerability. */
export function noteForestOtherInvulnerability(s:Run,duration:number) {
  const w=growth(s)?.mobilityCards?.dodgeWindow;
  if(w)w.otherUntil=Math.max(w.otherUntil,s.time+duration);
}
/** A real positive hostile contact denied solely by this dash window returns one charge. */
export function rewardForestDodge(s:Run,raw:number) {
  const w=growth(s)?.mobilityCards?.dodgeWindow,p=s.player;
  if(!w||!owns(s,"perfect_dodge")||w.used||w.until<=s.time||w.otherUntil>s.time||
      p.invincible<=0||p.invincible>w.until-s.time+1e-7||!Number.isFinite(raw)||raw<=0)return false;
  const debt=dashDebts(s);
  if(debt){if(!debt.length)return false;debt.pop();showDashDebt(s,debt);}
  else {if(p.dashCd<=0)return false;p.dashCd=0;}
  w.used=true;
  return true;
}
export const canTraceForestDash = (s:Run) =>
  owns(s,"star_dash") && Array.isArray(growth(s)?.mobilityCards?.starHits);

/** Only receives accepted swept movement positions, never intended input or camera/knockback deltas. */
export function forestDashContacts(s:Run,polyline:readonly Vec[],solids:readonly Rock[],
                                  cage?: {center:Vec;half:number}) {
  const stored=growth(s)?.mobilityCards?.starHits;
  if(!stored||!owns(s,"star_dash")||s.player.dash<=0||polyline.length<2)return [];
  const hits=new Set(stored), matches:{target:Enemy;at:Vec;order:number}[]=[];
  const inside=(p:Vec,half:number)=>!cage||Math.abs(p.x-cage.center.x)<=half&&Math.abs(p.y-cage.center.y)<=half;
  let trace=polyline;
  if(cage){
    const half=cage.half-FOREST_DASH_CARD_RULES.bodyRadius;
    if(!inside(polyline[0],half))return [];
    const invalid=polyline.findIndex(p=>!inside(p,half));
    // A post-motion clamp is not an accepted sweep. Retain only the connected
    // inside part, clipping the first exiting micro-step at the real cage edge.
    if(invalid>0){
      const a=polyline[invalid-1],b=polyline[invalid];let end=1;
      for(const k of ["x","y"] as const){
        const d=b[k]-a[k];
        if(d)end=Math.min(end,(cage.center[k]+Math.sign(d)*half-a[k])/d);
      }
      trace=[...polyline.slice(0,invalid),{x:a.x+(b.x-a.x)*end,y:a.y+(b.y-a.y)*end}];
    }
  }
  if(!trace.slice(1).some((p,i)=>p.x!==trace[i].x||p.y!==trace[i].y))return [];
  for(const target of s.enemies) {
    if(target.hp<=0||hits.has(target.id)||!inside(target,cage?.half??0))continue;
    for(let i=1;i<trace.length;i++){
      const a=trace[i-1],b=trace[i],t=segmentCircleTime(a,b,target,target.r+FOREST_DASH_CARD_RULES.bodyRadius);
      if(t===undefined)continue;
      const at={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
      // The exact target may itself be an attackable thorn. Other blockers never grant hits.
      if(solids.some(o=>o!==target&&segmentDistance(o,at,target)<o.r-1e-5))continue;
      matches.push({target,at,order:i+t});
      break;
    }
  }
  matches.sort((a,b)=>a.order-b.order||a.target.id-b.target.id);
  for(const {target} of matches)stored.push(target.id);
  return matches;
}
export function validForestMobilityCards(s:Run,g:ForestGrowthState) {
  const m=g.mobilityCards, needsStar=owns(s,"star_dash")&&s.player.dash>0;
  if(m===undefined)return !needsStar&&!owns(s,"shadowstep");
  if(!m||typeof m!=="object"||Array.isArray(m)||!Object.keys(m).length||
      Object.keys(m).some(k=>!["starHits","responseUntil","dashDebts","dodgeWindow"].includes(k)))return false;
  const ids=m.starHits;
  if(needsStar ? !Array.isArray(ids)||ids.length>LIMITS.enemies*2||
      new Set(ids).size!==ids.length||!Array.from(ids).every(id=>Number.isSafeInteger(id)&&id>0&&id<s.nextId)
      : ids!==undefined) return false;
  const debt=m.dashDebts;
  if(owns(s,"shadowstep") ?
    !Array.isArray(debt)||debt.length>FOREST_DASH_CARD_RULES.chargeCapacity||
    !Array.from(debt).every(t=>Number.isFinite(t)&&t>0&&t<=FOREST_DASH_CARD_RULES.maxNormalRecharge)||
    Math.abs(s.player.dashCd-(debt.length===FOREST_DASH_CARD_RULES.chargeCapacity?debt[0]:0))>1e-7
    : debt!==undefined)return false;
  const w=m.dodgeWindow;
  if(w!==undefined&&(!w||typeof w!=="object"||Array.isArray(w)||Object.keys(w).length!==3||
    !owns(s,"perfect_dodge")||typeof w.used!=="boolean"||!Number.isFinite(w.until)||
    w.until<=s.time||Math.abs(w.until-g.lastDash-FOREST_DASH_CARD_RULES.dodgeWindow)>1e-7||
    !Number.isFinite(w.otherUntil)||w.otherUntil<g.lastDash||w.otherUntil>s.time+3.01||
    s.player.invincible<w.until-s.time-1e-7))return false;
  const expiry=m.responseUntil;
  return expiry===undefined||owns(s,"dodge_response")&&Number.isFinite(expiry)&&
    expiry>s.time&&expiry<=s.time+FOREST_DASH_CARD_RULES.responseDuration;
}
