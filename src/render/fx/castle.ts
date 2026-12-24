import { type Paint, glint, sparks, sweep } from "./brushes";
import { paintMark06 } from "../hazards06";
import { projectCastleMark } from "../castleMarkReadability";

import {
  usesCastleBossWorld,
  worldCastleNotices,
} from "../../core/castleBossWorld";

export function paintCastle(ctx: Paint) {
  const { g, s, sx, sy, busy, label, view, charm } = ctx,
    time = s.time;
  if (usesCastleBossWorld(s)) {
    const colors = {
      red: 0xff736f,
      blue: 0x70bcff,
      yellow: 0xffd374,
      violet: 0xc285ff,
      orange: 0xff9c5a,
      green: 0x7cdfa5,
    };
    for (const e of s.enemies) {
      const b = e.castleBoss;
      if (!b || e.hp <= 0) continue;
      if (b.kind === "eina") {
        for (const x of b.pigment) {
          const X = sx(x.p.x),
            Y = sy(x.p.y);
          if (X < -70 || Y < -70 || X > view.width + 70 || Y > view.height + 70)
            continue;
          ink(ctx, X, Y, x.r, colors[x.color], x.id, Math.min(1, x.ttl * 2));
        }
        for (const x of b.mix) {
          // Fill the actual lens of the two masks, rather than another disc.
          const X = sx(x.p.x),
            Y = sy(x.p.y),
            c = colors[x.kind];
          const dx = x.b.x - x.a.x,
            dy = x.b.y - x.a.y,
            d = Math.hypot(dx, dy);
          g.fillStyle(c, 0.71);
          if (d <= Math.abs(x.ra - x.rb)) {
            const point = x.ra < x.rb ? x.a : x.b;
            g.fillCircle(sx(point.x), sy(point.y), Math.min(x.ra, x.rb));
          } else if (d < x.ra + x.rb) {
            const a = Math.atan2(dy, dx),
              h = Math.acos(
                (d * d + x.ra * x.ra - x.rb * x.rb) / (2 * d * x.ra),
              ),
              k = Math.acos(
                (d * d + x.rb * x.rb - x.ra * x.ra) / (2 * d * x.rb),
              );
            g.beginPath()
              .arc(sx(x.a.x), sy(x.a.y), x.ra, a - h, a + h, false)
              .arc(
                sx(x.b.x),
                sy(x.b.y),
                x.rb,
                a + Math.PI - k,
                a + Math.PI + k,
                false,
              )
              .closePath()
              .fillPath();
          }
          glint(g, X, Y, 8 + 3 * Math.sin(x.age * 8), 0xfff2d3);
          if (!busy) sparks(g, X, Y, 18, time, c, true);
        }
      } else {
        for (const x of b.instruments) {
          g.fillStyle(0x45286d, 0.94);
          g.fillCircle(sx(x.p.x), sy(x.p.y), 17);
          if (
            !charm(
              x.name,
              sx(x.p.x),
              sy(x.p.y),
              47,
              Math.sin(time * 3 + x.id) * 0.09,
              1,
              4,
            )
          )
            label(
              (
                {
                  violin: "琴",
                  piano: "键",
                  drum: "鼓",
                  harp: "弦",
                  flute: "笛",
                } as const
              )[x.name],
              x.p.x - 8,
              x.p.y - 12,
              "#f8d7ff",
              16,
            );
        }
      }
    }
    for (const t of worldCastleNotices(s)) {
      const x = sx(t.p.x),
        y = sy(t.p.y),
        color = t.keys.includes("staff:safe")
          ? 0xada9d5
          : t.keys.includes("blue")
            ? 0x8fc9ff
            : t.keys.includes("red")
              ? 0xff9a82
              : t.keys.includes("solo:next")
                ? 0x9cffba
                : 0xffdf9e;
      g.lineStyle(2, color, 0.94);
      if (t.kind === "frame") {
        const r = t.r;
        g.lineStyle(6, 0x54254c, 0.96).strokeRect(x - r, y - r, 2 * r, 2 * r);
        g.lineStyle(2, color, 0.96).strokeRect(x - r, y - r, 2 * r, 2 * r);
        if (r > 40) {
          for (let j = 0; j < 4; j++) {
            const a = (j * Math.PI) / 2,
              u = Math.cos(a),
              v = Math.sin(a),
              X = x + r * u,
              Y = y + r * v;
            for (const side of [-1, 1]) {
              const k = side * r * 0.58;
              g.fillStyle(0x743659, 0.96).fillTriangle(
                X - v * k,
                Y + u * k,
                X + 10 * u,
                Y + 10 * v,
                X - 6 * u,
                Y - 6 * v,
              );
              g.lineStyle(2, 0xffd17f, 0.95).lineBetween(
                X - v * k,
                Y + u * k,
                X + 10 * u,
                Y + 10 * v,
              );
              g.lineStyle(2, 0xffb767, 0.95)
                .beginPath()
                .arc(
                  X - v * side * 16 + u * 6,
                  Y + u * side * 16 + v * 6,
                  6,
                  a - 0.8,
                  a + 3.8,
                  false,
                )
                .strokePath();
            }
            glint(g, X, Y, 13 + Math.sin(time * 4), 0xffdf7a);
          }
        }
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const X = x + i * r,
              Y = y + j * r;
            g.fillStyle(0xf2994a, 0.96).fillTriangle(
              X,
              Y,
              X - i * 13,
              Y,
              X,
              Y - j * 13,
            );
            glint(g, X, Y, 7 + Math.sin(time * 6), 0xffed93);
          }
      } else if (t.end) {
        if (t.keys === "mia-arc") {
          const a = Math.atan2(t.end.y - t.p.y, t.end.x - t.p.x);
          sweep(g, x, y, 151, a, 0.71, 1 / (1 + t.eta * 5), 0xb891fa, busy);
        } else {
          const X = sx(t.end.x),
            Y = sy(t.end.y),
            u = (time * 1.6) % 1;
          if (t.keys.startsWith("staff:")) {
            const hot = t.keys === "staff:next";
            const notes = hot ? 10 : 3;
            for (let i = 0; i < notes; i++) {
              const k = (i + u) / notes;
              if (hot) glint(g, x + (X - x) * k, y + (Y - y) * k, 9, 0xffc276);
              charm(
                "note",
                x + (X - x) * k,
                y + (Y - y) * k,
                hot ? 32 : 18,
                0.16 * Math.sin(time * 6),
                hot ? 1 : 0.51,
              );
            }
          } else if (t.keys === "mia-beam") {
            charm("crystal", x, y, 48 + 18 * u, time * 0.6);
            sparks(g, x, y, 60, time, 0xd88aff, busy);
          } else if (t.keys === "selena-star" || t.keys === "selena-crescent") {
            const moon = t.keys === "selena-crescent";
            charm(
              moon ? "moon" : "star",
              x,
              y - 31,
              56 + 13 * u,
              moon ? -0.45 : time * 0.4,
              0.98,
              4,
            );
            sparks(g, x, y - 31, 37, time, moon ? 0xc997fe : 0xffc655, busy);
          } else if (t.keys.startsWith("mia-")) {
            charm(
              t.keys === "mia-arrow"
                ? "arrow"
                : t.keys === "mia-ember"
                  ? "flame"
                  : t.keys === "mia-summon"
                    ? "bat"
                    : "wind",
              x,
              y - 22,
              42,
              Math.atan2(Y - y, X - x),
              0.9,
              4,
            );
          }
          if (t.keys === "selena-mark" && t.heading && t.center) {
            const marks = projectCastleMark(t.center, t.heading, view);
            if (marks) {
              for (const [key, glyph, fill, ink] of [
                ["sun", "☀", 0x7f6428, "#fff0a3"],
                ["moon", "☾", 0x353973, "#ced1ff"],
              ] as const) {
                const a = marks[key];
                g.fillStyle(fill, 0.92);
                g.fillCircle(sx(a.x), sy(a.y), 14);
                label(glyph, a.x - 8, a.y - 11, ink, 21);
              }
            } else {
              const who = s.player,
                side =
                  (who.x - t.center.x) * t.heading.x +
                    (who.y - t.center.y) * t.heading.y >=
                  0
                    ? "sun"
                    : "moon";
              const title =
                t.mark === "moon" ? "☾ 月：留在暗侧" : "☀ 日：留在亮侧";
              const text =
                title +
                (side === t.mark ? " · 位置正确" : " · 位置错误") +
                " · " +
                t.eta.toFixed(1);
              const px = view.center.x - view.width / 2 + 12,
                py = view.center.y - view.height / 2 + 78;
              g.fillStyle(0x18182b, 0.94);
              g.fillRoundedRect(sx(px) - 4, sy(py) - 2, 212, 25, 6);
              label(text, px, py, "#fff1d2", 14);
            }
          }
        }
      } else {
        if (t.kind === "disc")
          paintMark06(
            g,
            x,
            y,
            t.r,
            t.keys === "beat"
              ? "note"
              : t.keys.startsWith("selena")
                ? "nova"
                : t.keys.startsWith("mia")
                  ? "mirror"
                  : "ink",
            t.eta,
            s.time,
          );
        if (t.keys.startsWith("stroke:"))
          ink(ctx, x, y, t.r, color, t.p.x, 0.69);
        if (t.kind === "glyph") {
          if (t.keys.startsWith("solo")) {
            const next = t.keys === "solo:next";
            g.fillStyle(0x33214e, 0.92).fillRoundedRect(
              x - 13,
              y - 15,
              26,
              30,
              6,
            );
            charm(
              "note",
              x + 16,
              y - 15,
              next ? 29 : 19,
              0.2 * Math.sin(time * 5),
              next ? 1 : 0.65,
            );
            if (next) sparks(g, x, y, 32, time, 0x9cffba, busy);
          } else if (t.keys.startsWith("selena")) {
            if (t.eta > 0) glint(g, x, y, 16, 0xffcc83);
          } else {
            charm("note", x, y, 25, Math.sin(time * 7) * 0.22);
            if (t.heading)
              glint(g, x + t.heading.x * 13, y + t.heading.y * 13, 5, 0xfff6a0);
          }
        }
        if (t.keys.startsWith("flood:")) {
          const symbol = t.keys.endsWith(":red")
            ? "△"
            : t.keys.endsWith(":blue")
              ? "◇"
              : "○";
          label(symbol, t.p.x - 7, t.p.y - 9, "#fff4da", 16);
        }
      }
      if (
        t.index !== undefined &&
        (t.keys === "beat" ||
          t.keys.startsWith("solo") ||
          t.keys.startsWith("selena-"))
      )
        label(String(t.index), t.p.x - 7, t.p.y - 11, "#f9ecff", 15);
    }
  }
}

function ink(
  { s, g, busy }: Paint,
  x: number,
  y: number,
  r: number,
  c: number,
  seed: number,
  alpha: number,
) {
  const n = busy ? 12 : 23;
  g.fillStyle(c, 0.62 * alpha).beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n,
      d =
        r *
        (0.79 +
          0.11 * Math.sin(a * 3 + seed + s.time) +
          0.085 * Math.cos(a * 5 + seed));
    const X = x + d * Math.cos(a),
      Y = y + d * Math.sin(a);
    if (i) g.lineTo(X, Y);
    else g.moveTo(X, Y);
  }
  g.closePath().fillPath();
  for (let i = 0; i < (busy ? 2 : 5); i++) {
    const a = seed + i * 2.41,
      X = x + Math.cos(a) * r * 0.87,
      Y = y + Math.sin(a) * r * 0.87;
    g.fillStyle(c, alpha * 0.88).fillCircle(X, Y, r * 0.105);
    g.fillStyle(0xfff7d2, alpha * 0.75).fillEllipse(X - 2, Y - 2, 4, 2);
  }
  g.lineStyle(3, 0xfff4d9, 0.62 * alpha)
    .beginPath()
    .arc(x, y, r * 0.51, 3.65, 4.32, false)
    .strokePath();
}
