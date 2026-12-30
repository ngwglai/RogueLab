import {chapterDrawPick} from "../src/ui/chapterDrawPick";
import {World} from "../src/core/world";
import {placeDrop} from "../src/core/drops";
import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {parse} from "postcss";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {createChapterRun} from "../src/core/chapterProgress";
import {eligibleForest,implementedForestCard} from "../src/core/forestCards";
import {FOREST_CARDS,FOREST_WEAPONS} from "../src/data/cards/starlight";
import {emptyChapterSlot} from "../src/services/expeditionStorage";
import {appendChapterOfferNote,chapterDrawNote,chapterEquippedWeaponNote,chapterForgeNote} from "../src/ui/chapterOfferNotes";

const open=(edition=true)=>createChapterRun(emptyChapterSlot().progress,"forest","ranger","standard",33,
 "00000000000000000000000000000021",undefined,edition?CHAPTER_V2_CARD_POOL:undefined);
const staged=(id:string,edition=true)=>{
 const s=open(edition);s.phase="upgrade";s.choices=[id];return s;
};

describe("chapter offer explanations do not expand or change the real roll",()=>{
 const focus=[
  ["life_overflow",["最大生命","只补"]],
  ["reflection",["25%","300%","不反射地面"]],
  ["one_life",["1","护盾","死亡"]],
  ["annihilation",["可命中","200","遮挡","其他目标"]],
  ["duet",["25%","卡牌伤害","不重复施法"]],
 ] as const;
 it.each(focus)("covers %s only when the already shown edition and scope own it", (id,needles)=>{
  const s=staged(id), before=JSON.stringify(s);
  const description=chapterDrawNote(s,id);
  for(const n of needles)expect(description).toContain(n);
  expect(JSON.stringify(s)).toBe(before);
  expect(chapterDrawNote(staged(id,false),id)).toBeUndefined();
  s.character="forest-luna";
  expect(chapterDrawNote(s,id)).toBeUndefined();
 });
 it("reuses readable in-game entries without enabling any undispatched card or offering a missing menu action",()=>{
  const s=open(), allowed=eligibleForest(s,"positive").map(c=>c.id);
  s.phase="upgrade";s.choices=[...allowed]; // A catalogue-only presenter arm, not an issued offering.
  expect(allowed.length).toBeGreaterThan(45);
  expect(allowed.every(id=>chapterDrawNote(s,id)?.length)).toBe(true);
  expect(chapterDrawNote(s,"time_stop")).toBeUndefined();
  for(const id of ["time_stop","star_cut","mastery_warrior","critical_ripple"]){
    expect(implementedForestCard(id)).toBe(false);
    expect(chapterDrawNote(staged(id),id)).toBeUndefined();
  }
  expect(chapterDrawNote(staged("delayed_gratification"),"delayed_gratification")).toMatch(/尚不能/);
  expect(chapterDrawNote(staged("fate_exchange"),"fate_exchange")).toMatch(/尚无/);
  s.phase="playing"; expect(chapterDrawNote(s,allowed[0])).toBeUndefined();
 });
 it("labels the eight real weapon types, real equip cost in slots, and only shows a next-tier benefit when requested",()=>{
  for(const [id,item] of Object.entries(FOREST_WEAPONS)){
    const s=staged(item.card);
    const typed=id as keyof typeof FOREST_WEAPONS;
    const damage=item.damageType==="attack"?"普攻伤害":"技能伤害";
    expect(chapterDrawNote(s,item.card)).toContain(damage);
    expect(chapterDrawNote(s,item.card)).toContain("占用1个通用武器栏");
    expect(chapterEquippedWeaponNote(typed,true)).toContain("基础伤害");
    expect(chapterEquippedWeaponNote(typed,false)).not.toContain("升阶");
  }
  expect(chapterDrawNote(staged("universal_orbital_satellite"),"universal_orbital_satellite")).toContain("地形");
  expect(chapterDrawNote(staged("universal_smite"),"universal_smite")).toContain("当前生命最高");
 });
 it("explains naturally generated forge slots, and every real forge entry in an isolated presenter fixture",()=>{
  const s=open(), before=JSON.stringify(s);
  expect(s.journey!.offers).toHaveLength(3);
  for(let i=0;i<3;i++)expect(chapterForgeNote(s,i)?.length).toBeGreaterThan(8);
  expect(chapterForgeNote(s,3)).toBeUndefined();
  expect(JSON.stringify(s)).toBe(before);
  for(const c of FOREST_CARDS.values())if(c.category==="forge"){
    s.journey!.offers=[{id:c.id,layers:1}];
    expect(chapterForgeNote(s,0)?.length).toBeGreaterThan(8);
    expect(chapterForgeNote(s,0)).not.toMatch(/第 03|试算|待定/);
  }
 });
 it("keeps the same choose button, accessible label, and separate reroll hit target",()=>{
   // Test DOM write boundaries without substituting game handlers or invoking a browser.
   const attributes:Record<string,string>={}, node={className:"",id:"",textContent:""};
   const click=vi.fn(), add=vi.fn(), append=vi.fn();
   const button={id:"chapter-draw-pick-1",textContent:"镜面反射",onclick:click,
     ownerDocument:{createElement:()=>node},classList:{add},append,
     setAttribute:(k:string,v:string)=>{attributes[k]=v;}};
   appendChapterOfferNote(button as unknown as HTMLButtonElement,"<em>read as text</em>");
   expect(append).toHaveBeenCalledOnce();
   expect(node.textContent).toBe("<em>read as text</em>");
   expect(attributes).toEqual({"aria-label":"镜面反射","aria-describedby":"chapter-draw-pick-1-description"});
   expect(button.onclick).toBe(click);expect(click).not.toHaveBeenCalled();
   const html=readFileSync(new URL("../expedition.html",import.meta.url),"utf8");
   const code=readFileSync(new URL("../src/expeditionMain.ts",import.meta.url),"utf8");
   const css=parse(html.match(/<style>([\s\S]*?)<\/style>/)![1]);
   const rules:Record<string,string>={};
   css.walkRules(".chapter-offer-pick",r=>r.walkDecls(d=>{rules[d.prop]=d.value;}));
   expect(rules["min-block-size"]).toBe("44px");
   expect(html).toContain("overscroll-behavior:contain");
   expect(code).toContain('shelf.append(b,redraw)');

   expect(code).toContain('b.disabled=j.gold<price(s)');
 });
});


