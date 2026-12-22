import { CHAPTER_ENCOUNTERS, chapterModeScope, type ChapterHero, type ChapterId, type ChapterRoundMode } from "../core/chapterRules";
import { FOREST_CHARACTERS } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import { ENEMIES } from "../data/enemies";
import { mapDefinition } from "../data/maps";
import type { Mode } from "../core/types";
import "./campaignDetails.css";

export type CampaignDetailState = {
  chapter:ChapterId;hero:ChapterHero;mode:Mode;available:boolean;stars:number;roundMode?:ChapterRoundMode;
};
export type CampaignRecordView = {
  id:string;chapter:ChapterId;hero:ChapterHero;mode:Mode;wave?:number;seconds?:number;bosses?:number;deaths?:number;stars?:number;dust?:number;status?:string;
};
type Link = (id:string,button:HTMLButtonElement)=>void;
const make=<K extends keyof HTMLElementTagNameMap>(d:Document,tag:K,text?:string)=>{
  const e=d.createElement(tag);if(text!==undefined)e.textContent=text;return e;
};
function link(d:Document,text:string,id:string,open:Link){
  const b=make(d,"button",text);b.type="button";b.onclick=()=>open(id,b);return b;
}
export const campaignEnemyName=(id:keyof typeof ENEMIES)=>id==="witch"?"黑猫蒂娜":ENEMIES[id].name;
export function mountCampaignDetails(doc:Document,openAtlas:Link,image?:(...ids:string[])=>string|undefined){
  const maps=make(doc,"article"),heroes=make(doc,"article"),records=make(doc,"section");
  maps.className=heroes.className=records.className="campaign-dossier";
  let mapKey="",heroKey="",recordKey="";
  function sync(s:CampaignDetailState){
    const mapSignature=JSON.stringify([s.chapter,s.hero,s.mode,s.available,s.stars,s.roundMode]);
    if(mapKey!==mapSignature){
      mapKey=mapSignature;
      const def=mapDefinition(s.chapter), encounters=make(doc,"ol");
      for(const [index,e] of CHAPTER_ENCOUNTERS[s.chapter].entries()){
        const row=make(doc,"li");
        row.append(make(doc,"span","第 "+((index+1)*5)+" 波 "),link(doc,campaignEnemyName(e.leader),"enemy:"+e.leader,openAtlas));
        if(e.partner)row.append(link(doc,campaignEnemyName(e.partner),"enemy:"+e.partner,openAtlas));
        encounters.append(row);
      }
      const source=image?.(def.preview,"ui.world"),art=source?make(doc,"img"):undefined;
      if(art&&source){art.src=source;art.alt=def.name;art.loading="lazy";}
      maps.replaceChildren(make(doc,"h2",def.name),...(art?[art]:[]),make(doc,"p","历史最高："+s.stars+" 星"),make(doc,"p",def.description),
        make(doc,"p",def.mechanic),make(doc,"p",chapterModeScope(s.chapter,s.hero,s.mode,s.available,s.roundMode)),
        make(doc,"h3","有限模式首领"),encounters,link(doc,"查看地图图鉴","map:"+s.chapter,openAtlas));
    }
    if(heroKey!==s.hero){
      heroKey=s.hero;
      const person=FOREST_CHARACTERS[s.hero],skills=make(doc,"ul");
      FOREST_SKILLS[s.hero].forEach((skill,i)=>{
        const row=make(doc,"li");
        row.append(link(doc,["Q","E","R"][i]+" · "+skill.name,"skill:"+s.hero+":"+i,openAtlas),
          make(doc,"p",skill.desc+" 初始冷却 "+skill.cooldown[0]+" 秒。"));
        skills.append(row);
      });
      const source=image?.("forest.portrait."+s.hero,"portrait."+s.hero),art=source?make(doc,"img"):undefined;
      if(art&&source){art.src=source;art.alt=person.name;art.loading="lazy";art.className="campaign-dossier-portrait";}
      heroes.replaceChildren(make(doc,"h2",person.name+" · "+person.role),...(art?[art]:[]),make(doc,"p",person.desc),
        make(doc,"p","初始生命 "+person.hp+" · 无相之力 "+person.power+" · 移速 "+person.speed),skills,
        link(doc,"查看角色图鉴","hero:"+s.hero,openAtlas));
    }
  }
  function syncRecords(rows:readonly CampaignRecordView[]){
    const signature=JSON.stringify(rows);
    if(recordKey===signature)return;
    recordKey=signature;
    const items=rows.map(row=>{
      const wrapper=make(doc,"details"),map=mapDefinition(row.chapter).name,hero=FOREST_CHARACTERS[row.hero].name;
      wrapper.open=Array.from(records.querySelectorAll("details")).some(d=>d.open&&d.dataset.record===row.id);
      wrapper.dataset.record=row.id;
      wrapper.append(make(doc,"summary",map+" · "+hero+" · "+(row.mode==="standard"?"有限":"无尽")),
        make(doc,"p",[row.wave===undefined?undefined:"第 "+row.wave+" 波",row.status,
          row.seconds===undefined?undefined:"用时 "+Math.floor(row.seconds)+" 秒",
          row.bosses===undefined?undefined:"击败 "+row.bosses+" 组首领",
          row.deaths===undefined?undefined:"倒地 "+row.deaths+" 次",row.stars===undefined?undefined:row.stars+" 星",
          row.dust===undefined?undefined:"实得星尘 "+row.dust].filter(Boolean).join(" · ")),
        link(doc,"地图图鉴","map:"+row.chapter,openAtlas),link(doc,"角色图鉴","hero:"+row.hero,openAtlas));
      return wrapper;
    });
    records.replaceChildren(make(doc,"h2","远征记录"),...(items.length?items:[make(doc,"p","还没有可显示的远征记录。")]));
  }
  syncRecords([]);
  return {maps,heroes,records,sync,syncRecords};
}
