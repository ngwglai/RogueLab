import {forestProjectile} from "../core/forestCombatState";
import { completeChapterEdition } from "../core/chapterEdition";
import { CHAPTER_ENCOUNTERS, PRIVATE_CHAPTERS, PRIVATE_CHAPTER_HEROES } from "../core/chapterRules";
import type { Enemy, Run } from "../core/types";
import { bossMotionFor04 } from "../core/chapterBossMotion04";

const cast = new Set<string>(PRIVATE_CHAPTER_HEROES);
const bosses = new Set<string>(PRIVATE_CHAPTERS.flatMap(map => CHAPTER_ENCOUNTERS[map].map(row => row.leader))
  .filter(id => id !== "narlie" && id !== "noya"));
export const illustrated05 = (id:string) => cast.has(id) || bosses.has(id);
export function figure05(id:string,kind:"" | "-face" | "-motion" | "-fall"=""){
  if(completeChapterEdition() && illustrated05(id))return "v05/"+id+kind+".webp";
}
export const motionKey05=(id:string)=>(cast.has(id)?"forest.player.":"enemy.")+id+".05";
export const sheets05 = Object.fromEntries([...cast,...bosses].map(id=>[motionKey05(id),"v05/"+id+"-motion.webp"]));
export const sheetFrames05=(id:string)=>id.startsWith("forest.player.")?7:3;
export const terrain05: Record<string,string> = Object.fromEntries([
  ...PRIVATE_CHAPTERS.map(map=>["map.v04.floor."+map,"v05/"+map+"-floor.webp"]),
  ...["garden.tea","garden.hedge","garden.fountain","cavern.pool","cavern.ridge","castle.pillar","forest.water","forest.grove","castle.wall-pier"]
    .map(id=>["map.v04.prop."+id,"v05/"+id+".webp"])
]);
export function selectArt05(keys:Set<string>,s:Run){
  if(!s.chapterTerrain04||!completeChapterEdition())return;
  if(cast.has(s.character))keys.add(motionKey05(s.character));
  // Endless rounds can draw from earlier chapters, including a different region's boss.
  for(const id of bosses)keys.add(motionKey05(id));
  for(const key of keys)if(key.includes(".v04-") && (key.startsWith("forest.player.") ||
    [...bosses].some(id=>key.includes(".enemy."+id+"."))))keys.delete(key);
}
export function bossPose05(s:Run,e:Enemy,ready:(id:string)=>boolean){
  if(!s.chapterTerrain04||!bosses.has(e.kind)||!completeChapterEdition())return;
  const id=motionKey05(e.kind);
  if(!ready(id))return;
  const cue=bossMotionFor04(s,e);
  const releasing=(e.kind==="wolfKing"&&s.zones.some(z=>z.forestOwner===e.id&&z.kind==="forestLoneRoar"&&z.life>0&&z.delay<.34))||
    (e.cavernQueen?.active??0)>0||cue?.stage==="release"||e.cavernBoss?.mode==="strike"||
    (e.castleLate?.kind==="selena"&&e.castleLate.finale==="chant");
  const frame=e.hp<=0?2:releasing?1:e.hit>0?2:0;
  return {id,frame,flip:(cue?.directionX??s.player.x-e.x)<0,
    floating:["witch","flora","crystalQueen"].includes(e.kind)};
}
const autoShots=new WeakMap<Run,{id:number;at:number}>();
function shooting(s:Run){
  if(!s.bullets?.length||(s.character!=="ranger"&&s.character!=="forest-feiye"))return false;
  let shot=autoShots.get(s);
  for(const b of s.bullets){
    if(b.enemy||b.life<=0)continue;
    const m=forestProjectile(b);
    if(!m||m.attackId<=(shot?.id??0)||(m.credit!=="lief:auto"&&m.credit!=="feiye:auto"))continue;
    shot={id:m.attackId,at:s.time};autoShots.set(s,shot);
  }
  return shot&&s.time-shot.at<.12;
}
export function heroPose05(s:Run,action:string,phase:string,ready:(id:string)=>boolean){
  const id=motionKey05(s.character);
  if(!s.chapterTerrain04||!completeChapterEdition()||!cast.has(s.character)||!ready(id))return;
  const firing=shooting(s);
  const frame=action==="hurt"||action==="defeat"?2:phase==="prepare"||phase==="bloom"?6:
    phase==="release"||action==="cast"?1:action==="dash"?3:firing?1:
    action==="run"?[3,4,5,4][Math.floor(s.time*11)%4]:0;
  return {id,frame};
}
