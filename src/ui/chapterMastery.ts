import {lifecycleCutWait} from "../core/forestLifecycleCut";
import {FOREST_WEAPONS,type UniversalWeaponId} from "../data/cards/starlight";
import {activeUniversalWeapons,forestGrowth,universalCapacity} from "../core/forestGrowthState";
import {MASTERY,MASTERY_PATHS,FOREST_CARDS} from "../data/cards/starlight";
import {ownedMastery} from "../core/forestMasteryPrivate";
import {synthesizePrivateMastery} from "../core/forestMasteryRules";
import {beginApprovedForestStarCut,starCutDeferred,type StarCutScope} from "../core/forestStarCut";
import {confirmApprovedChapterStarCut,confirmApprovedPaidActiveStarCut,confirmApprovedForestActiveStarCut,masteryActiveDisplay,confirmPrivateMastery,resumePrivateUniversal,type ChapterSlot} from "../services/expeditionStorage";
const seriesNames:Readonly<Record<string,string>>={forge:"锻体",positive:"正面常驻",negative:"负面常驻",warrior:"战士组件",mage:"法师组件","mastery-result":"精通成牌","mastery-part":"精通组件",universal:"通用武器",rack:"扩展挂架"};


const b=(text:string,run:()=>void,id:string)=>{
  const x=document.createElement("button");x.type="button";x.textContent=text;x.id=id;x.onclick=run;return x;
};
const line=(text:string)=>{const p=document.createElement("p");p.textContent=text;return p;};
export function masteryPanel(panel:HTMLElement,saved:ChapterSlot,apply:(fn:()=>Promise<ChapterSlot>)=>void,scope:StarCutScope="ordinary",slotIndex=0){
 const s=saved.current;if(!s)return;
 panel.replaceChildren(line("同版持牌与精通 · 隔离验收"));
 for(const [id,n] of Object.entries(s.player.upgrades)){
   const c=FOREST_CARDS.get(id);if(!c||n<=0)continue;
   const deferred=starCutDeferred(id,s);
   panel.append(line(`${c.name} · ${seriesNames[c.category]??c.category} · ${n}层${deferred==="in-flight"?`（${lifecycleCutWait(s,id)??"冲刺结束后可裁剪"}）`:deferred?"（不支持裁剪）":""}`));
 }
 const growth=forestGrowth(s);
 if(growth&&Object.keys(growth.universals).length){
   const slots=activeUniversalWeapons(s).length,cap=universalCapacity(s);
   panel.append(line(`通用武器槽：${slots}/${cap}`));
   for(const [key,weapon] of Object.entries(growth.universals)){
     const id=key as UniversalWeaponId,name=FOREST_CARDS.get(FOREST_WEAPONS[id].card)!.name;
     if(!weapon)continue;
     panel.append(line(`${name} · ${weapon.tier}阶 · ${weapon.enabled?"启用":"停用，仍持有"}`));
     if(s.phase==="playing"&&!weapon.enabled){
       const revive=b(`恢复 ${name} ${weapon.tier}阶${slots>=cap?"（无空槽）":""}`,
         ()=>apply(()=>resumePrivateUniversal(saved.revision,s.recordId!,id,scope)),"mastery-qa-resume-"+id);
       revive.disabled=slots>=cap;panel.append(revive);
     }
   }
 }
 if(s.phase==="playing"){
   for(const side of MASTERY_PATHS){
     const missing=MASTERY[side].parts.filter(k=>s.player.upgrades[k]!==1);
     const other=MASTERY[side==="mage"?"warrior":"mage"].parts.filter(k=>s.player.upgrades[k]===1);
     const ok=!!synthesizePrivateMastery(s,side);
     const text=ok?"合成 "+MASTERY[side].name:MASTERY[side].name+"不可合成 · "+(other.length?"先移除异系 "+other.map(k=>FOREST_CARDS.get(k)!.name).join("、"):missing.length?"还缺 "+missing.length+" 张":"已有成牌或动作未结束");
     const btn=b(text,()=>apply(()=>confirmPrivateMastery(saved.revision,s.recordId!,side,scope)),"mastery-qa-synthesize-"+side);
     btn.disabled=!ok;panel.append(btn);
   }
   if(ownedMastery(s))panel.append(b("移除成牌（不返组件）",()=>apply(()=>confirmPrivateMastery(saved.revision,s.recordId!,"remove",scope)),"mastery-qa-remove"));
 }
 const issuer=beginApprovedForestStarCut(s,saved.revision,slotIndex,d=>d.runId===s.recordId&&d.revision===saved.revision&&d.scope===scope&&d.originalOption===s.choices[slotIndex]);
 if(!issuer)return;
 const targetPanel=document.createElement("section");panel.append(targetPanel);
 const futureImpact={
   "impact-retirement":"取消此牌尚未结算的触发或时钟；已经造成的伤害、位移及经过的时间不回退。",
   "retire-contact-ledger":"仅取消将来结算的标记或累积量；已经结算的伤害与回复不撤回。",
   "finish-reflection":"已经发出的反射弹已结算；以后不再反射。",
   "keep-earned-draw":"保留已兑换的双选和已经结算的费用；不再开放此牌带来的新操作。",
   "reconcile-health-cap":"按新上限整理生命和可证明归属的护盾，不扣回过去的治疗。",
   "unowned-shield-zero":"当前没有护盾余额，无需猜测归属；取消将来新增的波次护盾。",

   "retire-cast-counter":"结束该牌的未来计数；已扣过、已缩短的冷却与其它技能计数不改。",
   "future-combat-clock":"从下一步开始按新倍率结算；已走冷却、已发弹道与攻击时钟不重置。",
   "finish-r-chain":"本次咏唱已结束；仅取消往后的额外施法。",
   "drain-solo-claim":"已登记目标的攻势已结算；取消未来独攻增伤。",
   "retire-attack-counter":"仅取消这张牌的后续节奏，已经发出的攻击和其它计数不回退。",
   "finish-movement":"本次冲刺及其相关权益已结束；不改位置、无敌时间或已付出的冷却。",

   "derived-value":"现有属性随条件重算。",
   "new-hit":"只改变接下来结算的命中或受击。",
   "new-reward":"仅取消未来奖励，已经领取的金币、属性、奖励和落地物全部保留。",
   "new-heal":"只取消后续触发治疗，已经恢复的生命不扣回。",
   "new-status":"只取消后续新施加负面状态的缩短效果，已生效状态不改。",
   "next-movement":"仅影响下一次冲刺拾取，已起步冲刺不可裁剪。",
   "cancel-future-clock":"取消下一次定时净化，不重置当前状态，不恢复已净化状态。",
 } as const;
 const select=()=>{
   targetPanel.replaceChildren(line("选一张当前持有的牌，确认会移除全部层数。"));
   for(const t of issuer.targets()){
     const openPreview=(disable?:UniversalWeaponId)=>{
       const q=issuer.preview(t.id,disable);if(!q)return;
       const gear=t.equipment;
       const impact=gear?.kind==="weapon"?`删除武器与持牌，${gear.tier}阶不再保有，已结算不回退，不退金币。`:
         gear?.kind==="rack"?`容量 ${gear.before}→${gear.after}。${disable?`停用 ${FOREST_CARDS.get(FOREST_WEAPONS[disable].card)!.name}，保留牌与原阶，空槽后可以恢复。`:"无需停用任何武器。"}不退金币。`:"";
       targetPanel.replaceChildren(line(`${t.name} · ${t.layers}层。 ${impact} ${t.policy?futureImpact[t.policy]:""}`),
         line(`受伤倍率 ${q.before.incoming}→${q.after.incoming}；总伤害 ${q.before.allDamage}→${q.after.allDamage}；技能暴击 ${q.before.skillCanCrit}→${q.after.skillCanCrit}；回复 ${q.before.regen}→${q.after.regen}；拾取半径 ${q.before.pickup}→${q.after.pickup}；无相 ${q.before.power}→${q.after.power}；移速 ${q.before.speed}→${q.after.speed}；攻速 ${q.before.frequency}→${q.after.frequency}；射程 ${q.before.range}→${q.after.range}；新施法冷却倍率 ${q.before.cooldown}→${q.after.cooldown}；减伤 ${q.before.reduction}→${q.after.reduction}；经验倍率 ${q.before.experience}→${q.after.experience}；暴击率 ${q.before.critChance}→${q.after.critChance}；基础暴击倍率 ${q.before.critDamage}→${q.after.critDamage}。生命 ${q.before.hp}/${q.before.maxHp}→${q.after.hp}/${q.after.maxHp}；护盾 ${q.before.shield}→${q.after.shield}。此前已生效的伤害、冷却与收益不退回。 ${q.target.id==="soul_return"?"下次复活不再由此牌满血或重置技能。":q.target.id==="death_refusal"?"下次死亡不再由此牌免耗星火复活。":""} ${q.synthesis==="unavailable"||q.synthesis.length===0?"删除后仍无可合成系列。":"删除后可合成："+q.synthesis.map(k=>MASTERY[k].name).join("、")}`),
         b("返回重选",()=>{issuer.cancel(q);select();},"mastery-qa-back"),
         b("确认裁剪",()=>apply(async()=>{
           const r=await issuer.confirm(q,async proof=>{
             if(scope==="ordinary")return confirmApprovedChapterStarCut(proof);
             if(scope==="forest-active"){
               const joined=await confirmApprovedForestActiveStarCut(proof);
               if(!joined.continuation.current)throw Error("缺少森林活动帧。");
               return {...joined.campaign,current:joined.continuation.current};
             }
             return masteryActiveDisplay(await confirmApprovedPaidActiveStarCut(scope==="cavern-active"?"cavern":scope==="garden-active"?"garden":"castle",proof),scope);
           });
           if(!r.ok){select();throw Error("星轨裁剪未保存，可重新读取后再确认。");}
           return r.saved;
         }),"mastery-qa-confirm"));
     };
     targetPanel.append(b(`${t.name} · ${seriesNames[t.series]??t.series} · ${t.layers}层`,()=>{
       const gear=t.equipment;
       if(gear?.kind==="rack"&&gear.choose.length){
         targetPanel.replaceChildren(line(`容量 ${gear.before}→${gear.after}。先选择要停用的武器（保留等级，不返还金币）。`),
           ...gear.choose.map(id=>{
             const name=FOREST_CARDS.get(FOREST_WEAPONS[id].card)!.name;
             return b(`停用 ${name} · 保留 ${growth?.universals[id]?.tier}阶`,()=>openPreview(id),"mastery-qa-stop-"+id);
           }),b("返回重选",select,"mastery-qa-back"));
       }else openPreview();
     },"mastery-qa-target-"+t.id));
   }
 };
 select();
}
