import type { Run } from "../core/types";
export const V04_PLAYER_ROLES=["ranger","warrior","forest-luna","forest-meilu","forest-feiye"] as const;
export const v04PlayerArtEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_CHARACTER_ART==="1";
export function v04PlayerArtId(role:string):string|undefined {
  return (V04_PLAYER_ROLES as readonly string[]).includes(role)?"forest.player."+role+".v04-motion":undefined;
}
export const V04_PLAYER_VISUALS=Object.fromEntries(V04_PLAYER_ROLES.map(role=>[v04PlayerArtId(role)!,"v04-players/"+role+".webp"]));
export function neutralV04PlayerArt(
 s:Pick<Run,"chapterTerrain04"|"phase"|"character">, action:string,
 phase:string,visualGroup:boolean, textureAvailable:(id:string)=>boolean
):string|undefined{
 // Only replace the pose for which a real new drawing exists. Do not fake run/cast
 // with sideways translation or override any authored hit/death/dash/ability frames.
 if(!visualGroup||!s.chapterTerrain04||s.phase!=="playing"||action!=="idle"||phase)return;
 const key=v04PlayerArtId(s.character);
 return key&&textureAvailable(key)?key:undefined;
}

export function v04PlayerSheet(id:string) {
 if(!Object.hasOwn(V04_PLAYER_VISUALS,id))return undefined;
 return {frameWidth:384,frameHeight:256,frames:7};
}

/** Guard-open for Meilu represents real ward opening, not her unrelated damaging ring or bloom. */
export function liveV04PlayerFrame(
 s:Pick<Run,"chapterTerrain04"|"phase"|"character">&Partial<Pick<Run,"time">>, action:string,
 phase:string,visualGroup:boolean,textureAvailable:(id:string)=>boolean,realWardOpening:boolean,
):{id:string;frame:number}|undefined {
 if(!visualGroup||!s.chapterTerrain04)return;
 const defeated=action==="defeat"&&(s.phase==="dying"||s.phase==="dead"||s.phase==="revive");
 if(!defeated&&(s.phase!=="playing"||action==="defeat"||action==="revive"))return;
 const id=v04PlayerArtId(s.character);
 if(!id||!textureAvailable(id))return;
 if(defeated)return {id,frame:5};
 if(action==="hurt")return {id,frame:3};
 if(action==="dash")return {id,frame:4};
 if(s.character==="forest-meilu"&&realWardOpening)return {id,frame:2};
 if(phase==="prepare")return {id,frame:1};
 if(phase==="release"&&s.character!=="forest-meilu"&&v04PlayerSheet(id)!.frames>=3)return {id,frame:2};
 if(!phase&&action==="idle"){
  const offset=V04_PLAYER_ROLES.findIndex(role=>role===s.character)*.37;
  const blinkAt=(s.time??0)+offset;
  return {id,frame:s.time!==undefined&&blinkAt>2.1&&blinkAt%3.74>=3.63?6:0};
 }
}
