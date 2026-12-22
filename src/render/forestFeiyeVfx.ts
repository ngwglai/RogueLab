import type Phaser from "phaser";
import type { Bullet, Run } from "../core/types";
import { forestProjectile } from "../core/forestCombatState";
import { FEIYE_TICK, feiyeState } from "../core/forestFeiyeState";
type G = Phaser.GameObjects.Graphics;
type Screen = { width: number; height: number };
const TAU = 2 * Math.PI,
  gold = 0xffdc9e,
  ember = 0xff965f,
  plum = 0xa26da1;
const inside = (x: number, y: number, r: number, screen?: Screen) =>
  !screen ||
  (x + r >= 0 && y + r >= 0 && x - r <= screen.width && y - r <= screen.height);
export function isFeiyeOrb(s: Run, b: Bullet) {
  if (!s.forestedCombat?.feiye || b.enemy || b.kind !== "ember") return false;
  const credit = forestProjectile(b)?.credit;
  return credit === "feiye:auto" || credit === "double_music";
}
export function paintFeiyeOrb(
  g: G,
  b: Bullet,
  x: number,
  y: number,
  high: boolean,
) {
  const d = Math.max(1, Math.hypot(b.vx, b.vy)),
    dx = b.vx / d,
    dy = b.vy / d,
    r = b.r;
  g.fillStyle(ember, 0.48).fillTriangle(
    x - dx * 19,
    y - dy * 19,
    x - dy * r,
    y + dx * r,
    x + dy * r,
    y - dx * r,
  );
  g.lineStyle(1.4, 0x4b2742, 0.88)
    .fillStyle(ember, 0.82)
    .fillCircle(x, y, r)
    .strokeCircle(x, y, r);
  g.fillStyle(gold, 0.97).fillCircle(x, y, r * 0.53);
  if (high)
    g.fillStyle(0xffeabd, 0.64).fillCircle(
      x - dx * 11 - dy * 2,
      y - dy * 11 + dx * 2,
      1.5,
    );
}
export function paintFeiyeField(
  g: G,
  s: Run,
  sx: (x: number) => number,
  sy: (y: number) => number,
  high: boolean,
  screen?: Screen,
) {
  const f = feiyeState(s);
  if (!f) return;
  let decorated = 0;
  for (const p of f.pits) {
    const x = sx(p.center.x),
      y = sy(p.center.y),
      r = p.radius;
    if (!inside(x, y, r, screen)) continue;
    // Keep the true radius on both settings. Decorative sparks are bounded and
    // behind the enemy-warning layer; the persistent footprint isn't an effect.
    const k = (s.time - p.from) / FEIYE_TICK,
      phase = k - Math.floor(k);
    g.lineStyle(1.4, p.advance ? 0xeeaf99 : 0xf4c48f, 0.5).strokeCircle(
      x,
      y,
      r,
    );
    g.fillStyle(0xd17a6a, 0.052 + 0.022 * Math.cos(phase * TAU)).fillCircle(
      x,
      y,
      r,
    );
    if(s.chapterTerrain04&&decorated<10){
      const pulse=.5+.5*Math.cos(phase*TAU);
      g.fillStyle(0x381626,.32).fillCircle(x,y,r*.94);
      for(let i=0;i<(high?11:6);i++){
        const a=i*2.4+p.id*.7,d=r*(.27+.48*((i*.618)%1));
        const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d;
        const mx=x+Math.cos(a+.35)*d*.62,my=y+Math.sin(a+.35)*d*.62;
        g.lineStyle(3,0xe55224,.5).lineBetween(x,y,mx,my).lineBetween(mx,my,u,v);
        g.lineStyle(1,0xffc75e,.65+.3*pulse).lineBetween(mx,my,u,v);
        const h=(9+Math.sin(i*3+s.time*13)*4+9*pulse)*Math.min(1,r/58);
        g.fillStyle(0xff6926,.76).fillTriangle(u-6,v,u+5,v,u+Math.sin(s.time*9+i)*6,v-h*1.45);
        g.fillStyle(0xffeb8a,.9).fillTriangle(u-3,v,u+3,v,u-2,v-h*.85);
      }
    }
    if (decorated++ < 10 && high) {
      for (let i = 0; i < 3; i++) {
        const a = p.id * 0.127 + (i * TAU) / 3 + s.time * 0.33,
          d = r * (0.35 + 0.22 * i);
        g.fillStyle(gold, 0.67).fillCircle(
          x + Math.cos(a) * d,
          y + Math.sin(a) * d,
          2.2,
        );
      }
    }
  }
  if (f.frenzyUntil > s.time) {
    const x = sx(s.player.x),
      y = sy(s.player.y);
    g.lineStyle(1.8, gold, 0.78).strokeCircle(x, y, 35);
    for (let j = 0; j < f.extra; j++) {
      const a = (j * TAU) / 3 + s.time * 1.2;
      g.fillStyle(ember, 0.9).fillCircle(
        x + Math.cos(a) * 39,
        y + Math.sin(a) * 39,
        3.3,
      );
    }
  }
  if (f.fear.length) {
    const affected = new Set(
      f.fear.filter(([, t]) => t > s.time).map(([id]) => id),
    );
    let nr = 0;
    for (const e of s.enemies) {
      if (nr >= 12 || e.hp <= 0 || !affected.has(e.id)) continue;
      const x = sx(e.x),
        y = sy(e.y) - e.r - 8;
      if (!inside(x, y, 10, screen)) continue;
      nr++;
      g.lineStyle(2.15, plum, 0.9)
        .beginPath()
        .moveTo(x - 7, y + 3)
        .lineTo(x, y - 4)
        .lineTo(x + 7, y + 3)
        .strokePath();
    }
  }
}
