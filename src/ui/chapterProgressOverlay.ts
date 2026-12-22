import "./chapterProgressOverlay.css";
import { forestGrowth } from "../core/forestGrowthState";
import type { Run } from "../core/types";
import { FOREST_CARDS } from "../data/cards/starlight";
import { UPGRADES } from "../data/content";
import { chapterDrawNote } from "./chapterOfferNotes";
import { etching, glyph, progressionArt } from "./chapterProgressArt";

function addMotif(host:HTMLElement,key:string){
  const asset=progressionArt(key).atlas;if(!asset)return;
  const place=asset.tile;
  const doc=host.ownerDocument,frame=doc.createElement("span"),atlas=doc.createElement("img");
  frame.className="cp-motif";frame.setAttribute("aria-hidden","true");
  frame.style.setProperty("--cp-tile-x",(-place[0]*100/3)+"%");
  frame.style.setProperty("--cp-tile-y",(-place[1]*50)+"%");
  atlas.alt="";atlas.decoding="async";
  atlas.onload=()=>host.classList.add("cp-motif-ready");
  atlas.onerror=()=>frame.remove();
  atlas.src=asset.url;frame.append(atlas);host.append(frame);
}

const html=<K extends keyof HTMLElementTagNameMap>(doc:Document,tag:K,cls?:string,copy?:string)=>{
  const n=doc.createElement(tag);if(cls)n.className=cls;if(copy!==undefined)n.textContent=copy;return n;
};
const visible=(n:HTMLElement|undefined|null):n is HTMLElement=>!!n?.isConnected&&n.getClientRects().length>0;
const currentFocus=(doc:Document)=>doc.activeElement instanceof HTMLElement?doc.activeElement:undefined;
const format=(n:number)=>new Intl.NumberFormat("zh-CN",{maximumFractionDigits:1}).format(n);
type Tone="common"|"rare"|"legend"|"negative"|"mastery"|"forge";
type OfferRow=Readonly<{id:string;pick:HTMLButtonElement;reroll?:HTMLButtonElement;rerollReason?:string}>;
const kindName:Record<Tone,string>={common:"寻常",rare:"稀有",legend:"传说",negative:"负面",mastery:"精通",forge:"锻体"};
const sourceName={drop:"战场掉落",level:"等级奖励",boss:"首领奖励",talent:"星兆 · 开局奖励"} as const;
const borders:Record<Tone,string>={
  common:"M21 206Q8 201 8 185V42Q8 24 26 21Q34 8 70 9L83 2l13 7q35-1 44 12 18 3 18 21v143q0 16-13 21-25 7-49 6l-13 7-13-7q-36 1-49-6Z",
  rare:"M18 208 8 193V37L26 23 42 10l25-1 16-9 16 9 25 1 16 13 18 14v156l-10 15-22 5-26-1-17 7-17-7-26 1Z",
  legend:"M19 207 7 192V33l18-12 9-12 33 1L83 0l16 10 33-1 9 12 18 12v159l-12 15-9 6-38-1-17 7-17-7-38 1Z",
  negative:"M18 207 7 187l3-17-3-32 2-46-2-54 19-14 5-12 30 3 22-12 21 9h31l8 13 15 10-2 34 3 39-4 49 3 33-15 18-21 5-18-3-21 8-20-6-30 3Z",
  mastery:"M19 206 9 185V33l17-8L46 8l22 3L83 1l15 10 22-3 20 17 17 8v152l-10 21-23 7-24-1-17 7-17-7-24 1Z",
  forge:"M14 201 8 189V28l12-15h50L83 6l13 7h50l12 15v161l-6 12-17 10H31Z",
};
function framing(tone:Tone){
  return '<svg class="cp-frame" viewBox="0 0 166 220" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path class="cp-frame-fill" d="'+borders[tone]+'"/><path class="cp-frame-outer" d="'+borders[tone]+'"/><path class="cp-frame-inner" d="'+borders[tone]+'" transform="translate(3.8 5) scale(.954 .953)"/><path class="cp-frame-decor" d="M83 2 89 11l-6 9-6-9Zm0 197 5 7-5 9-5-9ZM8 112l5 6-5 6-4-6zm150 0 4 6-4 6-5-6ZM20 32c3-9 10-11 21-12m85 0c12 1 19 3 21 12M20 191c3 9 10 11 21 12m85 0c12-1 19-3 21-12"/></svg>';
}
function drawView(s:Run,id:string){
  const card=FOREST_CARDS.get(id),legacy=UPGRADES.find(u=>u.id===id);
  const tone:Tone=card?(card.category==="negative"?"negative":card.category.startsWith("mastery")?"mastery":card.category==="forge"?"forge":card.rarity):"common";
  const name=card?.name??legacy?.name??id;
  const held=s.player.upgrades[id]??0;
  const note=chapterDrawNote(s,id)??card?.desc??legacy?.desc??"按本组抽选规则结算。";
  const instant=card?.category==="instant"||id==="windfall";
  const delta=id==="star_cut"?"选定并确认后才消耗":instant?"即时结算 · 不留持牌":card?.universal?"未装备 → 一阶 · 占 1 栏":
    card?.category==="negative"?held+" 层 → "+(held+1)+" 层":held?"已持有 "+held+" 层":"未持有 → 本局持有";
  return {card,tone,name,note,delta};
}

