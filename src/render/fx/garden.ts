import { type Paint, glint, sparks, stream } from "./brushes";
import { paintMark06 } from "../hazards06";
import { gardenWorldNotices, hasGardenContext } from "../../core/gardenWorld";
import { castleSeriesState } from "../../core/cavern25Context";
export function paintGarden(ctx: Paint) {
  const { g, s, sx, sy, busy, label, charm } = ctx,
    time = s.time;
  if (hasGardenContext(s)) {
    const sweetColors = {
      pink: 0xff9ac5,
      green: 0x70e499,
      gold: 0xffdc7b,
      blue: 0x90d7ff,
    };
    for (const sweet of castleSeriesState(s)?.sweets ?? []) {
      const x = sx(sweet.p.x),
        y = sy(sweet.p.y);
      charm("candy", x, y, 23, Math.sin(time * 4) * 0.22);
      g.fillStyle(sweetColors[sweet.sweet], 0.89).fillCircle(x, y, 10);
      g.lineStyle(2, 0xfff0de, 0.95).strokeCircle(x, y, 10);
    }
    const tint = {
      green: 0x70e499,
      gold: 0xffdc7b,
      pink: 0xff9ac5,
      blue: 0x90d7ff,
      purple: 0xa374e0,
      gray: 0xa9a7b7,
      poison: 0xc965ff,
      bomb: 0xff7549,
    };
    for (const e of s.enemies) {
      const n = e.gardenNicole,
        a = e.gardenAili;
      if (n && e.hp > 0) {
        const colors = {
          red: 0xff767a,
          blue: 0x86dfff,
          yellow: 0xffdf79,
          black: 0xbaa7df,
        };
        for (const b of n.boxes) {
          if (
            Math.abs(b.p.x - ctx.view.center.x) > ctx.view.width / 2 + 160 ||
            Math.abs(b.p.y - ctx.view.center.y) > ctx.view.height / 2 + 160
          )
            continue;
          const x = sx(b.p.x),
            y = sy(b.p.y),
            color = colors[b.kind];
          const blue = b.kind === "blue",
            linear = blue || b.kind === "yellow";
          if (
            !charm(
              linear ? (b.kind === "blue" ? "blue" : "yellow") : "gear",
              x,
              y,
              linear ? 38 : 30,
              linear ? 0.1 * Math.sin(time * 11) : time,
              1,
              4,
            )
          )
            glint(g, x, y, 16, color);
          g.lineStyle(2, color, 0.8);
          if (linear) {
            const range = blue ? 116 : 134,
              w = blue ? 18 : 13;
            for (let i = 0; i < (blue ? 4 : 8); i++) {
              const a = (i * Math.PI) / (blue ? 2 : 4),
                u = Math.cos(a),
                v = Math.sin(a);
              const X = x + u * range,
                Y = y + v * range;
              stream(
                g,
                x,
                y,
                X,
                Y,
                time,
                4,
                color,
                b.fuse < 0.42 ? 0.99 : 0.7,
                busy,
              );
              for (const side of [-1, 1]) {
                const dx = -v * w * side,
                  dy = u * w * side;
                g.lineStyle(1.3, color, 0.76).lineBetween(
                  x + dx + u * w,
                  y + dy + v * w,
                  X + dx,
                  Y + dy,
                );
              }
              g.lineBetween(X - v * w, Y + u * w, X + v * w, Y - u * w);
              if (!busy)
                charm(
                  "gear",
                  X,
                  Y,
                  blue ? 19 : 15,
                  time * (i % 2 ? 3 : -3),
                  0.91,
                  2.8,
                );
              glint(g, X, Y, 4 + (1 + Math.sin(time * 14)) * 2, color);
            }
          } else {
            const radius = b.kind === "black" ? 72 : 94;
            g.strokeCircle(x, y, radius);
            if (s.layout06)
              paintMark06(g, x, y, radius, "gear", b.fuse, s.time);
          }
          label(
            Math.max(0, b.fuse).toFixed(1),
            b.p.x - 10,
            b.p.y - 28,
            "#fff0c7",
            14,
          );
        }
        if (n.mode === "telltale") {
          const x = sx(n.aim.x),
            y = sy(n.aim.y);
          charm("gear", x, y, 54, -n.clock * 5, 0.88);
          for (let i = 0; i < 4; i++) {
            const a = time * 2 + (i * Math.PI) / 2;
            g.lineStyle(3, 0xffdd92, 0.95)
              .beginPath()
              .arc(x, y, 36, a, a + 1.1, false)
              .strokePath();
            glint(g, x + 36 * Math.cos(a), y + 36 * Math.sin(a), 5, 0xffed9c);
          }
        }
        if (n.mode === "wind") {
          for (let i = 0; i < 3; i++) {
            const a = time * 2 + (i * Math.PI * 2) / 3;
            charm(
              "gear",
              sx(e.x) + Math.cos(a) * (e.r + 8),
              sy(e.y) + Math.sin(a) * (e.r + 8),
              26,
              -time * 4,
            );
          }
          sparks(g, sx(e.x), sy(e.y), e.r + 16, time, 0xffdf7f, busy);
        }
      }
      if (a && e.hp > 0) {
        const active = a.puppets.find((p) => p.id === a.control && p.hp > 0);
        const host = a.puppets.find((p) => p.id === a.possess && p.hp > 0);
        const soul = a.puppets.find((p) => p.id === a.soul?.to && p.hp > 0);
        const linked = a.puppets.find((p) => p.id === a.link?.to && p.hp > 0);
        for (const shop of a.shops) {
          g.fillStyle(0x533152, 0.9);
          g.fillRoundedRect(sx(shop.p.x) - 19, sy(shop.p.y) - 19, 38, 38, 6);
          g.lineStyle(2, 0xffbfdf, 0.8);
          g.strokeRoundedRect(sx(shop.p.x) - 19, sy(shop.p.y) - 19, 38, 38, 6);
        }
        if (active) {
          g.lineStyle(2, 0xf28fca, 0.84);
          g.lineBetween(sx(e.x), sy(e.y), sx(active.p.x), sy(active.p.y));
        }
        if (linked) {
          g.lineStyle(3, 0xffa3cd, 0.88);
          g.lineBetween(
            sx(s.player.x),
            sy(s.player.y),
            sx(linked.p.x),
            sy(linked.p.y),
          );
        }
        if (soul) {
          const t = Math.min(1, (a.soul?.progress ?? 0) / 0.88);
          g.lineStyle(2, 0xeab9ff, 0.52);
          g.lineBetween(sx(e.x), sy(e.y), sx(soul.p.x), sy(soul.p.y));
          g.fillStyle(0xffe5fc, 1);
          g.fillCircle(
            sx(e.x + (soul.p.x - e.x) * t),
            sy(e.y + (soul.p.y - e.y) * t),
            5,
          );
        }
        if (host) {
          g.lineStyle(3, 0xffdc79, 0.95);
          g.strokeCircle(sx(host.p.x), sy(host.p.y), 21);
          label("♛", host.p.x - 8, host.p.y - 32, "#ffe697", 18);
        }
        if (a.mode === "finale")
          for (const puppet of a.puppets)
            if (puppet.hp > 0 && !puppet.severed) {
              g.lineStyle(3, 0xffc49e, 0.83);
              g.strokeCircle(sx(puppet.p.x), sy(puppet.p.y), 25);
            }
      }
      const b = e.gardenBoss;
      if (e.hp <= 0 || !b) continue;
      if (b.kind === "mimi") {
        for (const x of b.drops)
          if (x.ttl > 0) {
            charm(
              x.kind === "bomb" ? "roll" : "candy",
              sx(x.p.x),
              sy(x.p.y),
              28,
              0.4 * Math.sin(time * 4 + x.id),
              x.reversing ? 0.66 + 0.3 * Math.sin(time * 28) : 1,
            );
            g.fillStyle(tint[x.kind], 0.88);
            g.fillCircle(sx(x.p.x), sy(x.p.y), 9);
            g.lineStyle(3, tint[x.kind], 0.98);
            g.strokeCircle(sx(x.p.x), sy(x.p.y), 14);
            if (x.kind === "poison" || x.kind === "bomb")
              label(
                x.kind === "bomb" ? "!" : "×",
                x.p.x - 5,
                x.p.y - 9,
                "#fffbd3",
                15,
              );
          }
        for (const x of b.rolls) {
          const X = sx(x.p.x),
            Y = sy(x.p.y);
          stream(
            g,
            X - x.v.x * 0.26,
            Y - x.v.y * 0.26,
            X,
            Y,
            time,
            6,
            0xff77c9,
            0.75,
            busy,
          );
          if (!charm("roll", X, Y, 38, time * 7))
            g.fillStyle(0xfa63a6, 0.9).fillCircle(X, Y, 17);
        }
        for (const x of b.pools)
          dessert(ctx, "caramel", sx(x.p.x), sy(x.p.y), x.r, x.ttl);
      } else {
        for (const x of b.trails)
          dessert(ctx, "cream", sx(x.p.x), sy(x.p.y), x.r, x.ttl);
        const ix = sx(e.x) - 25,
          iy = sy(e.y) - e.r - 40;
        g.fillStyle(0x281a2b, 0.85);
        g.fillRect(ix, iy, 50, 5);
        g.fillStyle(b.move === "stuffed" ? 0xff725b : 0xffc579, 0.95);
        g.fillRect(ix, iy, (50 * b.fullness) / 100, 5);
      }
    }
    for (const t of gardenWorldNotices(s)) {
      const x = sx(t.at.x),
        y = sy(t.at.y),
        c =
          t.key === "feast"
            ? 0xff85b8
            : t.key === "cream"
              ? 0xffe38e
              : 0xffc478;
      g.lineStyle(2, c, 0.92);
      if (t.shape === "fan" && t.aim) {
        const a = Math.atan2(t.aim.y, t.aim.x),
          half = t.key === "cream" ? 0.48 : 0.63;
        const cream = t.key === "cream";
        for (let i = 0; i < (busy ? 3 : 6); i++) {
          const angle = a + half * Math.sin(3.7 * i + time),
            u = (time * 1.8 + i * 0.218) % 1;
          const d = (cream ? u : 1 - u) * t.r;
          const X = x + Math.cos(angle) * d,
            Y = y + Math.sin(angle) * d;
          if (cream) charm("cream", X, Y, 11 + u * 20, angle, 0.85);
          else charm("candy", X, Y, 23 - u * 10, time * 5 + i, 0.91);
          glint(g, X, Y, 5, cream ? 0xfffbdb : 0xffb0ee);
        }
        g.lineStyle(2, c, 0.88).beginPath();
        g.moveTo(x, y);
        g.arc(x, y, t.r, a - half, a + half, false);
        g.closePath();
        g.strokePath();
      } else if (t.shape === "path" && t.aim)
        stream(
          g,
          x,
          y,
          x + t.aim.x * 185,
          y + t.aim.y * 185,
          time,
          7,
          0xff91ce,
          0.95,
          busy,
        );
      else {
        g.strokeCircle(x, y, t.r);
        if (s.layout06)
          paintMark06(
            g,
            x,
            y,
            t.r,
            t.key === "leap" ? "nova" : "candy",
            t.eta,
            s.time,
          );
      }
    }
  }
}

function dessert(
  { g, charm, s, busy }: Paint,
  k: "cream" | "caramel",
  x: number,
  y: number,
  r: number,
  ttl: number,
) {
  const t = s.time,
    cream = k === "cream",
    c = cream ? 0xffecc3 : 0xffad4c;
  const alpha = Math.min(0.84, 0.3 + ttl);
  if (!charm(k, x, y, r * 2.08, x * 0.17, alpha, 0.35))
    g.fillStyle(c, 0.49).fillCircle(x, y, r);
  g.lineStyle(1.5, c, 0.84).strokeCircle(x, y, r);
  for (let i = 0; i < (busy ? 2 : 5); i++) {
    const a = i * 2.4 + x,
      u = (t * 0.9 + i * 0.31) % 1,
      X = x + r * 0.62 * Math.cos(a),
      Y = y + r * 0.53 * Math.sin(a) - u * 8;
    if (cream) glint(g, X, Y, 5 * (1 - u), 0xfffce2, 1 - u);
    else g.lineStyle(1.7, 0xfff7b2, 1 - u).strokeCircle(X, Y, 1 + u * 6);
  }
}
