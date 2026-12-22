import type {Run} from "./types";
import {forestGrowth} from "./forestGrowthState";
import {forestProjectile} from "./forestCombatState";
import {validateForestCooldownCards,validateForestTabooChant} from "./forestCooldownCards";
import {validForestAttackCards} from "./forestAttackCards";
import {validForestFocus} from "./forestFocusCard";
import {validForestMirrorCard} from "./forestMirrorCard";
import {validForestSustainCards} from "./forestSustainCards";
import {validForestMobilityCards} from "./forestMobilityCards";

const counters={mana_return:"manaKills",echo_q:"echoCasts",final_overture:"overtureCasts",ultimate_hunter:"hunterBosses"} as const;
const attack={triple_beat:"tripleCount",barrage:"barrageCount",duet:"duetActions"} as const;
const motion=["shadowstep","perfect_dodge","star_dash","dodge_response","long_dash"] as const;
const kind=new Map<string,LifecycleCutKind>([
  ...Object.keys(counters).map(id=>[id,"retire-cast-counter"] as const),
  ["extreme_focus","future-combat-clock"],["storm_freq","future-combat-clock"],
  ["taboo_chant","finish-r-chain"],["annihilation","drain-solo-claim"],
  ...Object.keys(attack).map(id=>[id,"retire-attack-counter"] as const),
  ["blood_hunt","retire-contact-ledger"],["blood_opportunity","retire-contact-ledger"],["focus_stars","retire-contact-ledger"],
  ["reflection","finish-reflection"],
  ["delayed_gratification","keep-earned-draw"],["fate_exchange","keep-earned-draw"],
  ["heavy_armor","reconcile-health-cap"],["glass_cannon","reconcile-health-cap"],
  ["life_barrier","unowned-shield-zero"],
  ...motion.map(id=>[id,"finish-movement"] as const),
]);
export type LifecycleCutKind="retire-cast-counter"|"future-combat-clock"|"finish-r-chain"|
  "drain-solo-claim"|"retire-attack-counter"|"finish-movement"|
  "retire-contact-ledger"|"finish-reflection"|"keep-earned-draw"|"reconcile-health-cap"|"unowned-shield-zero";
export const lifecycleCutIds=Object.freeze([...kind.keys()]);
export const lifecycleCutKind=(id:string)=>kind.get(id);
const includes=(a:readonly string[],x:string)=>a.includes(x);
const remainingAttackOwners=(s:Run,id:string)=>["triple_beat","barrage","duet"].some(k=>k!==id&&s.player.upgrades[k]===1);
export function lifecycleCutWait(s:Run,id:string):string|undefined{
  if(!kind.has(id))return;
  const g=forestGrowth(s),r=g?.universalRuntime,cycle=r?.clocks.orbGuard?.cycleAction,m=g?.mobilityCards;
  if(includes(motion,id)){
    if(s.player.dash>0)return "冲刺尚未结束；落点、扫掠和时间不因裁剪改变。";
    if(id==="perfect_dodge"&&m?.dodgeWindow&&m.dodgeWindow.until>s.time)return "请等本次闪避判定窗口结束。";
    if(id==="dodge_response"&&(m?.responseUntil??0)>s.time)return "请等已触发的攻速增益结束。";
    if(id==="shadowstep"&&m?.dashDebts?.length)return "请等额外冲刺的充能队列归零。";
  }
  if(id==="blood_hunt"&&g?.forcedCrit)return "请先结算已获得的猎杀暴击。";
  if(id==="reflection"&&s.bullets.some(b=>forestProjectile(b)?.credit==="reflection"))return "请等已经反射的弹体结算。";
  if(id==="life_barrier"&&s.player.shield!==0)return "现有护盾无独立归属，请等护盾总量用尽。";
  if(id==="duet"&&(cycle?.duet!==undefined||s.bullets.some(b=>{const f=forestProjectile(b);return f?.duet!==undefined||f?.duetFireball!==undefined;})||
    r?.effects.some(e=>e.duet!==undefined||e.duetSourceSlot!==undefined)))return "请等已发出的双重奏箭、机关与环绕回声结算。";
  if(id==="taboo_chant"&&g?.tabooChant)return "请完成本次禁忌咏唱（含已获得的第二次施法）后再裁剪。";
  if(id==="barrage"&&(g?.attackCards?.barrageUntil??0)>s.time)return "请等已经触发的弹幕倾泻结束。";
  if(Object.hasOwn(attack,id)&&cycle?.id&&(!remainingAttackOwners(s,id)||id==="triple_beat"&&cycle.factor===2))
    return "请等已开始的环绕攻击轮转结束。";
  if(id==="annihilation"&&(s.bullets.some(b=>{
      const f=forestProjectile(b);return f?.solo!==undefined||f?.soloTarget!==undefined;
    })||r?.effects.some(e=>e.soloSword!==undefined||e.attack.soloTarget!==undefined)||
    r?.clocks.orbGuard?.soloOrbit?.state==="claimed"))return "请等已认定目标的独攻弹道或环绕批次结算。";
}

/** Stage clone only; checks the same persisted ownership proof before erasing any field. */
export function endLifecycleOwnership(s:Run,id:string){
  const policy=kind.get(id);
  if(!policy)return true;
  const g=forestGrowth(s);
  if(!g||lifecycleCutWait(s,id))return false;
  if(policy==="retire-cast-counter"){
    if(!validateForestCooldownCards(s,g)||!g.cooldownCards)return false;
    delete g.cooldownCards[counters[id as keyof typeof counters]];
    if(Object.keys(g.cooldownCards).length===1)delete g.cooldownCards;
  }else if(policy==="finish-r-chain"){
    if(!validateForestTabooChant(s,g))return false;
  }else if(policy==="retire-attack-counter"){
    if(!validForestAttackCards(s,g)||!g.attackCards)return false;
    delete g.attackCards[attack[id as keyof typeof attack]];
    if(id==="barrage"){delete g.attackCards.barrageFrom;delete g.attackCards.barrageUntil;}
    if(!remainingAttackOwners(s,id)){
      const c=g.universalRuntime?.clocks.orbGuard;
      // Any committed cycle was fenced above; this is only an unstarted plan.
      if(c?.cycleAction)delete c.cycleAction;
      delete g.attackCards;
    }
  }else if(policy==="finish-movement"){
    if(!validForestMobilityCards(s,g))return false;
    const m=g.mobilityCards;
    if(m){
      if(id==="shadowstep")delete m.dashDebts;
      if(id==="perfect_dodge")delete m.dodgeWindow;
      if(id==="dodge_response")delete m.responseUntil;
      if(id==="star_dash")delete m.starHits;
      if(!Object.keys(m).length)delete g.mobilityCards;
    }
  }else if(policy==="retire-contact-ledger"){
    if(id==="focus_stars"){
      if(!validForestFocus(s,g))return false;
      delete g.focusStreak;
    }else{
      if(!validForestSustainCards(s,g))return false;
      if(id==="blood_opportunity")delete g.bloodLossRatio;
      // A charged Blood Hunt is fenced above; never edit an already armed ticket.
    }
  }else if(policy==="finish-reflection"){
    if(!validForestMirrorCard(s,g))return false;
    delete g.mirrorContacts;
  }else if(policy==="drain-solo-claim"){
    // Waiting/denied is not a registered hit. Never edit a committed arrow/sword/orbit.
    const c=g.universalRuntime?.clocks.orbGuard;
    if(c?.soloOrbit)delete c.soloOrbit;
  }
  return true;
}
