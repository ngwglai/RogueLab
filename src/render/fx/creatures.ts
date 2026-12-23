import type { Enemy } from "../../core/types";
import { type Paint, fins, glint, stream } from "./brushes";
export function creatureTell(p: Paint, e: Enemy) {
  const { s, g, sx, sy, charm, busy } = p,
    t = s.time,
    x = sx(e.x),
    y = sy(e.y);
  if (e.kind === "crab" && e.behavior) {
    const a = e.behavior.facing;
    for (const side of [-1, 1]) {
      const b = a + side * (0.68 + 0.12 * Math.sin(7 * t)),
        r = e.r + 7;
      charm("claw", x + Math.cos(b) * r, y + Math.sin(b) * r, 26, b + 0.7);
    }
  }
  if (!e.charge) return;
  const { x: u, y: v } = e.charge,
    angle = Math.atan2(v, u);
  const wing = e.kind === "butterfly",
    gold = e.kind === "mimic",
    c = wing ? 0xe69cff : gold ? 0xffc04a : 0xff7254;
  stream(g, x, y, x + u * 220, y + v * 220, t, 3, c, 0.79, busy);
  if (!wing && !gold) fins(g, x, y, x + u * 220, y + v * 220, 17, t, c, busy);
  for (let i = 0; i < (busy ? 2 : 5); i++) {
    const k = (t * 1.8 + i * 0.21) % 1,
      off = (i % 2 ? 1 : -1) * (4 + 14 * k),
      X = x + u * k * 173 - v * off,
      Y = y + v * k * 173 + u * off;
    if (
      wing &&
      i % 2 === 0 &&
      charm(
        "butterfly",
        X,
        Y,
        20 + 5 * Math.sin(t * 17 + i),
        angle + 1.57,
        1 - k * 0.7,
      )
    )
      continue;
    if (gold) {
      g.fillStyle(0x9b5321, 0.92).fillEllipse(X, Y, 10, 12);
      g.fillStyle(0xffdb54, 1).fillEllipse(
        X,
        Y - 1,
        6 + 3 * Math.sin(t * 12 + i),
        10,
      );
      glint(g, X - 2, Y - 3, 3, 0xffffcd);
    } else {
      g.lineStyle(3, c, 1 - k).lineBetween(X, Y, X - u * 16, Y - v * 16);
      g.fillStyle(0xffedce, 1 - k).fillCircle(X, Y, 2 + 2 * k);
    }
  }
}