it("ordinary rendered choice invokes the real World.choose exactly once and never opens any preview",async()=>{
 const w=new World(open());
 const p=w.s.player;
 placeDrop(w.s,{x:p.x,y:p.y},"positive",1);
 w.step(1/60,{x:0,y:0,aim:{x:p.x+300,y:p.y}});
 const choice=w.s.choices[0];expect(w.s.phase).toBe("upgrade");expect(choice).not.toBe("star_cut");
 const choose=vi.spyOn(w,"choose"),paint=vi.fn(),preview=vi.fn();
 let busy=true;let current=w.s;
 const bind=()=>chapterDrawPick(w.s,choice,0,()=>({busy,current,choose:option=>w.choose(option),paint,preview}));
 const pick=bind();
 await pick();expect(choose).not.toHaveBeenCalled();
 busy=false;current=structuredClone(w.s);
 await pick();expect(choose).not.toHaveBeenCalled();
 current=w.s;
 // Rerendered/replaced offer at the same slot needs a new button, even if IDs match.
 w.s.choices=[...w.s.choices];
 await pick();expect(choose).not.toHaveBeenCalled();
 const live=bind(),gold=w.s.journey!.gold;
 await Promise.all([live(),live()]);
 expect(choose).toHaveBeenCalledExactlyOnceWith(choice);
 expect(paint).toHaveBeenCalledOnce();expect(preview).not.toHaveBeenCalled();
 expect(w.s.phase).toBe("playing");
 if(choice!=="windfall")expect(w.s.journey!.gold).toBe(gold);
 const synthetic=staged("star_cut");
 const blocked=chapterDrawPick(synthetic,"star_cut",0,()=>({busy:false,current:synthetic,choose,paint,preview}));
 await blocked();expect(preview).not.toHaveBeenCalled();expect(choose).toHaveBeenCalledTimes(1);
});
