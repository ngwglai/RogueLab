import type Phaser from "phaser";
import type { Effect, Run } from "../core/types";
import { forestCombat, forestProjectile, forestShape } from "../core/forestCombatState";
import { hasForestDuet } from "../core/forestAttackCards";
import { meiluState } from "../core/forestMeiluState";
import { paintFeiyeField } from "./forestFeiyeVfx";
import { paintLunaStrip } from "./forestLunaVfx";
type G = Phaser.GameObjects.Graphics;
const TAU = Math.PI * 2,
  mint = 0x8ff5db,
  cream = 0xf6fff2,
  teal = 0x42bdc1;
const prismLight=0xe3fff8, duetViolet=0xc895ff;
const gold = 0xffc987,
  butter = 0xfff4d4,
  coral = 0xef987e;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const X = (x: number, r: number, a: number) => x + r * Math.cos(a);
const Y = (y: number, r: number, a: number) => y + r * Math.sin(a);
function arc(g: G, x: number, y: number, r: number, a: number, b: number) {
  g.beginPath().arc(x, y, r, a, b, false).strokePath();
}
function spark(
  g: G,
  x: number,
  y: number,
  r: number,
  paint: number,
  alpha: number,
) {
  g.fillStyle(paint, alpha)
    .fillTriangle(x, y - r, x - r * 0.6, y, x + r * 0.6, y)
    .fillTriangle(x, y + r, x - r * 0.6, y, x + r * 0.6, y);
}
function arrow(
  g: G,
  x: number,
  y: number,
  a: number,
  l: number,
  alpha: number,
) {
  const c = Math.cos(a),
    s = Math.sin(a),
    tx = x + l * c,
    ty = y + l * s,
    bx = tx - 7 * c,
    by = ty - 7 * s;
  g.lineStyle(1.5, mint, alpha * 0.55).lineBetween(
    x - l * c,
    y - l * s,
    tx,
    ty,
  );
  g.lineStyle(1.6, cream, alpha).lineBetween(x, y, tx, ty);
  g.fillStyle(cream, alpha).fillTriangle(
    tx,
    ty,
    bx - 3 * s,
    by + 3 * c,
    bx + 3 * s,
    by - 3 * c,
  );
}
function hex(g: G, x: number, y: number, r: number, a: number) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const b = a + (i * TAU) / 6,
      nx = X(x, r, b),
      ny = Y(y, r, b);
    i ? g.lineTo(nx, ny) : g.moveTo(nx, ny);
  }
  g.closePath().fillPath().strokePath();
}
/** Ally-layer shapes only: no target search, physics, bullet allocation, or state writes. */
export function paintForestPlayerVfx(
  g: G,
  s: Run,
  fx: readonly Effect[],
  sx: (x: number) => number,
  sy: (y: number) => number,
  quality: "high" | "low",
  screen?:{width:number;height:number},
) {
  const f = forestCombat(s);
  if (!f) return 0;
  const high = quality === "high",
    t = s.time,
    x0 = sx(s.player.x),
    y0 = sy(s.player.y);
  if (s.player.hp > 0 && f.gustUntil > t) {
    const gain = clamp((f.gustUntil - t) * 3);
    g.lineStyle(1.5, mint, 0.55 * gain);
    for (let i = 0; i < 3; i++) {
      const a = t * 2.4 + (i * TAU) / 3;
      arc(g, x0, y0, 28 + i * 4, a, a + 0.65);
      if (high) spark(g, X(x0, 32, a), Y(y0, 32, a), 3, cream, gain * 0.75);
    }
  }
  if (
    s.player.hp > 0 &&
    f.guardUntil > t &&
    f.guardRemaining > 0 &&
    s.player.shield > 0
  ) {
    const alpha = clamp((f.guardUntil - t) * 4) * clamp(f.guardRemaining / 50);
    g.fillStyle(gold, 0.075 * alpha).lineStyle(2, gold, 0.68 * alpha);
    hex(g, x0, y0 - 6, 32 + Math.sin(t * 5) * 1.5, t * 0.38);
    if (high) {
      g.lineStyle(1, butter, 0.35 * alpha);
      arc(g, x0, y0, 39, t * 0.7, t * 0.7 + 1.18);
    }
  }
  if (s.player.hp > 0 && f.heavyRank > 0) {
    const alpha = 0.72 + 0.25 * Math.sin(t * 6);
    g.lineStyle(1.5, butter, 0.7).lineBetween(
      x0 + 14,
      y0 - 28,
      x0 + 23,
      y0 - 38,
    );
    spark(g, x0 + 23, y0 - 38, 4.6, gold, alpha);
    if (high) spark(g, x0 - 18, y0 - 24, 3, butter, alpha);
  }
  if(f.feiye)paintFeiyeField(g,s,sx,sy,high,screen);
  const meilu=meiluState(s);
  if(meilu&&s.player.hp>0){
    if(meilu.qUntil>t){
      g.lineStyle(1.6,0xffdbe9,.74).strokeCircle(x0,y0,28);
      g.lineStyle(1,0xf4e7ab,.52);
      for(let i=0;i<3;i++){const a=t*1.7+i*TAU/3;arc(g,x0,y0,32,a,a+.63);}
    }
    if(meilu.rUntil>t){
      g.lineStyle(2.3,0xf9e6fa,.84).strokeCircle(x0,y0,36);
      g.lineStyle(1.2,0xe6bedf,.65).fillStyle(0xe6bedf,.035);hex(g,x0,y0,39,t*.37);
      if(high)for(let i=0;i<4;i++){
        const a=-t*1.3+i*TAU/4;spark(g,X(x0,45,a),Y(y0,45,a),3,prismLight,.85);
      }
    }
  }
  if(hasForestDuet(s)){
    let arrows=0;
    for(let i=s.bullets.length-1;i>=0&&arrows<(high?16:9);i--){
      const b=s.bullets[i];
      if(!forestProjectile(b)?.duet)continue;
      const x=sx(b.x),y=sy(b.y);
      if(screen&&(x< -20||x>screen.width+20||y< -20||y>screen.height+20))continue;
      const theta=Math.atan2(b.vy,b.vx);
      g.lineStyle(high?2:1.5,duetViolet,.83).lineBetween(X(x,-13,theta),Y(y,-13,theta),X(x,8,theta),Y(y,8,theta));
      if(high)spark(g,x,y,3.2,duetViolet,.74);
      arrows++;
    }
  }
  let count = 0;
  for (let i = fx.length - 1; i >= 0 && count < (high ? 16 : 9); i--) {
    const e = fx[i],
      shape = forestShape(e);
    if (!shape || e.life <= 0 || e.maxLife <= 0) continue;
    const x = sx(e.x),
      y = sy(e.y),
      r = shape.radius,
      k = clamp(1 - e.life / e.maxLife),
      fade = Math.sqrt(1 - k);
    const from = (shape.angle ?? 0) - (shape.halfAngle ?? 0),
      to = (shape.angle ?? 0) + (shape.halfAngle ?? 0);
    switch (e.kind) {
      case "forestCleave": {
        const reach = 0.38 + 0.62 * Math.pow(1 - (1 - k) ** 3, 0.8),
          end = from + (to - from) * Math.min(1, 0.27 + k * 2.7);
        g.lineStyle(high ? 7 : 4.5, coral, fade * 0.32);
        arc(g, x, y, r * reach, from, end);
        g.lineStyle(high ? 3 : 2, butter, fade * 0.94);
        arc(g, x, y, r * reach, from, end);
        g.lineStyle(1.5, gold, fade * 0.45);
        arc(g, x, y, r * reach * 0.87, from + (end - from) * 0.23, end);
        if (high)
          for (let j = 1; j <= 3; j++) {
            const a = from + ((end - from) * j) / 4;
            spark(
              g,
              X(x, r * reach * 0.97, a),
              Y(y, r * reach * 0.97, a),
              3.5 * fade,
              butter,
              0.7 * fade,
            );
          }
        break;
      }
      case "eirinStorm": {
        g.lineStyle(1.6, gold, 0.56 * fade).strokeCircle(
          x,
          y,
          r * (0.8 + 0.2 * k),
        );
        const streaks = high ? 4 : 2;
        for (let j = 0; j < streaks; j++) {
          const a = t * 8 + (j * TAU) / streaks;
          g.lineStyle(high ? 4 : 3, butter, 0.81 * fade);
          arc(g, x, y, r * (0.63 + 0.22 * k), a, a + 0.68);
          if (high) {
            g.lineStyle(1.5, coral, 0.45 * fade);
            arc(g, x, y, r * 0.54, a + 0.2, a + 0.8);
          }
        }
        break;
      }
      case "liefVolleyCharge":
        g.lineStyle(1.5, mint, 0.53 * k).strokeCircle(x, y, r);
        g.lineStyle(1.5, cream, 0.76 * k).strokeCircle(x, y, 18 + 29 * k);
        break;
      case "liefVolley": {
        g.lineStyle(1.6, mint, 0.62 * fade).strokeCircle(x, y, r);
        g.lineStyle(2, teal, 0.49 * fade).strokeCircle(
          x,
          y,
          Math.max(1, r * (0.12 + 0.8 * k)),
        );
        const rays = high ? 18 : 10;
        for (let j = 0; j < rays; j++) {
          const a = (j * TAU) / rays + e.x * 0.001,
            d = r * (0.12 + 0.78 * k) + ((j % 3) - 1) * 7;
          arrow(g, X(x, d, a), Y(y, d, a), a, 9 + 12 * fade, 0.8 * fade);
        }
        break;
      }
      case "liefArrows": {
        const l = Math.min(r * 0.3, 65);
        g.lineStyle(1.5, teal, 0.56 * fade);
        arc(g, x, y, l * (0.7 + 0.3 * k), from, to);
        if (high) {
          g.lineStyle(2, cream, 0.72 * fade);
          for (let j = 0; j < 4; j++) {
            const a = from + ((to - from) * j) / 3;
            g.lineBetween(X(x, 25, a), Y(y, 25, a), X(x, l, a), Y(y, l, a));
          }
        }
        break;
      }
      case "feiyeBorn":
      case "feiyeEmber":
      case "feiyePulse":
      case "feiyeDread":
      case "feiyeFrenzy": {
        const dread=e.kind==="feiyeDread";
        g.lineStyle(1.65,dread?0xb88ad1:0xffce99,fade*.60).strokeCircle(x,y,r);
        if(high)for(let j=0;j<5;j++){
          const a=j*TAU/5+e.x*.002;
          spark(g,X(x,r*(.25+.72*k),a),Y(y,r*(.25+.72*k),a),3*fade,dread?0xb88ad1:0xffdba1,fade*.65);
        }
        break;
      }
      case "meiluRing":
      case "meiluCounter":
      case "meiluBloom": {
        const bloom=e.kind==="meiluBloom";
        const hue=bloom?0xf7edbb:0xf5c2dc;
        g.lineStyle(bloom?2.7:1.8,hue,fade*.86).strokeCircle(x,y,r);
        g.fillStyle(hue,fade*.095).fillCircle(x,y,r);
        const rays=high?8:4;
        for(let i=0;i<rays;i++){
          const a=i*TAU/rays+e.x*.004+k*1.1;
          g.lineStyle(bloom?2.5:1.4,0xfff7e4,fade*.78);
          arc(g,x,y,r*(.39+.56*k),a,a+.36);
        }
        break;
      }
      case "meiluWard":
      case "meiluReverse":
      case "meiluConvert":
        g.lineStyle(1.8,0xfaddf5,fade*.7).strokeCircle(x,y,r*(.40+.60*k));
        if(high)spark(g,x,y-32,4+5*fade,0xffedb5,fade*.89);
        break;
      case "lunaBeam":
      case "lunaFocus":
      case "lunaEcho": {
        const theta=shape.angle??0, width=shape.width??0, a=e.kind==="lunaEcho"?.47:1;
        paintLunaStrip(g,x,y,theta,r,width,0xcfb7ff,a*fade*.82,a*fade*.17);
        if(high)paintLunaStrip(g,x,y,theta,r,width/3,prismLight,0,a*fade*.48);
        g.lineStyle((e.kind==="lunaFocus"?5:2.5)+fade,prismLight,a*fade*.84)
          .lineBetween(x,y,X(x,r,theta),Y(y,r,theta));
        break;
      }
      case "lunaImpact":
        g.lineStyle(2.3,0xcfb7ff,.84*fade).strokeCircle(x,y,r);
        g.fillStyle(0xcbadff,.16*fade).fillCircle(x,y,r);
        if(high) {
          g.lineStyle(6*fade,prismLight,.62*fade).lineBetween(x,y-r*.74,x,y);
          for(let j=0;j<6;j++){
            const a=TAU*j/6+e.x*.002,d=r*(.25+.68*k);
            spark(g,X(x,d,a),Y(y,d,a),3+4*fade,prismLight,.78*fade);
          }
        }
        break;
      case "forestDuetEcho": {
        const reached=r*(.50+.50*k);
        g.lineStyle(high?3:2,duetViolet,.64*fade);
        if(shape.angle!==undefined&&shape.halfAngle!==undefined)arc(g,x,y,reached,from,to);
        else g.strokeCircle(x,y,reached);
        break;
      }
      case "lunaAmp":
      case "forestEcho":
      case "forestStarfall":
      case "forestPull":
      case "forestRepulse":
      case "eirinGuard":
      case "liefGust":
      case "heavyReady": {
        const color = ["forestRepulse", "eirinGuard", "heavyReady"].includes(
          e.kind,
        )
          ? gold
          : mint;
        const pull=e.kind==="forestPull",star=e.kind==="forestStarfall";
        const n=high?8:5,phase=pull?1-k:k;
        if(star){
          const height=(1-k)**3*Math.min(150,r*1.2);
          g.lineStyle(4,duetViolet,.7*fade).lineBetween(x+height*.4,y-height,x+height*.4+14*fade,y-height-46*fade);
          spark(g,x+height*.4,y-height,17*fade,cream,fade);
        }
        for(let i=0;i<n;i++){
          const a=TAU*i/n+(pull?-k:k)*.68,dist=r*(.18+.79*phase);
          const end=a+(pull?.38:-.38),tail=dist*(pull?1.16:.72);
          const px=X(x,dist,a),py=Y(y,dist,a);
          g.lineStyle(high?2:1.3,color,.76*fade).lineBetween(X(x,tail,end),Y(y,tail,end),px,py);
          spark(g,px,py,(star?7:4)*fade,i%2?cream:color,.9*fade);
        }
        break;
      }
      default:
        continue;
    }
    count++;
  }
  return count;
}
