import {visualEvents04} from "../core/chapterVisualEvents04";
import {bossMotionFor04,bossMotionRetirees04,bossMotionRole04,BOSS_MOTION_BASE_04} from "../core/chapterBossMotion04";
import {BOSS_POSE_APPROVED_04,bossPoseId04,v04BossPoseAssets} from "../data/v04BossPoseAssets";
import type {Enemy,Run} from "../core/types";
const ORIGINAL = {
  warden:"forest.enemy.warden",wolfKing:"forest.enemy.wolfKing",titan:"cavern.enemy.titan",witch:"forest.enemy.witch",flora:"forest.enemy.flora",alice:"cavern.enemy.alice",
  crystalQueen:"cavern.enemy.crystalQueen",mimi:"garden.enemy.mimi",pudding:"garden.enemy.pudding",
  aili:"garden.enemy.aili",nicole:"garden.enemy.nicole",eina:"castle.enemy.eina",shion:"castle.enemy.shion",mia:"castle.enemy.mia",selena:"castle.enemy.selena"
} as const;
type OriginalBoss=keyof typeof ORIGINAL;
const ordinary=["archer","seer","shaman","guard","bomber","butterfly","fairy","crab","splitter","ghost","mirror","protector","hexer","summoner"] as const;
const ordinaryMaps:Readonly<Record<string,readonly string[]>>={
 forest:["archer","seer","shaman","guard","bomber","butterfly","fairy"],
 castle:["archer","ghost","mirror","protector","hexer"],garden:["bomber","fairy","splitter","mimic","hexer","summoner"],cavern:["crab","splitter","ghost","mirror","protector"],
};
const stageArt={
 "cavern.enemy.alice.broken":"alice-broken",
 "cavern.enemy.crystalQueen.kaleidoscope":"queen-kaleidoscope",
 "castle.enemy.selena.pursuit":"selena-pursuit",
 "castle.enemy.selena.finale":"selena-finale",
} as const;
const keys=Object.keys(ORIGINAL) as OriginalBoss[];
export const V04_BOSS_VISUALS={...v04BossPoseAssets,...Object.fromEntries<string>([...Object.entries(stageArt).map(([id,file])=>[id+".v04-neutral","v04-bosses/"+file+".webp"] as const),...keys.map(role=>[ORIGINAL[role]+".v04-neutral","v04-bosses/"+role+".webp"] as const),...ordinary.map(role=>["enemy."+role+".v04-neutral","v04-bosses/"+role+".webp"] as const),["enemy.mimicDormant.v04-neutral","v04-bosses/mimic-sleep.webp"],["enemy.mimic.v04-neutral","v04-bosses/mimic-awake.webp"]])};
export const v04BossArtEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_BOSS_ART==="1";

export function appendV04BossKeys(target:Set<string>,map:string|undefined){
 for(const row of BOSS_POSE_APPROVED_04){
  const base=BOSS_MOTION_BASE_04[row.role];
  if(target.has(base)||(map==="forest"&&base.startsWith("forest.")))target.add(bossPoseId04(row.role,row.stage));
 }
 if(map==="garden")target.add("enemy.mimicDormant.v04-neutral");
 if(map)for(const role of ordinaryMaps[map]??[])target.add("enemy."+role+".v04-neutral");
 for(const k of Object.keys(stageArt))if(target.has(k))target.add(k+".v04-neutral");
 for(const role of keys){
  const original=ORIGINAL[role];
  if(target.has(original)||(map==="forest"&&original.startsWith("forest.")))target.add(original+".v04-neutral");
 }
}
/** Accept only the actual selected art family, never a donor with the same role name in a wrong context. */
export function v04BossNeutral(
 active:Pick<Run,"chapterTerrain04">,
 e:Pick<Enemy,"kind"|"hp"|"cavernBoss"|"cavernQueen"|"gardenBoss"|"castleLate">,
 selectedBaseId:string|undefined,enabled:boolean,textureAvailable:(id:string)=>boolean
):{id:string;floating:boolean}|undefined{
 if(!enabled||!active.chapterTerrain04||e.hp<=0||!Object.hasOwn(ORIGINAL,e.kind))return;
 const role=e.kind as OriginalBoss, original=ORIGINAL[role];
 const stage=role==="alice"&&e.cavernBoss?.shield?.broken?"broken":
   role==="crystalQueen"&&e.cavernQueen?.phase===1?"kaleidoscope":
   role==="selena"&&e.castleLate?.kind==="selena"?
     (e.castleLate.finale==="chant"?"finale":e.castleLate.phase===2?"pursuit":undefined):undefined;
 const source=stage?original+"."+stage:original;
 if(selectedBaseId!==source)return;
 const id=source+".v04-neutral";
 if(!textureAvailable(id))return;
 return {id,floating:role==="witch"||role==="flora"||role==="crystalQueen"};
}

/** Read-only ordinary-enemy presentation, not reused for any live special variant. */
export function v04OrdinaryEnemy(s:Pick<Run,"chapterTerrain04"|"environment">,e:Pick<Enemy,"kind"|"hp"|"behavior">,
 enabled:boolean,available:(id:string)=>boolean){
 const map=s.environment?.mapId;
 if(!enabled||!s.chapterTerrain04||e.hp<=0||!map||!ordinaryMaps[map]?.includes(e.kind))return;
 const kind=e.kind==="mimic"&&!e.behavior?.awakened?"mimicDormant":e.kind;
 const id="enemy."+kind+".v04-neutral";
 if(available(id))return {id,floating:e.kind==="seer"||e.kind==="archer"||e.kind==="butterfly"||e.kind==="fairy"||e.kind==="ghost"||e.kind==="mirror"};
}

/** Renderer seam, independent of hitbox and actual artist admission list. */
export function v04BossAction(s:Run,e:Enemy,selectedBaseId:string|undefined,enabled:boolean,
 available:(id:string)=>boolean){
 if(!enabled||!bossMotionRole04(e.kind)||selectedBaseId!==BOSS_MOTION_BASE_04[e.kind])return;
 const pose=bossMotionFor04(s,e);
 if(!pose)return;
 const id=bossPoseId04(e.kind,pose.stage);
 if(available(id))return {id,stage:pose.stage,flip:pose.directionX!==undefined&&pose.directionX<0,
  floating:e.kind==="witch"||e.kind==="flora"};
}
export function* v04BossRetirees(s:Run,enabled:boolean,available:(id:string)=>boolean){
 if(!enabled)return;
 for(const r of bossMotionRetirees04(s)){
  const id=bossPoseId04(r.role,"defeat");if(!available(id))continue;
  const receipt=visualEvents04(s).find(x=>x.kind==="defeat"&&x.id===r.owner&&x.source===r.role);
  if(!receipt)continue;
  yield {...r,id,alpha:Math.max(0,receipt.left/receipt.duration),floating:r.role==="witch"||r.role==="flora"};
 }
}
