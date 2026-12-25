import {figure05} from "../data/art05";
import {v04ChapterHeroPortrait} from "../data/v04LibraryArt";
import { chapterAvailable,chapterBest,type ChapterProgress } from "../core/chapterProgress";
import { PRIVATE_CHAPTER_HEROES,isChapterHero,recurringCapForStop,type ChapterHero,type ChapterId,type ChapterRoundMode } from "../core/chapterRules";
import { FOREST_CHARACTERS } from "../data/characters";
import { EXPERIMENTAL_VISUALS,VISUALS,CAVERN_QA_VISUALS,GARDEN_QA_VISUALS,CASTLE_QA_VISUALS } from "../data/visuals";
import type { Mode } from "../core/types";
import { resourceUrl } from "../services/resourceUrl";
import { campaignAtlasEntries,type CampaignAtlasMedia } from "./campaignAtlasData";
import { campaignAtlasArtwork,type CampaignProgressionArt } from "./campaignAtlasArtwork";
import { makeCampaignAtlas } from "./campaignAtlas";
import { mountCampaignDetails,type CampaignRecordView } from "./campaignDetails";
import { mountCampaignNavigation, type CampaignPage } from "./campaignNavigation";

const assets={...VISUALS,...EXPERIMENTAL_VISUALS,...CAVERN_QA_VISUALS,...GARDEN_QA_VISUALS,...CASTLE_QA_VISUALS};
export function campaignImage(doc:Document,...ids:string[]){
  const path=ids.map(id=>{
    if(id.startsWith("forest.player.")){
      const sheet=figure05(id.slice(14),"-motion");if(sheet)return sheet;
    }
    const hero=id.startsWith("forest.portrait.")?id.slice("forest.portrait.".length):undefined;
    return (isChapterHero(hero)?v04ChapterHeroPortrait(hero)?.path:undefined)??assets[id];
  }).find(Boolean);
  // Inline and CSS consumers use the document's /chapters/ directory, not the JS chunk's assets/ directory.
  return path?new URL(resourceUrl("assets/"+path),doc.baseURI).href:undefined;
}
type Menu = {
  camp:HTMLElement;onPage?:(page:CampaignPage)=>void;
  maps:HTMLElement; modes:HTMLElement; heroes:HTMLElement;
  start:HTMLButtonElement; resume:HTMLButtonElement; backup:HTMLButtonElement;
  talents:HTMLElement; settings:HTMLElement; homeRows?:readonly HTMLElement[];
  result?:HTMLElement; help?:HTMLElement; discovery?:(id:string)=>boolean; progressionArt?:CampaignProgressionArt; atlasMedia?:Omit<CampaignAtlasMedia,"resolve">;
};
type State={chapter:ChapterId;hero:ChapterHero;mode:Mode;roundMode?:ChapterRoundMode;progress?:ChapterProgress;records?:readonly CampaignRecordView[]};
export function mountChapterCampaignMenu(nodes:Menu){
  const doc=nodes.camp.ownerDocument;
  const group=(...items:(HTMLElement|undefined)[])=>{
    const frame=doc.createElement("div");frame.append(...items.filter((i):i is HTMLElement=>!!i));return frame;
  };
  const atlas=makeCampaignAtlas(doc,campaignAtlasEntries(undefined,(...ids)=>campaignImage(doc,...ids),nodes.atlasMedia?{...nodes.atlasMedia,resolve:path=>new URL(resourceUrl("assets/"+path),doc.baseURI).href}:undefined),nodes.discovery,entry=>campaignAtlasArtwork(doc,entry,nodes.progressionArt));
  let canChooseHero=false;
  let navigation:ReturnType<typeof mountCampaignNavigation>;
  const details=mountCampaignDetails(doc,(id,button)=>navigation.openAtlas(id,button),(...ids)=>campaignImage(doc,...ids));
  const roster=group();
  for(const id of PRIVATE_CHAPTER_HEROES){
    const button=doc.createElement("button");button.type="button";button.textContent=FOREST_CHARACTERS[id].name;
    const src=campaignImage(doc,"forest.portrait."+id);if(src){const img=doc.createElement("img");img.src=src;img.alt="";button.prepend(img);}
    button.onclick=()=>navigation.openAtlas("hero:"+id,button);roster.append(button);
  }
  const showcase=PRIVATE_CHAPTER_HEROES.flatMap(id=>{
    const src=campaignImage(doc,"forest.portrait."+id,"portrait."+id);
    return src?[{id,name:FOREST_CHARACTERS[id].name,src}]:[];
  });
  const saves=doc.createElement("section");
  saves.className="campaign-save-controls";saves.setAttribute("aria-label","存档操作");
  const saveHeading=doc.createElement("h2");saveHeading.textContent="备份存档";
  const saveInfo=doc.createElement("p");saveInfo.textContent="恢复由现有存档系统处理：确认后交换当前对局与备份。";
  saves.append(saveHeading,saveInfo,nodes.backup);
  navigation=mountCampaignNavigation(nodes.camp,{
    panels:{maps:group(nodes.maps,nodes.modes,details.maps),heroes:group(nodes.heroes,details.heroes,nodes.start),
      records:group(saves,details.records,nodes.result),talents:nodes.talents,settings:group(nodes.settings,nodes.help),atlas:atlas.root,roster},
    chooseHero:()=>canChooseHero,
    nativeContinue:nodes.resume,homeExtras:group(...(nodes.homeRows??[])),
    canContinue:()=>!nodes.resume.disabled,continueRun:()=>{},showcase,openAtlasEntry:atlas.open,
    onEnter(page){nodes.onPage?.(page);if(page==="atlas"){atlas.refresh();atlas.reveal();}if(page==="talents"||page==="settings"){
      const panel=page==="talents"?nodes.talents:nodes.settings;
      if(panel.tagName==="DETAILS")(panel as HTMLDetailsElement).open=true;
    }},
    onLeave(page){if(page==="atlas")atlas.stopPreview();},
  });
  function sync(s:State){
    const {chapter,hero,progress,mode,roundMode}=s;
    canChooseHero=!!progress&&chapterAvailable(progress,chapter,mode);
    details.sync({chapter,hero,mode,roundMode,available:canChooseHero,
      stars:progress?chapterBest(progress,chapter):0});
    details.syncRecords(s.records??(progress?.results??[]).slice().reverse().map(r=>{
      const wave=recurringCapForStop(r.chapter,r.supportedStop)??(r.supportedStop?25:undefined);
      return {...r,wave,status:r.supportedStop?"达到本局开放上限（不计星）":r.victory?"成功":"未通关"};
    }));
    navigation.sync();
  }
  return {...navigation,sync};
}
