import type { Run, SkillId, Vec, WeaponId } from "./types";
import { CHARACTERS } from "../data/characters";
import { GROWTH_RULES } from "../data/growth";
import { SKILLS } from "../data/skills";
import { WEAPONS } from "../data/weapons";
import type { MoonArena } from "./castleMoonRings";

export type CopyGear={id:WeaponId;rank:number};
export type MiaImprint={character:string;signature?:CopyGear;universals:CopyGear[];buttons: SkillId[]};
/** Capture the equipped record, not the catalog/unlocks, damage, cooldown curves, or card state. */
export function captureMia(s:Pick<Run,"character"|"player">):MiaImprint{
 const signature=CHARACTERS.find(x=>x.id===s.character)?.weapon;
 const rank=(id:WeaponId)=>{ const x=s.player.weapons[id];return typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<=GROWTH_RULES.weaponMax?x:0;};
 const own=signature&&rank(signature)?{id:signature,rank:rank(signature)}:undefined;
 const universals=(Object.keys(WEAPONS) as WeaponId[]).filter(x=>x!==signature&&rank(x)).slice(0,5).map(id=>({id,rank:rank(id)}));
 return {character:s.character,...(own?{signature:own}:{}),universals,buttons:s.player.skills.filter(k=>Object.hasOwn(SKILLS,k))};
}
export type MiaForm="arrow"|"arc"|"ember"|"orbit"|"summon"|"beam"|"frost"|"lightning"|"ward"|"heal";
type PropRole="mirror"|"signature"|"skill";
type Prop={id:number;p:Vec;hp:number;role:PropRole;cool:number};
export type MiaAttack={form:MiaForm;p:Vec;dir:Vec;due:number;factor:number;source:number;echo:boolean};
export type MiaState={kind:"mia";owner:number;imprint:MiaImprint;t:number;next:number;phase:0|1;cursor:number;cool:number;
 shield:number;last?:MiaAttack;switch?:{id:number;due:number};props:Prop[];armed:MiaAttack[]};
export type MiaFx={type:"attack";a:MiaAttack}|{type:"heal";value:number}|{type:"swap";p:Vec}|{type:"pursue";p:Vec;speed:number};
export const newMia=(owner:number,imprint:MiaImprint):MiaState=>({kind:"mia",owner,imprint,t:0,next:1,phase:0,
 cursor:0,cool:.68,shield:0,props:[],armed:[]});
