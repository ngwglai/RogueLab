import type Phaser from "phaser";
import type { Run, Vec } from "../core/types";
import type { ForestNumbers } from "../core/forestCombatGrowth";
import { lunaAimBeam, lunaBeamAt } from "../core/forestLuna";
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
  g.lineStyle(1.5, tint, outline).fillStyle(tint, fill);
  g.beginPath()
    .moveTo(x + sx, y + sy)
    .lineTo(ex + sx, ey + sy)
    .lineTo(ex - sx, ey - sy)
    .lineTo(x - sx, y - sy)
    .closePath()
    .fillPath()
    .strokePath();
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
    const b = preview
      ? lunaAimBeam(s, preview, n)
      : lunaBeamAt(s, f.q.angle, true, n);
    paintLunaStrip(
      g,
      sx(b.origin.x),
      sy(b.origin.y),
      b.angle,
      b.length,
      b.width,
      lavender,
      0.44 + 0.38 * k,
      0.035 + 0.065 * k,
    );
    const x = sx(s.player.x),
      y = sy(s.player.y);
    g.lineStyle(2.2, prism, 0.92)
      .beginPath()
      .arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + TAU * k, false)
      .strokePath();
    if (high) g.lineStyle(1, moon, 0.4).strokeCircle(x, y, 32 - 4 * k);
  }
  if (f.r) {
    const r = f.r,
      k = fraction(s.time, r.from, r.at),
      x = sx(r.center.x),
      y = sy(r.center.y);
    // The outer border is the actual still-locked hit radius. Pulse/fill brightness
    // communicate time only, and do not masquerade as a growing hitbox.
    g.lineStyle(1.6, lavender, 0.64 + 0.27 * k).strokeCircle(x, y, r.radius);
    g.fillStyle(lavender, 0.034 + 0.08 * k).fillCircle(x, y, r.radius);
    g.lineStyle(3, prism, 0.8)
      .beginPath()
      .arc(x, y, r.radius, -Math.PI / 2, -Math.PI / 2 + TAU * k, false)
      .strokePath();
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4,
        s = Math.sin(a),
        c = Math.cos(a);
      g.lineStyle(1.75, moon, 0.8).lineBetween(
        x + c * (r.radius - 10),
        y + s * (r.radius - 10),
        x + c * r.radius,
        y + s * r.radius,
      );
    }
    g.lineStyle(1, prism, 0.61).lineBetween(x - 8, y, x + 8, y);
    g.lineStyle(1, prism, 0.61).lineBetween(x, y - 8, x, y + 8);
  }
  if (s.time < f.ampUntil) {
    const x = sx(s.player.x),
      y = sy(s.player.y);
    g.lineStyle(1.5, moon, 0.52).strokeCircle(x, y, 23);
    if (high)
      for (let i = 0; i < 3; i++) {
        const a = s.time * 1.7 + (TAU * i) / 3;
        const dx = Math.cos(a) * 29,
          dy = Math.sin(a) * 29;
        g.fillStyle(prism, 0.86).fillCircle(x + dx, y + dy, 2);
      }
  }
}