const dialogs=new WeakMap<HTMLElement,{modal:HTMLDialogElement;opener:HTMLElement|undefined}>();
function openDialog(host:HTMLElement,scope:string,label:string){
  let pair=dialogs.get(host);
  if(!pair){
    const doc=host.ownerDocument,modal=html(doc,"dialog","cp-surface cp-"+scope);
    modal.setAttribute("aria-label",label);
    pair={modal,opener:currentFocus(doc)};dialogs.set(host,pair);
    host.classList.add("cp-overlay");host.dataset.cpOverlay=scope;host.replaceChildren(modal);
  }
  if(!pair.modal.isConnected)host.replaceChildren(pair.modal);
  return pair.modal;
}
function activate(modal:HTMLDialogElement,initial?:HTMLElement){
  if(modal.open)return;
  modal.showModal();initial?.focus({preventScroll:true});
}
export function closeChapterProgressOverlay(host:HTMLElement,focus?:HTMLElement|null){
  const pair=dialogs.get(host);
  if(!pair)return;
  const active=pair.modal.contains(host.ownerDocument.activeElement);
  if(pair.modal.open)pair.modal.close();
  pair.modal.remove();
  dialogs.delete(host);host.classList.remove("cp-overlay");delete host.dataset.cpOverlay;
  if(active){
    const restore=focus??pair.opener;
    if(visible(restore)&&!(restore instanceof HTMLButtonElement&&restore.disabled))
      restore.focus({preventScroll:true});
  }
}
export function paintChapterCardDraw(host:HTMLElement,s:Run,rows:readonly OfferRow[]){
  if(!rows.length){closeChapterProgressOverlay(host);host.replaceChildren();return;}
  const doc=host.ownerDocument,modal=openDialog(host,"draw","星轨抽选");
  const active=currentFocus(doc),oldFocus=modal.contains(active??null)?active?.id:undefined;
  const oldDetails=Array.from(modal.querySelectorAll<HTMLDetailsElement>("details[open]")).map(x=>x.id);
  const g=forestGrowth(s), negative=g?.offers?.polarity==="negative";
  const head=html(doc,"header","cp-mast");
  const eyebrow=html(doc,"div","cp-brow","◆　"+(g?.offers?sourceName[g.offers.source]:"远征奖励")+"　◆");
  const title=html(doc,"h2","cp-title",negative?"蚀星降临":"星轨为你展开");
  title.tabIndex=-1;title.id="cp-draw-title";modal.setAttribute("aria-labelledby",title.id);
  const hint=html(doc,"p","cp-hint",(negative?"这组候选会带来负面效果。":"选择一张牌，与此局共鸣。")+
    (g?.offers?.picks===2?"　剩余 "+(2-g.chosenInDraw.length)+" 次选择。":""));
  head.append(eyebrow,title,hint);
  const grid=html(doc,"div","cp-draw-grid");
  grid.style.setProperty("--cp-count",String(Math.min(3,rows.length)));
  for(const [index,row] of rows.entries()){
    const view=drawView(s,row.id), frame=html(doc,"article","cp-card cp-tone-"+view.tone);
    frame.dataset.cardId=row.id;frame.dataset.cardTone=view.tone;
    const shell=html(doc,"div","cp-card-shell"),painting=html(doc,"div","cp-art");
    painting.innerHTML=etching(row.id,view.tone==="negative");
    const icon=html(doc,"span","cp-insignia");
    icon.innerHTML=glyph(row.id);
    addMotif(icon,row.id);painting.append(icon);
    const badge=html(doc,"span","cp-card-badge",kindName[view.tone]);
    const number=html(doc,"kbd","cp-card-key",String(index+1));number.setAttribute("aria-hidden","true");
    const name=html(doc,"h3","cp-card-name",view.name);
    const description=html(doc,"p","cp-card-note",view.note);
    description.id=row.pick.id+"-description";
    description.classList.add("chapter-offer-description");
    const change=html(doc,"p","cp-card-delta",view.delta);
    const pick=row.pick;
    pick.replaceChildren(doc.createTextNode("选择"),html(doc,"span",""," "+view.name));
    pick.classList.add("cp-choice-button");pick.setAttribute("aria-label",view.name);
    pick.setAttribute("aria-describedby",description.id);
    pick.setAttribute("aria-keyshortcuts",String(index+1));
    const details=html(doc,"details","cp-card-details");
    details.id="cp-card-details-"+index+"-"+row.id;
    details.open=oldDetails.includes(details.id);
    details.append(html(doc,"summary","","完整效果"),html(doc,"p","",view.note),html(doc,"p","",view.delta));
    shell.innerHTML=framing(view.tone);
    shell.append(painting,badge,number,name,description,change,pick,details);
    frame.append(shell);
    const reroll=row.reroll??html(doc,"button","cp-reroll","不可重抽");
    if(!row.reroll){reroll.disabled=true;reroll.type="button";}
    reroll.classList.add("cp-reroll");
    const why=html(doc,"span","cp-reroll-reason",row.rerollReason??(!row.reroll?"开局前需点亮「命运改写」":"该位置单独重抽，不改变其他牌"));
    why.id="cp-reroll-reason-"+index;
    reroll.setAttribute("aria-describedby",why.id);
    const rerollSlot=html(doc,"div","cp-reroll-slot");rerollSlot.append(reroll,why);frame.append(rerollSlot);
    grid.append(frame);
  }
  modal.replaceChildren(head,grid);
  modal.oncancel=e=>e.preventDefault();
  modal.onkeydown=e=>{
    if(e.repeat||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
       e.target instanceof Element&&e.target.closest("input,textarea,select,[contenteditable=true],[role=textbox]"))return;
    const key=/^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    const button=key&&rows[Number(key[1])-1]?.pick;
    if(button&&!button.disabled){e.preventDefault();e.stopPropagation();button.click();}
  };
  activate(modal,title);
  if(oldFocus)doc.getElementById(oldFocus)?.focus({preventScroll:true});
}
/** Starts after a real selection returned true; never delays simulation, saving, or the next group. */
export function showChapterCardPickup(host:HTMLElement,id:string){
  const doc=host.ownerDocument;
  if(doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const card=Array.from(host.querySelectorAll<HTMLElement>("[data-card-id]")).find(x=>x.dataset.cardId===id);
  if(!card)return;
  const from=card.getBoundingClientRect(),chip=html(doc,"div","cp-card-flight");
  chip.setAttribute("aria-hidden","true");chip.innerHTML=glyph(id);
  doc.querySelector(".cp-card-flight")?.remove();
  chip.style.insetInlineStart=(from.left+from.width/2)+"px";
  chip.style.insetBlockStart=(from.top+from.height*.57)+"px";
  const width=doc.documentElement.clientWidth,height=doc.documentElement.clientHeight;
  chip.style.setProperty("--cp-flight-x",(width-from.left-from.width/2-75)+"px");
  chip.style.setProperty("--cp-flight-y",(height-from.top-from.height*.57-58)+"px");
  doc.body.append(chip);
  chip.addEventListener("animationend",()=>chip.remove(),{once:true});
  setTimeout(()=>chip.remove(),450);
}

const shopLabels={
  class:"职业武器",universal:"通用武器",skill:"技能强化",forge:"锻体",mastery:"合成",collection:"持牌管理",
} as const;
export type ChapterProgressShelf=keyof typeof shopLabels;
export type ChapterProgressShop=Readonly<{
  runId:string;balance:number;quoteRevision:string;busy:boolean;receipt?:string;close:()=>void;closeKey?:string;
  sections:Readonly<Partial<Record<ChapterProgressShelf,{text:string;items:readonly HTMLElement[]}>>>;
}>;
const shops=new WeakMap<HTMLElement,{runId:string;tab:ChapterProgressShelf;scroll:Partial<Record<ChapterProgressShelf,number>>}>();
function shopSession(host:HTMLElement,id:string){
  let s=shops.get(host);
  if(!s||s.runId!==id){
    s={runId:id,tab:"forge",scroll:{}};shops.set(host,s);
  }
  return s;
}
export function paintChapterProgressShop(host:HTMLElement,data:ChapterProgressShop){
  const doc=host.ownerDocument,s=shopSession(host,data.runId);
  const modal=openDialog(host,"shop","月下星铺");
  const oldBody=modal.querySelector<HTMLElement>(".cp-shop-body");
  if(oldBody)s.scroll[s.tab]=oldBody.scrollTop;
  const active=currentFocus(doc),oldFocus=modal.contains(active??null)?active?.id:undefined;
  const mast=html(doc,"header","cp-shop-head");
  const name=html(doc,"div","cp-shop-name");name.append(html(doc,"span","cp-brow","战斗已暂停"),html(doc,"h2","cp-title","月下星铺"));
  const wallet=html(doc,"div","cp-shop-cash");wallet.innerHTML=glyph("golden_rule");
  wallet.append(html(doc,"span","","可用金币"),html(doc,"strong","",format(data.balance)));
  wallet.dataset.balance=String(data.balance);
  const close=html(doc,"button","cp-x","关闭星铺");close.type="button";close.id="cp-shop-close";close.disabled=data.busy;close.onclick=data.close;
  mast.append(name,wallet,close);
  const main=html(doc,"div","cp-shop-main"), tabs=html(doc,"div","cp-shop-tabs"), body=html(doc,"div","cp-shop-body");
  tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","星铺分类");
  body.id="cp-shop-body";body.setAttribute("role","tabpanel");body.tabIndex=0;
  const order=Object.keys(shopLabels) as ChapterProgressShelf[];
  const tabGlyphs=["last_stars","rack_expansion","starfall","power","focus_stars","forbidden_book"];
  const buttons=order.map((key,i)=>{
    const b=html(doc,"button","cp-shop-tab");
    b.id="cp-shop-tab-"+key;b.type="button";b.setAttribute("role","tab");b.setAttribute("aria-controls",body.id);
    b.innerHTML=glyph(tabGlyphs[i]);b.append(html(doc,"span","",shopLabels[key]));
    const count=data.sections[key]?.items.length??0;
    if(count){const badge=html(doc,"small","cp-tab-count",String(count));badge.setAttribute("aria-hidden","true");b.append(badge);}
    b.onclick=()=>select(key,true);
    return b;
  });
  const select=(key:ChapterProgressShelf,focus=false)=>{
    if(body.childElementCount)s.scroll[s.tab]=body.scrollTop;
    s.tab=key;
    const entry=data.sections[key];
    body.replaceChildren(html(doc,"div","cp-shop-section-title",shopLabels[key]),html(doc,"p","cp-shop-intro",
      entry?.text??"当前对局没有可用操作。"));
    if(entry?.items.length){
      const rows=html(doc,"div","cp-shop-items");
      for(const item of entry.items)rows.append(item);
      body.append(rows);
    }else{
      const blank=html(doc,"div","cp-shop-empty");
      blank.innerHTML=glyph(tabGlyphs[order.indexOf(key)]);
      blank.append(html(doc,"span","","此架暂未开放商品"));body.append(blank);
    }
    buttons.forEach((button,i)=>{
      const selected=order[i]===key;button.tabIndex=selected?0:-1;
      button.setAttribute("aria-selected",String(selected));
      if(selected){body.setAttribute("aria-labelledby",button.id);if(focus)button.focus({preventScroll:true});}
    });
    body.scrollTop=s.scroll[key]??0;
  };
  tabs.onkeydown=e=>{
    const action=["ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Home","End"].indexOf(e.key);
    if(action<0)return;
    e.preventDefault();
    const index=order.indexOf(s.tab);
    select(order[action===4?0:action===5?order.length-1:(index+([0,2].includes(action)?1:order.length-1))%order.length],true);
  };
  tabs.append(...buttons);main.append(tabs,body);
  const receipt=html(doc,"div","cp-shop-receipt",data.busy?"正在核对并保存交易…":data.receipt??"购买及配置会在本局保存。");
  receipt.setAttribute("role","status");receipt.dataset.revision=data.quoteRevision;
  modal.replaceChildren(mast,main,receipt);select(s.tab);
  modal.oncancel=e=>{e.preventDefault();if(!data.busy)data.close();};
  modal.onkeydown=e=>{
    if(!data.busy&&data.closeKey&&e.code===data.closeKey&&!e.repeat&&!e.isComposing&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
       !(e.target instanceof Element&&e.target.closest("input,textarea,[contenteditable=true]"))){
      e.preventDefault();e.stopPropagation();data.close();
    }
  };
  activate(modal,buttons[order.indexOf(s.tab)]);
  if(oldFocus){
    const candidate=doc.getElementById(oldFocus);
    (visible(candidate)&&!(candidate instanceof HTMLButtonElement&&candidate.disabled)?candidate:buttons[order.indexOf(s.tab)])
      ?.focus({preventScroll:true});
  }
}
/** Stable model: unknown / gated items have no actionable control. */
export function shopArticle(button:HTMLButtonElement,key:string,current:string,next:string,fee:string,disabledReason?:string){
  const doc=button.ownerDocument,block=html(doc,"article","cp-shop-item"),icon=html(doc,"div","cp-shop-item-glyph");
  icon.innerHTML=glyph(key);addMotif(icon,key);
  const body=html(doc,"div","cp-shop-item-copy");
  const notes=button.querySelector(".chapter-offer-description")?.textContent;
  const title=button.getAttribute("aria-label")??button.textContent?.trim()??"";
  const name=html(doc,"h4","",title);
  body.append(name,html(doc,"p","cp-shop-current",current),html(doc,"p","cp-shop-next",next));
  if(notes){
    const note=html(doc,"p","cp-shop-extra chapter-offer-description",notes);note.id=button.id+"-description";
    button.setAttribute("aria-describedby",note.id);body.append(note);
  }
  if(disabledReason)body.append(html(doc,"p","cp-shop-disabled",disabledReason));
  button.classList.add("cp-shop-action");button.replaceChildren(doc.createTextNode(fee));
  block.append(icon,body,button);
  return block;
}

import type { ChapterResultDetails } from "./chapterResultDetails";
import { forestCharacter } from "../data/characters";
import { mapDefinition } from "../data/maps";
import {createCampaignResultArt} from "./campaignResultArt";

type ResultActions=Readonly<{busy:boolean;toMap:()=>void;toMenu:()=>void;retry?:(ev:MouseEvent)=>void;continueRun?:(ev:MouseEvent)=>void}>;
const roundDuration=(t:number)=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
export function paintChapterProgressResult(host:HTMLElement,data:ChapterResultDetails|undefined,actions?:ResultActions){
  if(!data){closeChapterProgressOverlay(host);host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  const doc=host.ownerDocument, live=!!actions, modal=live?openDialog(host,"result","远征结算"):host;
  modal.classList.toggle("cp-archived-result",!live);
  modal.classList.toggle("cp-result-open-air",live);
  modal.dataset.outcome=data.outcome;
  modal.dataset.record=data.recordId;
  const oldScroll=modal.querySelector<HTMLElement>(".cp-result-body")?.scrollTop??0;
  const head=html(doc,"header","cp-result-head"),mark=html(doc,"div","cp-result-crest");
  mark.innerHTML=glyph(data.outcome==="victory"?"final_verdict":data.outcome==="complete"?"star_baptism":"reflection");
  const hero=forestCharacter(data.hero);
  const portrait=createCampaignResultArt(doc,data);
  const caption=html(doc,"div","cp-result-caption");
  const title=html(doc,"h2","cp-title",data.headline);title.tabIndex=-1;
  caption.append(html(doc,"div","cp-brow",mapDefinition(data.chapter).name+" · "+(hero?.name??"")),title);
  const rating=html(doc,"span","cp-result-stars","★".repeat(data.stars)+"☆".repeat(3-data.stars));
  rating.setAttribute("aria-hidden","true");
  const score=html(doc,"span","cp-result-rating","本局 "+data.stars+" 星 · 此前 "+data.previousBest+" 星 · 最高 "+data.best+" 星");
  caption.append(rating,score);head.append(mark,caption,portrait);
  const body=html(doc,"div","cp-result-body");
  body.append(html(doc,"p","cp-result-note",data.detail));
  const tallies=html(doc,"dl","cp-result-numbers");
  const metrics=[
    ["生存时间",roundDuration(data.seconds)],["击杀",data.totals.kills],
    ["伤害",data.totals.damage],["本局余金",data.totals.gold],
    ["结算星尘",data.totals.dust],["首领",data.totals.bosses],["死亡",data.totals.deaths],
  ] as const;
  for(const [key,value] of metrics){
    const item=html(doc,"div","cp-result-stat");
    item.append(html(doc,"dt","",key),html(doc,"dd","",value===undefined?"—":typeof value==="number"?(key==="结算星尘"?"+":"")+format(value):value));
    tallies.append(item);
  }
  body.append(tallies);
  if(data.conditions.length){
    const checks=html(doc,"ul","cp-result-checks");
    checks.setAttribute("aria-label","三项星级判定");
    for(const x of data.conditions){
      const item=html(doc,"li");item.dataset.star=x.key;item.dataset.earned=String(x.earned);
      item.append(html(doc,"b","",(x.earned?"✓ ":"× ")+x.label),html(doc,"span","",x.reason));checks.append(item);
    }
    body.append(checks);
  }
  const build=html(doc,"details","cp-result-build");
  build.append(html(doc,"summary","","最终构筑"));
  if(!data.finalBuild)build.append(html(doc,"p","","这条历史记录没有保留最终构筑快照；不复制当前对局数据。"));
  else {
    const equipment=html(doc,"div","cp-result-equipment");
    for(const w of data.finalBuild.weapons)equipment.append(html(doc,"span","",w.label+" · "+w.tier+"阶"+(w.active?"":"（停用）")));
    build.append(equipment);
    const cards=html(doc,"div","cp-result-cards");
    for(const c of data.finalBuild.cards)cards.append(html(doc,"span","",c.label+" ×"+c.layers));
    if(!data.finalBuild.cards.length)cards.append(html(doc,"span","","没有持牌"));
    build.append(cards);
  }
  body.append(build);
  const next=html(doc,"ul","cp-result-unlocks");next.setAttribute("aria-label","解锁与下一步");
  for(const x of data.unlocks){
    const item=html(doc,"li","",x.label+"： "+x.detail);item.dataset.unlock=x.key;next.append(item);
  }
  body.append(next);
  if(metrics.some(([,v])=>v===undefined))body.append(html(doc,"small","cp-result-missing","— 表示此历史记录未保存该项。"));
  const extra=html(doc,"div","cp-result-extra");extra.dataset.cpResultExtra="";body.append(extra);
  modal.replaceChildren(head,body);
  body.scrollTop=oldScroll;
  if(actions&&modal instanceof HTMLDialogElement){
    const footer=html(doc,"footer","cp-result-actions");
    const action=(id:string,name:string,fn:(e:MouseEvent)=>void)=>{
      const b=html(doc,"button","",name);b.id=id;b.type="button";b.disabled=actions.busy;b.onclick=fn;return b;
    };
    if(actions.continueRun)footer.append(action("cp-result-continue","同局·满血续战",actions.continueRun));
    if(actions.retry)footer.append(action("cp-result-retry","重新挑战",actions.retry));
    footer.append(action("cp-result-map","返回选关",actions.toMap),action("cp-result-menu","回主菜单",actions.toMenu));
    modal.append(footer);
    // Escape leaves the recorded result via the same ordinary return action.
    modal.oncancel=e=>{e.preventDefault();if(!actions.busy)actions.toMenu();};
    activate(modal,title);
  }
}