const dist=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.y-b.y);
const dir=(p:Vec,q:Vec)=>{const d=dist(p,q)||1;return {x:(q.x-p.x)/d,y:(q.y-p.y)/d};};
const gearForms:Record<WeaponId,MiaForm>={bow:"arrow",blade:"arc",ember:"ember",orbit:"orbit",drone:"summon"};
const skillForms:Record<SkillId,MiaForm>={fire:"ember",ice:"frost",lance:"beam",ward:"ward",bloom:"heal",storm:"lightning"};
const add=(p:Vec,d:Vec,n:number)=>({x:p.x+d.x*n,y:p.y+d.y*n});
const canFit=(p:Vec,a:MoonArena,r=31)=>p.x>r&&p.y>r&&p.x<a.width-r&&p.y<a.height-r&&a.solids.every(q=>dist(p,q)>q.r+r+4);
function place(s:MiaState,role:PropRole,origin:Vec,a:MoonArena,r:number){
 for(let i=0;i<12;i++){
  const t=(s.next*3+i*5)*Math.PI/6;
  const p=add(origin,{x:Math.cos(t),y:Math.sin(t)},r);
  if(canFit(p,a)&&dist(p,a.player)>74&&s.props.every(x=>dist(p,x.p)>78)){
   s.props.push({id:s.next++,p,hp:role==="mirror"?135:440,role,cool:1.3});return;
  }
 }
}
function arm(s:MiaState,form:MiaForm,p:Vec,a:MoonArena,rank:number,source=0,echo=false){
 if(s.armed.length>=12)return;
 s.armed.push({form,p:{x:p.x,y:p.y},dir:dir(p,a.player),due:s.t+(form==="beam"||form==="lightning"?.75:.42),
  factor:echo?.54:1+.11*(Math.max(1,rank)-1),source,echo});
}
export function damageMiaProp(s:MiaState,id:number,damage:number){
 const p=s.props.find(x=>x.id===id);
 if(!p||!Number.isFinite(damage)||damage<=0)return;
 p.hp-=damage;
 if(p.hp>0)return;
 s.props=s.props.filter(x=>x!==p);
 if(s.switch?.id===id)delete s.switch;
 s.armed=s.armed.filter(x=>x.source!==id);
}
/** World bullet adapter: called only for the previous→new sweep of a real owned outbound projectile. */
export function crossingMiaMirror(s:MiaState,from:Vec,to:Vec,visited:boolean){
 if(visited)return undefined;
 const dx=to.x-from.x,dy=to.y-from.y,l=dx*dx+dy*dy;
 if(l<=1e-9)return;
 return s.props.flatMap(p=>{
  if(p.role!=="mirror"||p.hp<=0||dist(from,p.p)<=19)return [];
  const x=from.x-p.p.x,y=from.y-p.p.y,b=x*dx+y*dy, disc=b*b-l*(x*x+y*y-361);
  if(disc<0)return [];
  const u=(-b-Math.sqrt(disc))/l;
  return u>=0&&u<=1?[{p,t:u}]:[];
 }).sort((a,b)=>a.t-b.t||a.p.id-b.p.id)[0]?.p;
}
export function stepMia(s:MiaState,hp:number,maxHp:number,origin:Vec,a:MoonArena,dt:number):MiaFx[]{
 const out:MiaFx[]=[];
 if(hp<=0){s.props=[];s.armed=[];delete s.switch;return out;}
 s.t+=dt;s.cool-=dt;s.shield=Math.max(0,s.shield-dt*24);
 if(s.phase===0&&hp<maxHp*.5){s.phase=1;place(s,"signature",origin,a,132);place(s,"skill",origin,a,151);}
 if(s.switch&&s.switch.due<=s.t){
  const mirror=s.props.find(x=>x.id===s.switch?.id&&x.role==="mirror");
  if(mirror&&canFit(mirror.p,a)&&dist(mirror.p,a.player)>58){
   const p=mirror.p;mirror.p={x:origin.x,y:origin.y};out.push({type:"swap",p});
   if(s.last&&s.armed.length<12)s.armed.push({...s.last,p:{x:origin.x,y:origin.y},due:s.t+.48,factor:s.last.factor*.52,echo:true});
  }
  delete s.switch;
 }
 const signature=s.imprint.signature;
 const range=signature?.id==="blade"?104:320;
 if(dist(origin,a.player)>range+35)out.push({type:"pursue",p:a.player,speed:signature?.id==="blade"?98:62});
 if(s.cool<=0){
  const gear=s.imprint.universals, skills=s.imprint.buttons;
  const k=s.cursor++;
  if(k%4===2&&gear.length){const w=gear[Math.floor(k/4)%gear.length];arm(s,gearForms[w.id],origin,a,w.rank);}
  else if(k%4===3&&skills.length)arm(s,skillForms[skills[Math.floor(k/4)%skills.length]],origin,a,1);
  else if(signature)arm(s,gearForms[signature.id],origin,a,signature.rank);
  if(k%3===0&&s.props.filter(x=>x.role==="mirror").length<3)place(s,"mirror",origin,a,215);
  if(k%5===4){
   const mirror=s.props.find(x=>x.role==="mirror");
   if(mirror)s.switch={id:mirror.id,due:s.t+.8};
  }
  s.cool+=1.12;
 }
 for(const p of s.props){
  if(p.role==="mirror")continue;
  p.cool-=dt;if(p.cool>0)continue;
  if(p.role==="signature"&&signature)arm(s,gearForms[signature.id],p.p,a,signature.rank,p.id,true);
  if(p.role==="skill"&&s.imprint.buttons.length)arm(s,skillForms[s.imprint.buttons[s.cursor%s.imprint.buttons.length]],p.p,a,1,p.id,true);
  p.cool+=2.25;
 }
 const due=s.armed.filter(x=>x.due<=s.t);s.armed=s.armed.filter(x=>x.due>s.t);
 for(const x of due){
  if(x.form==="ward"){if(!x.source&&!x.echo)s.shield=Math.min(145,s.shield+105);continue;}
  if(x.form==="heal"){if(!x.source&&!x.echo)out.push({type:"heal",value:maxHp*.033});continue;}
  out.push({type:"attack",a:x});if(!x.echo&&!x.source)s.last=x;
  // Melee and summon are geometry-local, not classified as projectile crossings.
  if(!x.echo&&(x.form==="arc"||x.form==="summon"))for(const m of s.props){
   if(m.role!=="mirror"||dist(x.p,m.p)>(x.form==="arc"?160:290)||s.armed.length>=12)continue;
   s.armed.push({...x,p:{...m.p},dir:dir(m.p,a.player),due:s.t+.34,factor:x.factor*.46,source:m.id,echo:true});
  }
 }
 return out;
}
