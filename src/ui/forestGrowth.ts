import type {Run} from "../core/types";
import {FOREST_LUNA_ID,FOREST_MEILU_ID,FOREST_FEIYE_ID,forestCharacter} from "../data/characters";
import {FOREST_CARDS,FOREST_WEAPONS} from "../data/cards/starlight";
import {forestGrowth,activeUniversalWeapons,universalCapacity} from "../core/forestGrowthState";
import {canDeferForestDraw,forestCancelPrice} from "../core/forestProgression";
import {equippedWeaponRank,forestWeaponPrice,forestForgePrice,type ForestMarketWeapon} from "../core/forestRewards";
import {batchSize} from "../core/market";
import {artUrl,cardArt} from "../data/visuals";
import {forestWeaponIcon} from "./forestWeaponIcons";
const e=(v:string)=>v.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const btn=(id:string,body:string,disabled=false)=>'<button data-action="'+e(id)+'"'+(disabled?" disabled":"")+">"+body+"</button>";
const names={common:"寻常",rare:"珍稀",legend:"传奇"};
const rarityClass={common:1,rare:2,legend:3};
export type ForestShopTab="forge"|"weapon"|"pact";
export function forestOfferPanel(s:Run,image:(key:string,cls?:string)=>string=(key,cls)=>'<img class="'+e(cls||"")+'" src="'+e(artUrl(key) || "")+'">'){
 const g=forestGrowth(s),a=g?.offers;
 if(!g||!a)return "";
 const negative=a.polarity==="negative",fee=forestCancelPrice(s), source={drop:"拾取星芒",level:"里程碑 · 等级 "+s.player.level,boss:"首领击破",talent:"天赋 · 星兆"}[a.source];
 const cards=s.choices.map((id,i)=>{
   const c=FOREST_CARDS.get(id);if(!c)return "";
   const asset=c.universal?forestWeaponIcon(c.universal,"reward-icon"):image(cardArt({...c,polarity:a.polarity,rarity:rarityClass[c.rarity]}),"reward-icon");
   const note=c.universal?"装备 · 占用一个通用栏":c.category==="instant"?"即时结算": "持有 "+(s.player.upgrades[id]||0)+" 层";
   return '<button class="upgrade-card rarity-'+rarityClass[c.rarity]+' polarity-'+a.polarity+'" data-action="upgrade-'+e(id)+'"><div class="rarity">'+names[c.rarity]+' <kbd>'+(i+1)+'</kbd></div>'+asset+'<h3>'+e(c.name)+'</h3><p>'+e(c.desc)+'</p><small>'+note+'</small></button>';
 }).join("");
 return '<div class="eyebrow">'+source+'</div><h2>'+(negative?"选择一项负面命运":"选择一份馈赠")+'</h2><p>'+(g.chosenInDraw.length?"再选择一张。":a.picks===2?"本组选两张。":"本组选一张。")+'</p><div class="upgrade-grid">'+cards+'</div>'+
  (s.journey?.ranks.rewrite?'<div class="redraws">'+s.choices.map((_,i)=>btn("single-"+i,s.journey!.rerolled.includes(i)?"已重抽":"重抽第 "+(i+1)+" 张",s.journey!.rerolled.includes(i))).join("")+'</div>':"")+
  '<div class="draw-toolbar">'+(canDeferForestDraw(s)?btn("forest-defer","放弃本组，下次选两张"):"")+(fee===null?"":btn("forest-negate","支付 "+fee+" 金取消本次",s.journey!.gold<fee))+btn("build","当前构筑")+"</div>";
}
export function forestShop(s:Run,tab:ForestShopTab){
  const j=s.journey,g=forestGrowth(s);if(!j||!g)return "";
  const fee=forestForgePrice(s),count=batchSize(s),held=activeUniversalWeapons(s),items=tab==="forge"? j.offers.map((o,i)=>{
    const c=FOREST_CARDS.get(o.id)!;
    return '<div class="tier-'+o.layers+'">'+btn("forge-"+i,"<b>"+e(c.name)+" ×"+o.layers+"</b><span>"+e(c.desc)+"</span><small>持有 "+(s.player.upgrades[c.id]||0)+" 层</small><strong>锻体 · "+fee+" 金</strong>",j.gold<fee)+
      (j.ranks.rewrite?btn("swap-"+i,j.changed.includes(i)?"本位已重抽":"免费重抽一张",j.changed.includes(i)):"")+"</div>";
  }).join("") : tab==="weapon"?[
    {id:(forestCharacter(s.character)?.weapon??"bow") as ForestMarketWeapon,name:s.character===FOREST_LUNA_ID?"露娜 · 贯光":s.character===FOREST_MEILU_ID?"莓露 · 环击":s.character===FOREST_FEIYE_ID?"绯夜 · 火球":s.character==="warrior"?"艾琳 · 横斩":"莉芙 · 射击",tier:0,icon:"",caption:"专属 · 不占通用栏",active:true},
    ...Object.entries(g.universals).map(([key,w])=>{
      const id=key as keyof typeof FOREST_WEAPONS,a=FOREST_WEAPONS[id];return {id,name:a.name,tier:w!.tier,icon:forestWeaponIcon(id),caption:a.damageType==="attack"?"通用 · 普攻伤害":"通用 · 技能伤害",active:w!.enabled};
    })
  ].map(w=>{
    const cost=forestWeaponPrice(s,w.id), tier=equippedWeaponRank(s,w.id)||w.tier;
    return '<div>'+btn("buy-"+w.id,w.icon+"<b>"+e(w.name)+" · "+tier+" 阶</b><span>"+w.caption+"</span><strong>"+(!w.active?"已停用":tier>=3?"已满阶":"强化 · "+cost+" 金")+"</strong>",!Number.isFinite(cost)||j.gold<cost)+(!w.active?btn("forest-equip-"+w.id,"恢复装备",held.length>=universalCapacity(s)):"")+"</div>";
  }).join(""):'<p>精通飞行和闪现尚未对样板开放。</p>';
  const caption=tab==="forge"?"购买或换波刷新。已锻体 "+j.rolls+" 次。":tab==="weapon"?"星铺只强化已装备的武器；通用武器由选牌取得。":"精通的地面、飞行和闪现彼此独立。";
  return '<div class="star-shop forest-star-shop"><div class="eyebrow">星轨商会 · '+held.length+'/'+universalCapacity(s)+' 通用装备</div><div class="shop-head"><h2>星铺 · '+j.gold+' 金</h2>'+btn("resume","返回战斗")+'</div><div class="shop-nav">'+(["forge","weapon","pact"] as const).map((x,i)=>btn("tab-"+x,["锻体","武器","精通"][i],tab===x)).join("")+'</div><p>'+caption+'</p><div class="star-grid">'+items+"</div>"+
   '<div class="draw-toolbar">'+(tab==="forge"&&count.count>1?btn("batch-forge","连续锻体 "+count.count+" 次 · "+count.total+" 金（最高层优先）"):"")+"</div></div>";
}
