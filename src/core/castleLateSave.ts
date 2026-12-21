import { CHARACTERS } from "../data/characters";
import { GROWTH_RULES } from "../data/growth";
import { SKILLS } from "../data/skills";
import { WEAPONS } from "../data/weapons";
import type { CopyGear, MiaAttack, MiaState } from "./castleMia";
import type { Selena } from "./castleSelena";
import type { Vec } from "./types";

const range=(x:number,a:number,b:number)=>Number.isFinite(x)&&x>=a&&x<=b;
const id=(x:number)=>Number.isSafeInteger(x)&&x>0&&x<1e9;
const point=(x:Vec,size:number)=>x&&range(x.x,0,size)&&range(x.y,0,size);
const dir=(x:Vec)=>x&&range(x.x,-1,1)&&range(x.y,-1,1)&&Math.hypot(x.x,x.y)<=1.000001;
const gear=(x:CopyGear)=>x&&Object.hasOwn(WEAPONS,x.id)&&Number.isInteger(x.rank)&&range(x.rank,1,GROWTH_RULES.weaponMax);
const unique=(a:number[])=>new Set(a).size===a.length;
export function validMia(s:MiaState,owner:number,size:number){
 const v=s?.imprint,h=CHARACTERS.find(x=>x.id===v?.character);
 if(s?.kind!=="mia"||s.owner!==owner||!id(owner)||!h||!range(s.t,0,1e8)||!range(s.cool,-.06,2)||
  !id(s.next)||![0,1].includes(s.phase)||!id(s.cursor+1)||!range(s.shield,0,145)||
  (v.signature!==undefined&&(!gear(v.signature)||v.signature.id!==h.weapon))||
  !Array.isArray(v.universals)||v.universals.length>5||!v.universals.every(gear)||
  v.universals.some(x=>x.id===h.weapon)||new Set(v.universals.map(x=>x.id)).size!==v.universals.length||
  !Array.isArray(v.buttons)||v.buttons.length>3||!v.buttons.every(x=>Object.hasOwn(SKILLS,x)))return false;
 if(!Array.isArray(s.props)||s.props.length>5||!unique(s.props.map(x=>x.id))||
  !s.props.every(x=>id(x.id)&&x.id<s.next&&point(x.p,size)&&range(x.hp,0,440)&&range(x.cool,-1,3)&&
   ["mirror","signature","skill"].includes(x.role)))return false;
 const attack=(x:MiaAttack)=>x&&["arrow","arc","ember","orbit","summon","beam","frost","lightning","ward","heal"].includes(x.form)&&
  point(x.p,size)&&dir(x.dir)&&range(x.factor,.01,2)&&range(x.due,0,s.t+1)&&
  (x.source===0||id(x.source)&&x.source<s.next)&&typeof x.echo==="boolean";
 return Array.isArray(s.armed)&&s.armed.length<=12&&s.armed.every(x=>attack(x)&&x.due>=s.t-1e-6)&&
  (s.last===undefined||attack(s.last)&&!s.last.echo&&!s.last.source)&&
  (!s.switch||range(s.switch.due,s.t,s.t+.800001)&&s.props.some(x=>x.id===s.switch!.id&&x.role==="mirror"));
}
export function validSelena(s:Selena,owner:number,size:number){
 if(s?.kind!=="selena"||s.owner!==owner||!id(owner)||!range(s.t,0,1e8)||!range(s.cool,-8,5)||
 ![0,1,2].includes(s.phase)||!["unused","chant","spent"].includes(s.finale)||
 !id(s.index+1)||!id(s.star+1)||!id(s.next)||!Array.isArray(s.dark)||s.dark.length>12||
 !Array.from(s.dark).every(x=>range(x,0,s.t+1.450001))||(s.previous&&!point(s.previous,size)))return false;
 if(s.finale==="chant"&&(!s.wave||s.phase!==2))return false;
 const z=s.pending;
 if(z&&(!["star","crescent","fall","links","gravity","mark"].includes(z.kind)||
  !range(z.at,s.t-2.12,s.t+1.46)||!range(z.until,s.t-.05,s.t+4)||z.until<z.at||
  !Number.isSafeInteger(z.index)||!range(z.index,0,11)||!point(z.p,size)||!dir(z.dir)||typeof z.fired!=="boolean"||(z.mark!==undefined&&(z.kind!=="mark"||!["sun","moon"].includes(z.mark)))))return false;
 const w=s.wave,p=w?.plan;
 if(p&&(!range(w.at,s.t-5,s.t)||!point(p.origin,size)||!range(p.speed,25,170)||!range(p.delay,0,.4)||
  !Array.isArray(p.route)||p.route.length!==5||!p.route.every(x=>point(x,size))||
  !Array.isArray(p.rings)||p.rings.length!==(s.finale==="chant"?4:3)||!unique(p.rings.map(x=>x.id))||
  !p.rings.every(x=>id(x.id)&&x.id<s.next&&range(x.start,.95,3)&&range(x.end,x.start+.01,5)&&
   range(x.from,27,515)&&range(x.to,27,515)&&range(x.gap,-Math.PI,Math.PI)&&range(x.halfGap,.41,1.63)&&
   x.band===10&&typeof x.hit==="boolean"&&(s.finale==="chant"?x.from>x.to:x.from<x.to))))return false;
 return true;
}
