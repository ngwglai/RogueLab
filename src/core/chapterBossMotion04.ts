import type {Enemy,Run,Vec} from "./types";
export const BOSS_MOTION_BASE_04={
 witch:"forest.enemy.witch",flora:"forest.enemy.flora",warden:"forest.enemy.warden",wolfKing:"forest.enemy.wolfKing",titan:"cavern.enemy.titan",
 mimi:"garden.enemy.mimi",pudding:"garden.enemy.pudding",nicole:"garden.enemy.nicole",aili:"garden.enemy.aili",
 eina:"castle.enemy.eina",shion:"castle.enemy.shion",mia:"castle.enemy.mia",
} as const;
export type BossMotionRole04=keyof typeof BOSS_MOTION_BASE_04;
export function bossMotionRole04(x:string):x is BossMotionRole04{return Object.hasOwn(BOSS_MOTION_BASE_04,x);}
export type BossMotionStage04="arrive"|"prepare"|"release"|"defeat";
type Receipt={role:BossMotionRole04;owner:number;stage:Exclude<BossMotionStage04,"prepare">;at:number;
 p:Vec;radius:number;directionX?:number};
const scopes=new WeakMap<Run,Map<number,Receipt>>();
const valid=(s:Run)=>s.chapterTerrain04==="chapter-terrain-04-v1";
export function noteBossMotion04(s:Run,e:Enemy,stage:Receipt["stage"],directionX?:number){
 if(!valid(s)||!bossMotionRole04(e.kind)||!Number.isFinite(s.time)||!Number.isFinite(e.x)||!Number.isFinite(e.y)||
    (stage==="defeat"?e.hp>0:e.hp<=0))return;
 const scope=scopes.get(s)??new Map<number,Receipt>();if(!scopes.has(s))scopes.set(s,scope);
 const prev=scope.get(e.id);
 if(prev?.role===e.kind&&prev.stage===stage&&
    (stage==="defeat"||s.time-prev.at<.04))return;
 if(!scope.has(e.id)&&scope.size>=48){const id=scope.keys().next().value;if(id!==undefined)scope.delete(id);}
 scope.set(e.id,{role:e.kind,owner:e.id,stage,at:s.time,p:{x:e.x,y:e.y},radius:e.r,directionX});
}
const ages={arrive:.62,release:.28,defeat:.89} as const;
function fresh(s:Run,r:Receipt|undefined){
 if(r&&s.time>=r.at&&s.time-r.at<ages[r.stage])return r;
}
export function bossMotionFor04(s:Run,e:Enemy):{stage:Exclude<BossMotionStage04,"defeat">;directionX?:number;at?:number}|undefined{
 if(!valid(s)||e.hp<=0||!bossMotionRole04(e.kind))return;
 const r=fresh(s,scopes.get(s)?.get(e.id));
 if(r?.role===e.kind&&r.stage==="release")return {...r,stage:"release"};
 const b=e.gardenBoss,late=e.castleLate;
 if(b?.kind==="pudding"&&b.move==="vacuum"&&b.stage==="active"&&b.timer>0)return {stage:"release",directionX:b.dir.x};
 if(e.kind==="wolfKing"&&e.dashPattern&&e.dashPattern.wait<=0&&e.dashPattern.time>0)
  return {stage:"release",directionX:e.dashPattern.dx};
 if(e.kind==="titan"&&e.cavernBoss?.mode==="strike"&&e.cavernBoss.skill==="charge")
  return {stage:"release",directionX:e.cavernBoss.locked.x};
 if(b&&b.timer>0&&(b.kind==="mimi"?b.move==="roll":b.move==="vacuum"&&b.stage==="tell"))return {stage:"prepare",directionX:b.dir.x};
 if(e.kind==="nicole"&&e.gardenNicole){
   let pending:typeof e.gardenNicole.boxes[number]|undefined;
   for(const box of e.gardenNicole.boxes)if(box.armed&&box.hp>0&&box.fuse>0&&box.fuse<=.46&&(!pending||box.fuse<pending.fuse))pending=box;
   if(pending)return {stage:"prepare",directionX:pending.p.x-e.x};
 }
 const puppet=e.gardenAili;
 if(e.kind==="aili"&&puppet?.mode==="tell"&&puppet.clock>0&&puppet.turn%4===2&&
    (puppet.phase>=2||e.hp>=puppet.maxHp*.2)&&puppet.puppets.some(p=>p.hp>0&&!p.severed&&p.role!=="doctor"))
   return {stage:"prepare",directionX:puppet.aim.x-e.x};
 if(late?.kind==="mia"){
  const next=late.armed.find(x=>x.due>late.t&&!x.echo&&x.source===0&&x.form!=="ward"&&x.form!=="heal");if(next)return {stage:"prepare",directionX:next.dir.x};
 }
 const castle=e.castleBoss;
 if(castle?.kind==="eina"&&castle.aim&&castle.aim.due>castle.time&&castle.aim.strokes.length>0&&
    (castle.aim.kind==="splash"||castle.aim.kind==="stroke"||castle.aim.kind==="flood"))
   return {stage:"prepare",directionX:castle.aim.strokes[0].p.x-e.x};
 if(castle?.kind==="shion"&&castle.movement!=="rest"&&castle.tobBeat>0&&castle.tobBeat<.24&&castle.phaseLeft>castle.tobBeat&&
   (castle.notes.some(n=>n.left>0&&!n.hit)||castle.zones.some(z=>z.beat===castle.beat+1)||
    castle.staff&&castle.staff.left>0&&castle.staff.active.length>0))return {stage:"prepare"};
 if(e.kind==="titan"&&e.cavernBoss?.mode==="tell"&&e.cavernBoss.skill==="charge"&&e.cavernBoss.clock>0)return {stage:"prepare",directionX:e.cavernBoss.locked.x};
 if(e.kind==="wolfKing"&&e.dashPattern&&e.dashPattern.wait>0)return {stage:"prepare",directionX:e.dashPattern.dx};
 if(e.kind==="warden"){
   const slam=s.zones.find(z=>z.kind==="forestSlam"&&z.source===e.kind&&z.shape?.owner===e.id&&z.life>0&&z.delay>0);
   if(slam?.shape)return {stage:"prepare",directionX:Math.cos(slam.shape.angle)};
 }
 if(e.kind==="witch"){
   const shot=s.bullets.find(b=>b.enemy&&b.source==="witch"&&b.life>0&&b.motion?.owner===e.id&&b.motion.wait>0&&b.forestFlight?.points.length===1);
   if(shot)return {stage:"prepare",directionX:shot.vx};
 }
 if(r?.role===e.kind&&r.stage==="arrive")return {...r,stage:"arrive"};
}
/** For separately authored defeat sprites only. Never resurrect or retain a gameplay entity. */
export function* bossMotionRetirees04(s:Run){
 if(!valid(s))return;
 for(const value of scopes.get(s)?.values()??[])if(value.stage==="defeat"&&fresh(s,value))yield value;
}
