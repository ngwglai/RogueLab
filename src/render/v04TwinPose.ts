import type {Bullet,Enemy,Zone} from "../core/types";

export type V04TwinKind="narlie"|"noya";
export type V04TwinTell="shot"|"bind"|"protect"|"phantom"|"lance"|"sweep"|"leap"|"swap"|"beam"|"cross";
export type V04TwinStage="idle"|"prepare"|"release"|"hurt";
export type V04TwinPose={stage:V04TwinStage;flip:boolean;move?:V04TwinTell;source?: "owner-bullet"|"owner-zone"|"active-beam"|"executed"};
export type TwinExecutedTransition={
 /** Optional producer from the actual 04 attack execution, never tell timeout alone. */
  owner:number;kind:V04TwinTell;remaining:number;directionX:number;
};
const kindFor=(char:V04TwinKind,move:V04TwinTell)=> move==="swap"||move==="beam"||move==="cross"
  ||(char==="narlie"?move==="shot"||move==="bind"||move==="protect"||move==="phantom":
          move==="lance"||move==="sweep"||move==="leap");

export function v04TwinPose(
  role:V04TwinKind,
  e:Pick<Enemy,"id"|"kind"|"hp"|"hit"|"cavernTwin">,
  evidence:{
   branch04:boolean;
   fallbackFlip:boolean;
   sourceBullet?:Pick<Bullet,"source"|"kind"|"enemy"|"motion"|"vx"|"life">;
   sourceZone?:Pick<Zone,"enemy"|"source"|"kind"|"shape"|"life"|"delay">;
   executed?:TwinExecutedTransition;
  },
):V04TwinPose|undefined {
  const b=e.cavernTwin;
  if(!evidence.branch04||e.kind!==role||e.hp<=0||!b)return;
  const old={flip:evidence.fallbackFlip};
  if(e.hit>0)return {stage:"hurt",...old};
  const act=evidence.executed;
  if(act?.owner===e.id&&act.remaining>0&&kindFor(role,act.kind))return {stage:"release",move:act.kind,flip:act.directionX<0,source:"executed"};
  if(b.tell&&b.tell.seconds>0&&kindFor(role,b.tell.kind))return {stage:"prepare",move:b.tell.kind,flip:b.tell.direction.x<0};
  if(b.beam!==undefined&&b.beam>0)return {stage:"release",move:"beam",source:"active-beam",...old};
  const q=evidence.sourceBullet;
  if(role==="narlie"&&q?.enemy&&q.source==="narlie"&&q.motion?.owner===e.id&&q.life>=2.67&&q.life<=2.8)
   return {stage:"release",move:"shot",source:"owner-bullet",flip:q.vx<0};
  const z=evidence.sourceZone;
  if(role==="narlie"&&z?.enemy&&z.kind==="cavernPhantomSpear"&&z.source==="narlie"
    &&z.shape?.owner===e.id&&z.delay<=0&&z.life>0)
    return {stage:"release",move:"phantom",source:"owner-zone",flip:Math.cos(z.shape.angle)<0};
  return {stage:"idle",...old};
}

export const V04_TWIN_ART_IDS = ["cavern.enemy.narlie.v04","cavern.enemy.noya.v04"] as const;
export const V04_TWIN_SHEETS = {
  [V04_TWIN_ART_IDS[0]]: {frameWidth:384,frameHeight:256,frames:4},
  [V04_TWIN_ART_IDS[1]]: {frameWidth:384,frameHeight:256,frames:4},
} satisfies Record<string,{frameWidth:number;frameHeight:number;frames:number}>;
export const v04TwinArtEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_TWIN_ART==="1";

/** Attack visuals (including recover) dip out based on confirmed event age. They never call the game sim. */
export function v04TwinFrame(role:V04TwinKind,pose:V04TwinPose,executedAge:number):number {
  if(role==="noya"){
    if(pose.stage==="prepare"&&pose.move==="lance")return 1;
    // Do not use lance-exclusive art for sweep/leap/duo.
    if(pose.stage!=="release"||pose.move!=="lance"||pose.source!=="executed"||
       !Number.isFinite(executedAge)||executedAge<0||executedAge>=.36)return 0;
    return executedAge<.15 ? 2 : 3;
  }
  if(pose.stage==="prepare")return 1;
  if(pose.stage!=="release")return 0;
  if(pose.source==="active-beam")return 2;
  if(!Number.isFinite(executedAge)||executedAge<0||executedAge>=.36)return 0;
  return executedAge<.15?2:3;
}
