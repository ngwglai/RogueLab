import {chapterForgeDescription} from "../core/chapterBalance1224";
import {completeChapterEdition} from "../core/chapterEdition";
import {figure05} from "../data/art05";
import type {EnemyId} from "../core/types";
import { PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES, CHAPTER_ENCOUNTERS,type ChapterHero } from "../core/chapterRules";
import { FOREST_CHARACTERS } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import { ENEMIES } from "../data/enemies";
import { mapDefinition } from "../data/maps";
import { artUrl } from "../data/visuals";
import { FOREST_CARDS, FOREST_WEAPONS, MASTERY } from "../data/cards/starlight";
import { playCampaignSkillPreview } from "./campaignSkillPreview";
import type { CampaignAtlasCrop,CampaignAtlasEntry } from "./campaignAtlas";

export type CampaignAtlasArtDescriptor={path:string;crop?:CampaignAtlasCrop};
export type CampaignAtlasMedia={
  enemy?:(id:EnemyId)=>CampaignAtlasArtDescriptor|undefined;
  skill?:(hero:ChapterHero,slot:0|1|2)=>CampaignAtlasArtDescriptor|undefined;
  resolve:(path:string)=>string;
};
export function campaignAtlasEntries(discovered?:ReadonlySet<string>,image:(...ids:string[])=>string|undefined=(...ids)=>ids.map(artUrl).find(Boolean),media?:CampaignAtlasMedia):CampaignAtlasEntry[]{
  const art=(fallback:string|undefined,mapped?:CampaignAtlasArtDescriptor)=>mapped&&media?
    {image:media.resolve(mapped.path),crop:mapped.crop}:{image:fallback};
  const face=(id:string)=>{const path=figure05(id,"-face");return path&&media?.resolve(path);};
  const rows:CampaignAtlasEntry[]=[];
  const known=(id:string)=>discovered?discovered.has(id):undefined;
  for(const id of PRIVATE_CHAPTER_HEROES){
    const person=FOREST_CHARACTERS[id];
    const skills=FOREST_SKILLS[id];
    rows.push({id:"hero:"+id,kind:"少女",thumbnail:face(id),name:person.name,image:image("forest.portrait."+id)??image("portrait."+id),
      description:person.role+"。"+person.desc+" 初始生命 "+person.hp+"；无相之力 "+person.power+"；移速 "+person.speed+"。",
      related:skills.map((_,i)=>"skill:"+id+":"+i)});
    skills.forEach((s,i)=>rows.push({id:"skill:"+id+":"+i,kind:"技能",name:["Q","E","R"][i]+" · "+s.name,
      description:person.name+" · "+s.desc+" 初始冷却 "+s.cooldown[0]+" 秒。",...art(image(s.icon),media?.skill?.(id,i as 0|1|2)),related:["hero:"+id],preview:host=>playCampaignSkillPreview(host,id,i as 0|1|2,image("forest.player."+id,"player."+id))}));
  }
  const bosses=new Set<string>(PRIVATE_CHAPTERS.flatMap(id=>CHAPTER_ENCOUNTERS[id].flatMap(e=>[e.leader,...e.partner?[e.partner]:[]])));
  for(const id of PRIVATE_CHAPTERS){
    const map=mapDefinition(id);
    rows.push({id:"map:"+id,kind:"地图",name:map.name,description:map.description+" "+map.mechanic,image:image(map.preview),
      related:["mechanic:"+id,...CHAPTER_ENCOUNTERS[id].flatMap(e=>["enemy:"+e.leader,...e.partner?["enemy:"+e.partner]:[]])]},
    {id:"mechanic:"+id,kind:"机制",name:map.name+" · 场地机制",description:map.mechanic,related:["map:"+id]});
  }
  for(const [id,e] of Object.entries(ENEMIES)){
    if(e.boss&&!bosses.has(id))continue;
    rows.push({id:"enemy:"+id,thumbnail:face(id),kind:bosses.has(id)?"首领":"怪物",name:id==="witch"?"黑猫蒂娜":e.name,
      description:"基础生命 "+(e.hp*(completeChapterEdition()&&!e.boss?3:1))+"；基础接触伤害 "+(e.damage*(completeChapterEdition()?3:1))+"。实战数值随关卡和阶段变化。",...art(e.boss?image("forest.enemy."+id)??image("enemy."+id):image("enemy."+id)??image("forest.enemy."+id),media?.enemy?.(id as EnemyId)),related:PRIVATE_CHAPTERS.filter(map=>
        CHAPTER_ENCOUNTERS[map].some(encounter=>encounter.leader===id||encounter.partner===id)).map(map=>"map:"+map)});
  }
  const chains=Object.values(MASTERY);
  const cardCategory={forge:"锻体",positive:"常驻",negative:"负面",instant:"即时","mastery-part":"合成素材","mastery-result":"合成结果"} as const;
  const cardRarity={common:"寻常",rare:"稀有",legend:"传说"} as const;
  for(const [id,c] of FOREST_CARDS){
    const chain=chains.find(m=>m.result===id||m.parts.includes(id));
    const related=[...c.requires].filter(x=>FOREST_CARDS.has(x)).map(x=>"card:"+x);
    if(chain)related.push(...[chain.result,...chain.parts].filter(x=>x!==id).map(x=>"card:"+x));
    if(c.universal)related.push("weapon:"+c.universal);
    rows.push({id:"card:"+id,kind:"卡牌",name:c.name,description:(completeChapterEdition()&&c.category==="forge"?chapterForgeDescription(id):undefined)??c.desc,known:known(id),
      art:{id,kind:c.category==="forge"?"forge":"card"},tags:[cardCategory[c.category],cardRarity[c.rarity]],related:[...new Set(related)]});
  }
  for(const [id,w] of Object.entries(FOREST_WEAPONS))
    rows.push({id:"weapon:"+id,kind:"武器",name:w.name,description:FOREST_CARDS.get(w.card)?.desc??"",art:{id:w.card,kind:"weapon"},related:["card:"+w.card]});
  return rows;
}
