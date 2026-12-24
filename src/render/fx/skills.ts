import { forestGrowth } from "../../core/forestGrowthState";
import { feiyeState } from "../../core/forestFeiyeState";
import { lunaState } from "../../core/forestLunaState";
import { type Paint, glint } from "./brushes";

// Use the simulation's live world points. No prediction of aim, paths or hit shapes.
export function paintSkillSprites(
  { g, s, sx, sy, charm, busy, view }: Paint,
  opacity: number,
) {
  if (!opacity) return;
  const t = s.time,
    p = s.player,
    x = sx(p.x),
    y = sy(p.y);
  if (p.shield > 0)
    charm("wing", x, y + 22, 43 + 2 * Math.sin(t * 6), 0, 0.92 * opacity, 10.2);
  if (p.invincible > 0)
    charm(
      "star",
      x - 21,
      y - 26,
      19 + 4 * Math.sin(t * 10),
      0,
      0.92 * opacity,
      10.3,
    );
  const moon = lunaState(s);
  if (moon?.q) {
    const q = moon.q,
      k = Math.min(1, Math.max(0, (t - q.from) / (q.at - q.from || 1)));
    charm(
      "moon",
      x + Math.cos(q.angle) * 35,
      y + Math.sin(q.angle) * 35,
      24 + 31 * k,
      k * 0.6,
      0.96 * opacity,
      6,
    );
  }
  const f = feiyeState(s);
  if (f) {
    let count = 0;
    for (const pit of f.pits) {
      const X = sx(pit.center.x),
        Y = sy(pit.center.y),
        r = pit.radius;
      if (X < -r || Y < -r || X > view.width + r || Y > view.height + r)
        continue;
      charm("lava", X, Y, r * 2.07, pit.id * 2.4, 0.82 * opacity, 0.6);
      for (let i = 0; i < (busy ? 2 : 4); i++) {
        const a = i * 2.4 + pit.id,
          d = r * (0.18 + i * 0.153);
        charm(
          "flame",
          X + Math.cos(a) * d,
          Y + Math.sin(a) * d - 9,
          r * (0.43 + 0.095 * Math.sin(t * 14 + i)),
          0.17 * Math.cos(i + t * 9),
          0.91 * opacity,
          1.4,
        );
      }
      if (++count >= (busy ? 4 : 8)) break;
    }
  }
  const effects = forestGrowth(s)?.universalRuntime?.effects;
  if (!effects) return;
  for (const e of effects) {
    const X = sx(e.point.x),
      Y = sy(e.point.y),
      r = e.radius;
    if (
      X < -r - 110 ||
      Y < -r - 110 ||
      X > view.width + r + 110 ||
      Y > view.height + r + 110
    )
      continue;
    const fade = opacity * (e.wait > 0 ? 1 : Math.min(1, e.life * 6)),
      lift = Math.min(1, e.wait * 4);
    switch (e.tag) {
      case "smite":
        charm("bolt", X, Y - 33 - 36 * lift, 78 + 36 * lift, 0, fade, 6);
        break;
      case "meteor":
        charm(
          "comet",
          X - 66 * lift,
          Y - 99 * lift,
          Math.min(138, r * 1.64),
          0.25,
          fade,
          6,
        );
        break;
      case "hammer":
        charm(
          "hammer",
          X - 12 * lift,
          Y - 75 * lift,
          96,
          -1.2 * lift + 0.27,
          fade,
          6,
        );
        break;
      case "wind":
        charm("wind", X, Y, r * 2.24, t * 7, opacity * 0.8, 5);
        break;
      case "sword":
        if (e.wait <= 0)
          charm(
            "spear",
            X,
            Y,
            75,
            Math.atan2(e.direction.y, e.direction.x),
            opacity,
            6,
          );
        break;
      case "curtain": {
        const n = busy ? 7 : 13;
        for (let i = 0; i < n; i++) {
          const v = (i + ((t * 3) % 1)) / n,
            dx = Math.sin(v * 13 + 4 * t) * 14;
          if (!busy && i % 2)
            charm("drop", X + dx, Y + (v * 2 - 1) * r, 38, 0, fade, 5);
          glint(g, X + dx, Y + (v * 2 - 1) * r, 11, 0x9fefff, fade);
        }
        break;
      }
    }
  }
}
