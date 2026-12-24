import type Phaser from "phaser";
import type { Run, Vec } from "../core/types";
import type { ForestNumbers } from "../core/forestCombatGrowth";
import { lunaState } from "../core/forestLunaState";

type G = Phaser.GameObjects.Graphics;
const TAU = 2 * Math.PI,
  lavender = 0xc8b3ff,
  prism = 0xc4f6ee,
  moon = 0xfff4cf;
const fraction = (t: number, start: number, end: number) =>
  Math.max(0, Math.min(1, (t - start) / (end - start)));
export function paintLunaStrip(
  g: G,
  x: number,
  y: number,
  a: number,
  length: number,
  width: number,
  tint: number,
  outline: number,
  fill: number,
) {
  if (length < 0.01 || width < 0.01) return;
  const u = Math.cos(a),
    v = Math.sin(a),
    h = width / 2;
  const ex = x + u * length,
    ey = y + v * length;
  const sx = -v * h,
    sy = u * h;
  // A tapered luminous core only exists on release.
  for(const side of [-1,1]){
    g.fillStyle(tint,fill+outline*.14).fillTriangle(x,y,ex,ey,x+u*length*.74+sx*side,y+v*length*.74+sy*side);
  }
}
export function paintLunaCharge(
  g: G,
  s: Run,
  n: ForestNumbers,
  sx: (x: number) => number,
  sy: (y: number) => number,
  preview?: Vec,
  high = true,
) {
  const f = lunaState(s);
  if (!f) return;
  if (f.q) {
    const k = fraction(s.time, f.q.from, f.q.at);
    const x=sx(s.player.x),y=sy(s.player.y);
    for(let i=0;i<(high?9:5);i++){
      const a=i*2.4+s.time*3,d=15+27*((i*.38+1-k)%1),X=x+d*Math.cos(a),Y=y+d*Math.sin(a);
      g.fillStyle(i%2?moon:prism,.9).fillTriangle(X-3,Y,X,Y-7,X+3,Y);
    }
  }
  if (f.r) {
    const r = f.r,
      k = fraction(s.time, r.from, r.at),
      x = sx(r.center.x),
      y = sy(r.center.y);
    {
      // Shards descend and converge only while the live wind-up exists.
      for(let i=0;i<(high?14:8);i++){
        const angle=i*2.4+k*1.8, t=(k*1.9+i*.618)%1;
        const d=r.radius*(.95-.79*t),px=x+d*Math.cos(angle),py=y+d*Math.sin(angle);
        const size=(2+5*k)*Math.sin(t*Math.PI);
        g.lineStyle(1.2,prism,.55).lineBetween(px,py,px+size*2*Math.cos(angle),py+size*2*Math.sin(angle));
        g.fillStyle(moon,.9).fillTriangle(px-size,py,px,py-size*2,px+size,py);
        g.fillStyle(lavender,.9).fillTriangle(px-size,py,px,py+size*2,px+size,py);
      }
      const height=190-170*k,wide=7+14*k;
      if(s.layout06){
        const rad=r.radius;
        // A folded star of glass closes into the vertical falling prism.
        for(let j=0;j<8;j++){
          const a=j*TAU/8+k*.69,l=rad*(j%2?.52:.88)*(1-.36*k);
          const dx=Math.cos(a),dy=Math.sin(a),w=l*.115;
          const px=x+l*dx,py=y+l*dy;
          g.fillStyle(j%2?0x8a67ef:0x6bfaff,.17+k*.18)
           .fillTriangle(x,y,px,py,x+dx*l*.46-dy*w,y+dy*l*.46+dx*w);
          g.fillStyle(0x482ea9,.32).fillTriangle(x,y,px,py,x+dx*l*.46+dy*w,y+dy*l*.46-dx*w);
          g.lineStyle(1.5,0xe0ffff,.55).lineBetween(x+dx*l*.32,y+dy*l*.32,px,py);
        }
        g.fillStyle(0x9363fb,.75).fillTriangle(x-wide,y-height,x,y-height-58,x,y-height+20);
        g.fillStyle(0x89faff,.85).fillTriangle(x+wide,y-height,x,y-height-58,x,y-height+20);
        g.lineStyle(3,moon,.94).lineBetween(x,y-height-54,x,y-height+19);
      }
      g.fillStyle(prism,.15+k*.18).fillTriangle(x-wide,y-height-170,x+wide,y-height-170,x,y-height);
      for(let i=0;i<8;i++){
        const a=i*TAU/8+k, d=i%2?wide*.35:wide;
        g.fillStyle(i%2?moon:prism,.88).fillTriangle(x,y-height,x+d*Math.cos(a),y-height+d*Math.sin(a),x+wide*.34*Math.cos(a+.65),y-height+wide*.34*Math.sin(a+.65));
      }
    }
  }
  if (s.time < f.ampUntil) {
    const x = sx(s.player.x),
      y = sy(s.player.y);
    if (high)
      for (let i = 0; i < 3; i++) {
        const a = s.time * 1.7 + (TAU * i) / 3;
        const dx = Math.cos(a) * 29,
          dy = Math.sin(a) * 29;
        g.fillStyle(prism, 0.86).fillCircle(x + dx, y + dy, 2);
      }
  }
}
