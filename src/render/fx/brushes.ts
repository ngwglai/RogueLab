import type Phaser from "phaser";
import type { Run, Vec } from "../../core/types";
import type { Charm } from "./atlas";
export type G = Phaser.GameObjects.Graphics;
export interface Paint {
  s: Run;
  g: G;
  sx: (x: number) => number;
  sy: (y: number) => number;
  charm: Charm;
  busy: boolean;
  view: { center: Vec; width: number; height: number };
  label: (
    text: string,
    x: number,
    y: number,
    color: string,
    size: number,
  ) => void;
}
const { sin, cos, PI } = Math;
export function glint(
  g: G,
  x: number,
  y: number,
  r: number,
  color: number,
  alpha = 1,
) {
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2,
      dx = cos(a) * r,
      dy = sin(a) * r;
    g.fillStyle(color, alpha).fillTriangle(
      x + dx,
      y + dy,
      x - dy * 0.24,
      y + dx * 0.24,
      x + dy * 0.24,
      y - dx * 0.24,
    );
  }
  g.fillStyle(0xffffee, alpha).fillCircle(x, y, r * 0.18);
}
// A directional ribbon with a flowing core and paired barbs. Width is visual,
// callers draw the collision footprint separately.
export function stream(
  g: G,
  x: number,
  y: number,
  X: number,
  Y: number,
  t: number,
  w: number,
  c: number,
  alpha: number,
  busy: boolean,
) {
  const dx = X - x,
    dy = Y - y,
    d = Math.hypot(dx, dy);
  if (d < 1) return;
  const u = dx / d,
    v = dy / d;
  g.lineStyle(w + 2, 0x332047, alpha * 0.58).lineBetween(x, y, X, Y);
  g.lineStyle(w, c, alpha).lineBetween(x, y, X, Y);
  g.lineStyle(Math.max(1, w * 0.29), 0xfffbea, alpha).lineBetween(x, y, X, Y);
  const n = Math.min(busy ? 3 : 10, Math.max(1, Math.ceil(d / 54)));
  for (let i = 0; i < n; i++) {
    const f = (i + ((t * 2) % 1)) / n,
      xx = x + dx * f,
      yy = y + dy * f,
      k = Math.min(d * 0.11, 4 + w * 0.45);
    for (const side of [-1, 1]) {
      const off = side * (w * 0.55 + 2);
      g.fillStyle(c, alpha).fillTriangle(
        xx,
        yy,
        xx - u * k - v * off,
        yy - v * k + u * off,
        xx - u * k * 0.45,
        yy - v * k * 0.45,
      );
    }
  }
}
// A tapered blade sweeps inside the real sector, with a bright cutting edge.
export function sweep(
  g: G,
  x: number,
  y: number,
  r: number,
  a: number,
  h: number,
  phase: number,
  c: number,
  busy: boolean,
) {
  const n = busy ? 9 : 20;
  for (let i = 0; i < n; i++) {
    const u = i / n,
      v = (i + 1) / n,
      b = a + h * (u * 2 - 1),
      d = a + h * (v * 2 - 1);
    const rr = r * (0.57 + 0.42 * phase),
      w = r * 0.19 * sin(u * PI);
    const px = x + cos(b) * rr,
      py = y + sin(b) * rr,
      X = x + cos(d) * rr,
      Y = y + sin(d) * rr;
    g.fillStyle(c, 0.18 + 0.6 * u).fillTriangle(
      px,
      py,
      X,
      Y,
      px - cos(b) * w,
      py - sin(b) * w,
    );
    g.fillTriangle(
      X,
      Y,
      X - cos(d) * r * 0.19 * sin(v * PI),
      Y - sin(d) * r * 0.19 * sin(v * PI),
      px - cos(b) * w,
      py - sin(b) * w,
    );
    g.lineStyle(2, 0xfff7ca, 0.85).lineBetween(px, py, X, Y);
  }
  glint(
    g,
    x + cos(a + h * (phase * 2 - 1)) * r * 0.88,
    y + sin(a + h * (phase * 2 - 1)) * r * 0.88,
    8,
    c,
  );
}
export function sparks(
  g: G,
  x: number,
  y: number,
  r: number,
  t: number,
  c: number,
  busy: boolean,
) {
  for (let i = 0; i < (busy ? 3 : 6); i++) {
    const a = i * 2.4 + t * 0.35,
      k = (t * 1.5 + i * 0.37) % 1;
    glint(g, x + cos(a) * r * k, y + sin(a) * r * k, 2 + 4 * (1 - k), c, 1 - k);
  }
}
// Paired swept feathers along a dash. Wings stay inside the lane.
export function fins(
  g: G,
  x: number,
  y: number,
  X: number,
  Y: number,
  r: number,
  t: number,
  c: number,
  busy: boolean,
) {
  const dx = X - x,
    dy = Y - y,
    len = Math.hypot(dx, dy);
  if (len < 1) return;
  const u = dx / len,
    v = dy / len,
    n = busy ? 2 : Math.ceil(len / 85);
  for (let i = 0; i < n; i++) {
    const f = (i + ((t * 1.6) % 1)) / n,
      xx = x + dx * f,
      yy = y + dy * f;
    const span = Math.min(1, f * 9, (1 - f) * 9) * r;
    for (const sign of [-1, 1]) {
      const w = span * 0.72 * sign,
        l = span * 0.91;
      const ax = xx - u * l - v * w,
        ay = yy - v * l + u * w;
      g.fillStyle(0x492349, 0.71).fillTriangle(
        xx,
        yy,
        ax,
        ay,
        xx - u * l * 0.62,
        yy - v * l * 0.62,
      );
      g.fillStyle(c, 0.91).fillTriangle(
        xx,
        yy,
        ax,
        ay,
        xx - u * l * 0.39,
        yy - v * l * 0.39,
      );
      g.lineStyle(1.8, 0xfff5d6, 0.9).lineBetween(xx, yy, ax, ay);
    }
  }
}
