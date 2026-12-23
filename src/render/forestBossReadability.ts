import type Phaser from "phaser";
import type { Bullet, Effect, Run } from "../core/types";
import { forestAbsorptionLinks } from "../core/forestGeometry";
type Ink=Pick<Phaser.GameObjects.Graphics,"lineStyle"|"lineBetween"|"strokeCircle"|"strokeRect"|"fillStyle"|"fillTriangle">;
type Axis=(n:number)=>number;
export const FLORA_LINK_CORE=0xf8d1ff;
export function forestFlightPhase(b:Bullet) {
  const f=b.forestFlight;
  if(!b.enemy||b.life<=0||!f)return;
  if(f.rewind===0)return "reverse";
  if((f.rewind??0)>0)return "hold";
  if((f.brake??0)>0)return "brake";
}
export function paintTinaFlight(g:Ink,b:Bullet, sx:Axis,sy:Axis,t:number,w:number,h:number) {
  const phase=forestFlightPhase(b);
  if(!phase)return;
  const x=sx(b.x),y=sy(b.y),r=Math.max(3,b.r);
  if(x < -40||y < -40||x>w+40||y>h+40)return;
  if(phase==="hold"){
    const a=.64+.34*Math.sin(t*44)**2;
    g.fillStyle(0xffd4fa,a).fillTriangle(x-r,y,x,y-r*1.6,x+r,y);
  }else if(phase==="brake"){
    const d=Math.max(1,Math.hypot(b.vx,b.vy));
    g.lineStyle(2,0xc099ff,.85).lineBetween(x,y,x-(r+13)*b.vx/d,y-(r+13)*b.vy/d);
  }else{
    const p=b.forestFlight?.points.at(-2);if(!p)return;
    const dx=sx(p.x)-x,dy=sy(p.y)-y,d=Math.hypot(dx,dy);if(d<.01)return;
    const ux=dx/d,uy=dy/d,a=x+ux*Math.min(26,d),k=y+uy*Math.min(26,d);
    g.fillStyle(0xe6a9ff,.88).fillTriangle(x+uy*r,y-ux*r,x-uy*r,y+ux*r,a,k);
  }
}
export function paintForestBossReadability(g:Ink,s:Run,sx:Axis,sy:Axis,w:number,h:number,effects:readonly Effect[]) {
  if(s.ruleset!=="forest-sample-v1")return;
  for(const {from:boss,to:plant,remaining,kind} of forestAbsorptionLinks(s)){
    if(remaining<=0)continue;
    const x=sx(plant.x),y=sy(plant.y),X=sx(boss.x),Y=sy(boss.y);
    if(Math.max(x,X)<0||Math.max(y,Y)<0||Math.min(x,X)>w||Math.min(y,Y)>h)continue;
    const color=kind==="sun"?0xffcb72:kind==="thorn"?0xee91b0:kind==="bite"?0xffa783:0xaee7ec;
    const d=Math.hypot(X-x,Y-y);if(d<4)continue;
    const ux=(X-x)/d,uy=(Y-y)/d,p=.15+(s.time*2%1)*.7,a=x+(X-x)*p,k=y+(Y-y)*p;
    g.fillStyle(color,1).fillTriangle(a+ux*5,k+uy*5,a-ux*4+uy*3,k-uy*4-ux*3,a-ux*4-uy*3,k-uy*4+ux*3);
  }
  for(const e of effects){
    if(e.life<=0||(e.kind!=="forestSlamImpact"&&e.kind!=="forestPackCall"&&e.kind!=="forestSummonCall"))continue;
    const x=sx(e.x),y=sy(e.y);
    if(x < -46||y < -46||x>w+46||y>h+46)continue;
    const alpha=Math.max(0,Math.min(1,e.life/Math.max(.001,e.maxLife)));
    if(e.kind==="forestSummonCall"){
      g.fillStyle(0xa8d8ff,alpha);
      for(let i=0;i<4;i++){const a=s.time*6+i*1.57,px=x+Math.cos(a)*15,py=y-19+Math.sin(a)*9;
        g.fillTriangle(px-4,py,px,py-7,px+4,py); }
    }else if(e.kind==="forestPackCall"){
      g.fillStyle(0xb6e6ff,alpha);
      const count=Math.max(0,Math.min(3,Math.floor(e.r)));
      for(let i=0;i<count;i++){
        const off=(i-(count-1)/2)*10;
        g.fillTriangle(x+off-4,y-19,x+off,y-28,x+off+4,y-19);
      }
    }else{
      const d=5+Math.min(15,e.r*.16)*(1-alpha);
      g.lineStyle(2,0xffedcc,alpha).lineBetween(x-d,y-8,x-d-5,y-14);
      g.lineBetween(x+d,y-8,x+d+5,y-14);
    }
  }
}
