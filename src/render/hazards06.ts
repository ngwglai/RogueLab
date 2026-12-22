import type Phaser from "phaser";
import type {Zone} from "../core/types";
type G=Phaser.GameObjects.Graphics;
const tau=2*Math.PI;
export type Motif="meteor"|"fuse"|"thorn"|"frost"|"petals"|"veil"|"candy"|"gear"|"ink"|"note"|"nova"|"mirror";
export function motif06(z:Zone):Motif|undefined{
 if(z.shape&&(z.shape.kind==="bar"||z.shape.halfAngle<Math.PI-.001))return;
 if(z.kind==="forestLoneRoar")return; // already has a pressure wave
 if(z.kind==="meteor")return z.source==="bomber"?"fuse":"meteor";
 if(z.kind==="forestSpikes"||z.source==="warden")return "thorn";
 if(z.source==="flora"||z.kind==="forestPetals")return "petals";
 if(z.source==="eina")return "ink";
 if(z.source==="shion")return "note";
 if(z.source==="mimi"||z.source==="pudding")return "candy";
 if(z.source==="aili"||z.source==="nicole")return "gear";
 if(/crystal|ice|frost|cavern/i.test(z.kind))return "frost";
 if(/mirror|curse|hex/i.test(z.kind))return "veil";
 return "nova";
}
// The outside stroke still describes the real hit area. Time affects only the
// material within it. Shards move inward on a tell and outward at impact.
export function paintMark06(g:G,x:number,y:number,r:number,m:Motif,eta:number,time:number,life=.2){
 if(r<8||x< -r||y< -r-120||x>g.scene.scale.width+r||y>g.scene.scale.height+r+120)return;
 const tell=eta>0,u=tell?1/(1+eta*2.8):Math.max(0,1-life/.24);
 const a=tell?.48+.36*u:.88;
 const ray=(angle:number,at:number,len:number,w:number,bright:number,shade:number)=>{
  const c=Math.cos(angle),s=Math.sin(angle),px=x+at*c,py=y+at*s;
  g.fillStyle(shade,a*.88).fillTriangle(px-w*s,py+w*c,px+len*c,py+len*s,px-len*c*.45,py-len*s*.45);
  g.fillStyle(bright,a).fillTriangle(px+w*s,py-w*c,px+len*c,py+len*s,px-len*c*.45,py-len*s*.45);
 };
 if(m==="meteor"||m==="nova"){
  if(tell){
   const h=Math.min(110,r*1.2)*Math.min(1,eta),b=r*.15,tx=x+h*.4,ty=y-h;
   g.fillStyle(0xff7040,.5).fillTriangle(tx-b,ty,tx+b,ty,tx+h*.48,ty-h);
   g.fillStyle(0xffce76,.8).fillTriangle(tx-b*.55,ty,tx+b*.55,ty,tx+h*.22,ty-h*.65);
   g.fillStyle(0x803252,.93).fillCircle(tx,ty,b);
   g.fillStyle(0xffefbd,.95).fillTriangle(tx-b,ty,tx+b*.55,ty-b,tx,ty+b);
  }
  for(let j=0;j<7;j++)ray(tau*j/7+.28,tell?r*(.77-u*.5):r*(.23+.48*u),r*(tell?-.18:.26),r*.053,0xfff0b2,m==="meteor"?0xff6332:0xab72fc);
 }else if(m==="thorn"||m==="frost"){
  const ice=m==="frost";
  for(let j=0;j<6;j++){
   const t=tau*j/6+.37,dist=r*(.24+.25*(j%2)),px=x+Math.cos(t)*dist,py=y+Math.sin(t)*dist;
   const h=r*(tell?.11+.39*u:.46)*(j%2?.75:1),w=r*.085;
   g.lineStyle(1.7,ice?0x8cfbff:0x472333,a).lineBetween(x,y,px,py);
   g.fillStyle(ice?0x5f89ed:0x912649,a).fillTriangle(px-w,py,px+w*.67,py+w,px+w,py-h);
   g.fillStyle(ice?0xdeffff:0xffca75,a).fillTriangle(px-w,py,px,py+w,px+w,py-h);
   if(!ice)g.fillStyle(0xb8d65b,a).fillTriangle(px,py-h*.3,px-2*w,py-h*.6,px-w*.5,py);
  }
 }else if(m==="gear"||m==="fuse"){
  const b=r*(m==="fuse"?.23:.38);
  for(let j=0;j<8;j++)ray(j*tau/8+time*(1+u),b,b*.55,b*.4,0xffdb88,0xb4484c);
  g.fillStyle(0x342439,.93).fillCircle(x,y,b);
  g.lineStyle(3,0xffd080,a).lineBetween(x,y,x,y-b*.83);
  const t=time*5;
  g.lineBetween(x,y,x+b*.78*Math.cos(t),y+b*.78*Math.sin(t));
  if(m==="fuse"){
   const h=r*(.86-.55*u);
   g.lineStyle(3,0x482738,.9).lineBetween(x,y-b,x+h*.32,y-h);
   g.fillStyle(0xffef8b,.97).fillCircle(x+h*.32,y-h,4+Math.sin(time*35)*2);
  }
 }else if(m==="candy"||m==="ink"||m==="petals"){
  for(let i=0;i<6;i++){
   const t=i*tau/6+time*.92,k=r*(tell?.68-u*.34:.31+u*.4);
   if(m==="petals"){ray(t,k,.29*r,.13*r,0xfff2ee,0xe767a6);continue;}
   const px=x+k*Math.cos(t),py=y+k*Math.sin(t),w=r*(.08+.04*(i%2));
   const c=m==="ink"?[0xff556a,0x54adff,0xffcb52][i%3]:i%2?0xff82bf:0xffdd7e;
   if(m==="candy")g.fillStyle(c,a).fillTriangle(px-w*2,py-w,px-w*2,py+w,px,py).fillTriangle(px+w*2,py-w,px+w*2,py+w,px,py);
   else g.lineStyle(w*.72,c,a*.55).lineBetween(x,y,px,py);
   g.fillStyle(c,a).fillCircle(px,py,w).fillStyle(0xfff9d8,a).fillCircle(px-w*.34,py-w*.4,w*.33);
  }
 }else if(m==="note"){
  for(let i=-1;i<=1;i++){
   const px=x+i*r*.44,py=y+Math.sin(i+time*4)*r*.18;
   g.fillStyle(0xffdcff,a).fillEllipse(px,py,r*.24,r*.16);
   g.lineStyle(2,0xffce73,a).lineBetween(px+r*.1,py,px+r*.1,py-r*.4).lineBetween(px+r*.1,py-r*.4,px+r*.26,py-r*.3);
  }
 }else{
  for(let j=0;j<5;j++)ray(tau*j/5+time*.83,r*(.71-.24*u),r*.25,r*.12,0xe2faff,m==="veil"?0xe674ff:0x69aff6);
  if(m==="veil"){
   g.fillStyle(0x401956,.75).fillEllipse(x,y,r*.7,r*.32);
   g.fillStyle(0xffbbea,.95).fillTriangle(x-r*.11,y-r*.15,x+r*.11,y-r*.15,x,y+r*.19);
  }
 }
}

