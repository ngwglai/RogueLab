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
function draw(g:G,e:WeaponEffect){
  const q=e.point,o=e.origin,fade=Math.min(1,Math.max(.05,e.life/.20)),d=e.direction,echo=e.duet!==undefined;
  if(e.tag==="satellite") {
    stroke(g,o,q,echo?29:23,echo?c.violet:c.blue,.19*fade);stroke(g,o,q,9,echo?c.violet:c.mint,.65*fade);stroke(g,o,q,3,c.white,.95*fade);
    diamond(g,q.x,q.y,17,.75,c.blue,fade*.8);return;
  }
  if(e.tag==="smite"||e.tag==="meteor"){
    const strike=e.tag==="smite",color=strike?c.gold:c.pink;
    if(e.wait<=0){
      for(let i=0;i<7;i++){
       const a=i*2.4,d=e.radius*(1-.77*fade);
       diamond(g,q.x+d*Math.cos(a),q.y+d*Math.sin(a),5,1.4,color,fade);
      }
      stroke(g,{x:q.x-(strike?9:54),y:q.y-115},q,strike?15:8,color,.7*fade);
      diamond(g,q.x,q.y,strike?26:17,1.2,c.white,fade);
    }
    return;
  }
  if(e.tag==="hammer"){
    if(e.wait<=0)for(let i=0;i<8;i++){
       const a=i*2.4,d=e.radius*(1-.88*fade);
       diamond(g,q.x+d*Math.cos(a),q.y+d*Math.sin(a),9*fade,1.5,c.gold,fade);
    }
    return;
  }
  if(e.tag==="sword"){
    const a={x:q.x-d.x*39,y:q.y-d.y*39},b={x:q.x+d.x*18,y:q.y+d.y*18};
    stroke(g,a,b,echo?10:8,echo?c.violet:c.blue,.35*fade);stroke(g,a,b,3,c.white,.93*fade);
    diamond(g,q.x,q.y,7,1.28,c.blue,.80*fade);return;
  }
  if(e.tag==="curtain"){
    for(let i=0;i<18;i++){
       const v=(i/18+e.life*.65)%1;
       diamond(g,q.x+Math.sin(v*14+e.life*9)*24,q.y+e.radius*(2*v-1),6,1.8,i%2?c.violet:c.mint,fade);
    }
    return;
  }
  if(e.tag==="wind"){
    for(let i=0;i<8;i++){
      const a=e.life*7+i*2.4;
      diamond(g,q.x+Math.cos(a)*e.radius*.66,q.y+Math.sin(a)*e.radius*.66,5,1.4,c.mint,fade);
    }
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
      diamond(g,x.x,x.y,11,1.3,clock?.cycleAction?.duet?c.violet:c.white,.94);
    }
  }
  if(f.universals.orbitalSatellite?.enabled&&(!visible||visible(s.player,58))){
    const x=s.player.x+25,y=s.player.y-34;
    g.fillStyle(c.blue,.24).fillCircle(x,y,18);
    diamond(g,x,y,9,1,c.white,.91);
    stroke(g,{x:x-15,y:y+9},{x:x+15,y:y-9},3,c.mint,.8);
  }
  for(const e of r?.effects||[]){
    if(visible&&!visible(e.point,e.radius+22)&&!visible(e.origin,30))continue;
    draw(g,e);
  }
}
