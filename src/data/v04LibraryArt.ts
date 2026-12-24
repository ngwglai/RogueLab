import {completeChapterEdition} from "../core/chapterEdition";
import {figure05} from "../data/art05";
import type { EnemyId } from "../core/types";
import type {ChapterHero} from "../core/chapterRules";

const bosses = {
 mimic:"v04-bosses/mimic-awake.webp",hexer:"v04-bosses/hexer.webp",summoner:"v04-bosses/summoner.webp",
 splitter:"v04-bosses/splitter.webp",ghost:"v04-bosses/ghost.webp",mirror:"v04-bosses/mirror.webp",protector:"v04-bosses/protector.webp",
 bomber:"v04-bosses/bomber.webp",butterfly:"v04-bosses/butterfly.webp",fairy:"v04-bosses/fairy.webp",crab:"v04-bosses/crab.webp",
 archer:"v04-bosses/archer.webp",seer:"v04-bosses/seer.webp",shaman:"v04-bosses/shaman.webp",guard:"v04-bosses/guard.webp",
 warden:"v04-bosses/warden.webp",wolfKing:"v04-bosses/wolfKing.webp",titan:"v04-bosses/titan.webp",
 witch:"v04-bosses/witch.webp",flora:"v04-bosses/flora.webp",
 alice:"v04-bosses/alice.webp",crystalQueen:"v04-bosses/crystalQueen.webp",
 mimi:"v04-bosses/mimi.webp",pudding:"v04-bosses/pudding.webp",
 aili:"v04-bosses/aili.webp",nicole:"v04-bosses/nicole.webp",
 eina:"v04-bosses/eina.webp",shion:"v04-bosses/shion.webp",
 mia:"v04-bosses/mia.webp",selena:"v04-bosses/selena.webp",
 narlie:"v04-twins/narlie.webp",noya:"v04-twins/noya.webp",
} as const;
const skills={"forest-luna:0":"v04-library/prism.svg","forest-meilu:0":"v04-library/ward.svg",
 "forest-meilu:1":"v04-library/bloom.svg"} as const;
export type V04LibraryImage = {
 /** Relative to assets/. Caller's existing canonical URL resolver prepends assets once. */
 path:string;
 /** Optional atlas source crop, in exported natural pixels. Render crop or use old static thumbnail. */
 crop?: {x:number;y:number;width:number;height:number;imageWidth:number;imageHeight:number};
};
export const v04LibraryIconsEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_LIBRARY_ART==="1";

export function v04LibraryBossImage(
 id:EnemyId,
 ordinaryBossImages=import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_BOSS_ART==="1",
 twinImages=import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_TWIN_ART==="1",
):V04LibraryImage|undefined {
 if(!Object.hasOwn(bosses,id))return;
 const path=bosses[id as keyof typeof bosses];
 if(id==="narlie"||id==="noya")
  return twinImages ? {path,crop:{x:0,y:0,width:384,height:256,imageWidth:1536,imageHeight:256}} : undefined;
 if(completeChapterEdition()&&!figure05(id))return;
 return ordinaryBossImages?{path:figure05(id)??path}:undefined;
}
export function v04LibrarySkillImage(hero:ChapterHero,slot:0|1|2,enabled=v04LibraryIconsEnabled()):V04LibraryImage|undefined{
 if(completeChapterEdition())return {path:"v05/skill-"+hero+"-"+slot+".webp"};
 const k=hero+":"+slot;
 return enabled&&Object.hasOwn(skills,k)?{path:skills[k as keyof typeof skills]}:undefined;
}

const portraitRoles=new Set<string>(["ranger","warrior","forest-meilu","forest-luna","forest-feiye"]);
/** Full-height UI-only art; never an atlas or a player sprite. */
export function v04ChapterHeroPortrait(
 hero:ChapterHero,
 enabled=import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_PORTRAIT_ART==="1",
):V04LibraryImage|undefined{
 return enabled&&portraitRoles.has(hero)?{path:figure05(hero)??"v04-portraits/"+hero+".webp"}:undefined;
}
