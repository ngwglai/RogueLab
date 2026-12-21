import type Phaser from "phaser";
import type {Run,Vec} from "../core/types";
import {forestGrowth} from "../core/forestGrowthState";
import {growthStats} from "../core/forestGrowth";
import {orbPoints} from "../core/forestUniversalWeapons";
import type {WeaponEffect} from "../core/forestUniversalState";
type G=Phaser.GameObjects.Graphics;
const c={mint:0x9afbe9,blue:0x8bcaff,gold:0xffdf94,white:0xfff7e5,pink:0xff92bd,violet:0xc294ff};
const diamond=(g:G,x:number,y:number,r:number,m:number,color:number,a:number)=>{
  g.fillStyle(color,a);g.beginPath().moveTo(x,y-r*m).lineTo(x+r,y).lineTo(x,y+r*m).lineTo(x-r,y).closePath().fillPath();
};
const stroke=(g:G,a:Vec,b:Vec,width:number,col:number,alpha:number)=>g.lineStyle(width,col,alpha).lineBetween(a.x,a.y,b.x,b.y);
function ellipseRect(g:G,x:number,y:number,r:number,column:number,color:number,a:number){
   g.fillStyle(color,a).fillRect(x-column/2,y-r,column,2*r);
}
function draw(g:G,e:WeaponEffect){
  const q=e.point,o=e.origin,fade=Math.min(1,Math.max(.05,e.life/.20)),d=e.direction,echo=e.duet!==undefined;
  if(e.tag==="satellite") {
    stroke(g,o,q,echo?29:23,echo?c.violet:c.blue,.19*fade);stroke(g,o,q,9,echo?c.violet:c.mint,.65*fade);stroke(g,o,q,3,c.white,.95*fade);
    diamond(g,q.x,q.y,17,.75,c.blue,fade*.8);return;
  }
  if(e.tag==="smite"||e.tag==="meteor"){
    const strike=e.tag==="smite",color=strike?c.gold:c.pink;
    if(e.wait>0){
      g.lineStyle(2,color,.8).strokeCircle(q.x,q.y,e.radius).lineStyle(1,color,.35).strokeCircle(q.x,q.y,e.radius*.65);
      for(let k=0;k<4;k++){const a=k*Math.PI/2;diamond(g,q.x+e.radius*Math.cos(a),q.y+e.radius*Math.sin(a),4,1,color,.9);}
    }else{
      g.fillStyle(color,.19*fade).fillCircle(q.x,q.y,e.radius).lineStyle(4,color,.9*fade).strokeCircle(q.x,q.y,e.radius);
      stroke(g,{x:q.x-(strike?9:54),y:q.y-115},q,strike?15:8,color,.7*fade);
      diamond(g,q.x,q.y,strike?26:17,1.2,c.white,fade);
    }
    return;
  }
  if(e.tag==="hammer"){
    g.lineStyle(e.wait>0?2:6,c.gold,e.wait>0?.65:.90*fade).strokeCircle(q.x,q.y,e.radius);
    if(e.wait<=0)g.fillStyle(c.gold,.24*fade).fillCircle(q.x,q.y,e.radius);
    const lift=e.wait>0?48:13;
    stroke(g,{x:q.x-16,y:q.y-lift-17},{x:q.x+8,y:q.y-lift+30},7,c.gold,.95*fade);
    g.fillStyle(c.white,.85*fade).fillRoundedRect(q.x-28,q.y-lift-21,42,19,4);
    return;
  }
  if(e.tag==="sword"){
    const a={x:q.x-d.x*39,y:q.y-d.y*39},b={x:q.x+d.x*18,y:q.y+d.y*18};
    stroke(g,a,b,echo?10:8,echo?c.violet:c.blue,.35*fade);stroke(g,a,b,3,c.white,.93*fade);
    diamond(g,q.x,q.y,7,1.28,c.blue,.80*fade);return;
  }
  if(e.tag==="curtain"){
    if(e.wait>0){
      ellipseRect(g,q.x,q.y,e.radius,4,c.violet,.67);ellipseRect(g,q.x+10,q.y,e.radius,2,c.white,.42);
    }else{
      ellipseRect(g,q.x-16,q.y,e.radius,66,c.violet,.22*fade);
      ellipseRect(g,q.x,q.y,e.radius,26,c.blue,.37*fade);
      ellipseRect(g,q.x+19,q.y,e.radius,4,c.white,.86*fade);
    }
    return;
  }
  if(e.tag==="wind"){
    g.lineStyle(3,c.mint,.82*fade).strokeCircle(q.x,q.y,e.radius).lineStyle(2,c.white,.46*fade).strokeCircle(q.x-d.x*9,q.y-d.y*9,e.radius*.69);
    stroke(g,{x:q.x-d.x*62,y:q.y-d.y*62},q,11,c.mint,.22*fade);
  }
}
export function paintForestUniversals(s:Run,g:G,visible?:(p:Vec,r:number)=>boolean){
  const f=forestGrowth(s);
  if(!f)return;
  const r=f.universalRuntime;
  if(f.universals.orbGuard?.enabled&&(!visible||visible(s.player,130))) {
    const reach=growthStats(s)?.attackRadiusMultiplier??1;
    const clock=r?.clocks.orbGuard,q=orbPoints(s,clock?.angle??0,reach);
    for(const x of q){
      g.fillStyle(c.blue,.19).fillCircle(x.x,x.y,19).fillStyle(c.mint,.40).fillCircle(x.x,x.y,11);
      diamond(g,x.x,x.y,9,1.1,c.white,.94);g.lineStyle(2,c.blue,.84).strokeCircle(x.x,x.y,15);
      if(clock?.cycleAction?.duet)g.lineStyle(2,c.violet,.72).strokeCircle(x.x,x.y,20);
    }
  }
  if(f.universals.orbitalSatellite?.enabled&&(!visible||visible(s.player,58))){
    const x=s.player.x+25,y=s.player.y-34;
    g.fillStyle(c.blue,.24).fillCircle(x,y,18);
    g.lineStyle(3,c.blue,.83).strokeCircle(x,y,12);diamond(g,x,y,9,1,c.white,.91);
    stroke(g,{x:x-15,y:y+9},{x:x+15,y:y-9},3,c.mint,.8);
  }
  for(const e of r?.effects||[]){
    if(visible&&!visible(e.point,e.radius+22)&&!visible(e.origin,30))continue;
    draw(g,e);
  }
}
