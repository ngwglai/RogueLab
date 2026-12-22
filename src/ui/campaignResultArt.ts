import {figure05} from "../data/art05";
import {v04ChapterHeroPortrait} from "../data/v04LibraryArt";
import {artUrl,EXPERIMENTAL_VISUALS} from "../data/visuals";
import {forestCharacter} from "../data/characters";
import {resourceUrl} from "../services/resourceUrl";
import type {ChapterResultDetails} from "./chapterResultDetails";
import "./campaignResultArt.css";

export type CampaignResultPose = "portrait"|"victory"|"defeat";
export type CampaignResultImage = {path:string;pose:Exclude<CampaignResultPose,"portrait">};
export type CampaignResultFigure = (hero:ChapterResultDetails["hero"],outcome:ChapterResultDetails["outcome"])=>CampaignResultImage|undefined;
export function approvedCampaignResultImage(hero:ChapterResultDetails["hero"],outcome:ChapterResultDetails["outcome"],
  enabled=!!v04ChapterHeroPortrait(hero)):CampaignResultImage|undefined{
  if(!enabled)return;
  if(outcome==="victory")return {path:"v04-portraits/result-victory/"+hero+".webp",pose:"victory"};
  if(outcome==="defeat")
    return {path:"v04-portraits/result-defeat/"+hero+".webp",pose:"defeat"};
}
export function createCampaignResultArt(doc:Document,data:Pick<ChapterResultDetails,"hero"|"outcome">,resolve?:CampaignResultFigure){
  const frame=doc.createElement("div");
  frame.className="cp-result-portrait campaign-result-art";
  const native=(resolve??approvedCampaignResultImage)(data.hero,data.outcome);
  const heroPortrait=v04ChapterHeroPortrait(data.hero);
  const key="forest.portrait."+data.hero;
  const source=(!resolve&&native?figure05(data.hero,native.pose==="defeat"?"-fall":""):undefined)??native?.path??heroPortrait?.path??EXPERIMENTAL_VISUALS[key];
  const src=source?resourceUrl("assets/"+source):artUrl(key)??artUrl("portrait."+data.hero);
  if(!src)return frame;
  frame.dataset.pose=native?.pose??"portrait";
  const image=doc.createElement("img");
  image.alt=forestCharacter(data.hero)?.name??"";
  image.src=new URL(src,doc.baseURI).href;
  image.decoding="async";image.loading="lazy";
  image.onerror=()=>image.remove();
  frame.append(image);return frame;
}
