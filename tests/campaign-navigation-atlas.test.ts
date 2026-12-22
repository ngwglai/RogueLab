import { expect,it } from "vitest";
import { campaignAtlasMatches } from "../src/ui/campaignAtlas";
import { campaignAtlasEntries } from "../src/ui/campaignAtlasData";
import { CHAPTER_ENCOUNTERS, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES } from "../src/core/chapterRules";
import { FOREST_CARDS, FOREST_WEAPONS, MASTERY } from "../src/data/cards/starlight";

it("indexes the actual four maps, five heroes, skill slots, home encounters, cards and weapons",()=>{
  const entries=campaignAtlasEntries();
  const ids=new Set(entries.map(e=>e.id));
  expect(ids.size).toBe(entries.length);
  expect(entries.filter(e=>e.kind==="少女")).toHaveLength(PRIVATE_CHAPTER_HEROES.length);
  expect(entries.filter(e=>e.kind==="技能")).toHaveLength(PRIVATE_CHAPTER_HEROES.length*3);
  expect(entries.filter(e=>e.kind==="卡牌")).toHaveLength(FOREST_CARDS.size);
  expect(entries.filter(e=>e.kind==="武器")).toHaveLength(Object.keys(FOREST_WEAPONS).length);
  for(const map of PRIVATE_CHAPTERS){
    expect(ids.has("map:"+map)).toBe(true);
    for(const battle of CHAPTER_ENCOUNTERS[map]){
      const roles=[battle.leader,...(battle.partner?[battle.partner]:[])];
      for(const id of roles)expect(entries.find(e=>e.id==="enemy:"+id)?.kind).toBe("首领");
    }
  }
  expect(entries.every(e=>e.related?.every(id=>ids.has(id))??true)).toBe(true);
});
it("search scopes by tab and never invents discovery; real mastery stacks link both directions",()=>{
  const rows=campaignAtlasEntries(new Set([MASTERY.warrior.parts[0]]));
  const result=rows.find(e=>e.id==="card:"+MASTERY.warrior.result)!;
  const part=rows.find(e=>e.id==="card:"+MASTERY.warrior.parts[0])!;
  expect(part.known).toBe(true);expect(result.known).toBe(false);
  expect(result.related).toContain(part.id);expect(part.related).toContain(result.id);
  expect(campaignAtlasMatches(result,"战士　精通","卡牌")).toBe(true);
  expect(campaignAtlasMatches(result,"精通","武器")).toBe(false);
  expect(campaignAtlasEntries().every(e=>e.known===undefined)).toBe(true);
});

import { createCampaignSkillPreview } from "../src/ui/campaignSkillPreview";
import { PRIVATE_CHAPTER_HEROES } from "../src/core/chapterRules";
import { World } from "../src/core/world";

it("creates an isolated real chapter World for every hero and does not change an unrelated run",()=>{
  const outside=createCampaignSkillPreview("ranger",0);
  const before=JSON.stringify(outside.run);
  for(const hero of PRIVATE_CHAPTER_HEROES)for(const slot of [0,1,2] as const){
    const preview=createCampaignSkillPreview(hero,slot);
    for(let i=0;i<180;i++)expect(preview.advance()).toBe(true);
    expect(preview.advance()).toBe(false);
    expect(preview.run.player.cooldowns[slot],hero+" "+slot).toBeGreaterThan(0);
    expect(preview.run.player.level).toBe(1);
    expect(preview.run.character).toBe(hero);
    expect(preview.run).not.toBe(outside.run);
    expect(new World(preview.run).s).toBe(preview.run);
  }
  expect(JSON.stringify(outside.run)).toBe(before);
});

it("keeps named media and discovery separate from searchable hidden details",()=>{
  const rows=campaignAtlasEntries();
  const weapon=rows.find(e=>e.id==="weapon:starOrbit")??rows.find(e=>e.kind==="武器")!;
  expect(weapon.art?.kind).toBe("weapon");
  const base=rows.find(e=>e.id===weapon.related?.[0])!;
  expect(base.related).toContain(weapon.id);
  expect(base.tags).toHaveLength(2);
  expect(campaignAtlasMatches({id:"secret",name:"标记",kind:"卡牌",description:"未发现说明"},"说明","卡牌",false)).toBe(false);
  expect(campaignAtlasMatches({id:"secret",name:"标记",kind:"卡牌",description:"未发现说明"},"标记","卡牌",false)).toBe(true);
  const map=rows.find(e=>e.id==="map:forest")!;
  expect(map.related).toContain("mechanic:forest");
  expect(rows.find(e=>e.id==="enemy:witch")?.related).toContain(map.id);
});

it("applies optional exact chapter art without replacing the undiscovered or fallback policy",()=>{
  const crop={x:0,y:0,width:384,height:256,imageWidth:1536,imageHeight:256};
  const rows=campaignAtlasEntries(undefined,key=>"legacy:"+key,{
    enemy:id=>id==="narlie"?{path:"v04-twins/narlie.webp",crop}:undefined,
    skill:(hero,slot)=>hero==="forest-luna"&&slot===0?{path:"v04-library/prism.svg"}:undefined,
    resolve:path=>"/RogueLab/chapters/assets/"+path,
  });
  expect(rows.find(e=>e.id==="enemy:narlie")).toMatchObject({image:"/RogueLab/chapters/assets/v04-twins/narlie.webp",crop});
  expect(rows.find(e=>e.id==="skill:forest-luna:0")?.image).toBe("/RogueLab/chapters/assets/v04-library/prism.svg");
  expect(rows.find(e=>e.id==="enemy:witch")?.image).toBe("legacy:forest.enemy.witch");
});
