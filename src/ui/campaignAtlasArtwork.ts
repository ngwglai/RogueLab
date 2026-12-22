import {glyph} from "./chapterProgressArt";
import {forestWeaponIcon} from "./forestWeaponIcons";
import {FOREST_CARDS} from "../data/cards/starlight";
import type {CampaignAtlasEntry} from "./campaignAtlas";

export type CampaignProgressionArt=(id:string,kind:"card"|"weapon"|"forge")=>
  {svg:string;mapped:boolean;frame?:string;accent?:string};

/** Optional shared catalogue artwork. Missing mappings never stand in for a named illustration. */
export function campaignAtlasArtwork(doc:Document,entry:CampaignAtlasEntry,resolve?:CampaignProgressionArt){
  if(!entry.art||entry.image)return;
  const {id,kind}=entry.art, mapped=resolve?.(id,kind);
  const base=FOREST_CARDS.get(id);
  const svg=mapped?.mapped?mapped.svg:kind==="weapon"&&base?.universal?forestWeaponIcon(base.universal):
    kind==="forge"&&base?.category==="forge"?glyph(id,"card"):"";
  if(!svg)return;
  const frame=doc.createElement("div");
  frame.className="campaign-atlas-emblem";
  frame.dataset.artKind=kind;
  frame.innerHTML=svg;
  return frame;
}