// Travel inside a measured lane. A winding stem follows the local axis of
// the slam. Other lanes carry directional cuts with a moving leading edge.
export function paintLane06(g:G,z:Zone,x:number,y:number,t:number){
 const h=z.shape;
 if(h?.kind!=="bar"||h.length<2)return;
 const dx=Math.cos(h.angle),dy=Math.sin(h.angle),len=h.length;
 const pop=z.delay<=0,root=z.kind==="forestSlam",wolf=z.kind==="forestHunt"||z.kind==="forestBite";
 const front=pop?1:1-Math.min(1,z.delay/(root?.92:1.15));
 const steps=Math.max(4,Math.min(22,Math.floor(len/18)));
 for(let lane=-1;lane<=1;lane+=2){
  let px=x-dx*len*.5,py=y-dy*len*.5;
  for(let i=1;i<=steps;i++){
   const k=i/steps,d=(k-.5)*len,f=(k<=front?.91:.33);
   const off=lane*z.r*(.32+.19*Math.sin(k*12+t*2.8+lane));
   const ax=x+dx*d-dy*off,ay=y+dy*d+dx*off;
   if(root){
    g.lineStyle(pop?7:4,0x492538,f).lineBetween(px,py,ax,ay);
    g.lineStyle(1.6,0xffc869,f).lineBetween(px,py,ax,ay);
    if(i%2===0){
      const w=z.r*(pop?.44:.33)*lane;
      g.fillStyle(0x913849,f).fillTriangle(ax,ay,px,py,ax-dy*w,ay+dx*w);
      g.fillStyle(0xffdf86,f).fillTriangle(ax,ay,(ax+px)/2,(ay+py)/2,ax-dy*w,ay+dx*w);
    }
   }else if(i%3===2){
    const w=z.r*.28*lane;
    g.fillStyle(wolf?0xffca77:0xfba6ff,f).fillTriangle(ax,ay,px+dy*w,py-dx*w,px-dy*w,py+dx*w);
   }
   px=ax;py=ay;
  }
 }
}
