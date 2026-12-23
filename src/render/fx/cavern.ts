import { type Paint, fins, glint, sparks, stream, sweep } from "./brushes";
import { paintMark06 } from "../hazards06";
import { twinLinkVisible } from "../../core/cavernTwins";
import { hasCavernBossContext } from "../../core/cavernWorld";
import { cavernTell } from "../../core/cavernBoss";
import { prismPath, queenOrbit } from "../../core/cavernQueen";

export function paintCavern(ctx: Paint) {
  const { g, s, sx, sy, busy, label, view, charm } = ctx,
    time = s.time;
  if (hasCavernBossContext(s)) {
    const beam = (
      a: { x: number; y: number },
      b: { x: number; y: number },
      width: number,
      alpha: number,
    ) => {
      g.lineStyle(width, 0x99d6ff, alpha);
      g.lineBetween(sx(a.x), sy(a.y), sx(b.x), sy(b.y));
    };
    for (const e of s.enemies) {
      const boss = e.cavernBoss;
      if (!boss || e.hp <= 0 || !hasCavernBossContext(s, e.id)) continue;
      const c =
        boss.kind === "titan"
          ? 0xff9c52
          : boss.skill === "flash"
            ? 0xf69aff
            : 0x74dfff;
      if (
        boss.mode === "strike" &&
        ["charge", "bash", "flash"].includes(boss.skill)
      ) {
        const x = sx(e.x),
          y = sy(e.y);
        for (const sign of [-1, 1]) {
          const X = x - sign * boss.locked.y * e.r,
            Y = y + sign * boss.locked.x * e.r;
          stream(
            g,
            X - boss.locked.x * 61,
            Y - boss.locked.y * 61,
            X,
            Y,
            time,
            5,
            c,
            0.8,
            busy,
          );
          sparks(g, X, Y, 30, time, c, true);
        }
      }
      for (const t of cavernTell(boss)) {
        const x = sx(t.at.x),
          y = sy(t.at.y),
          k = 1 / (1 + t.time * 4);
        g.lineStyle(2, 0xffbd70, 0.95);
        if (t.end && t.kind === "capsule") {
          const X = sx(t.end.x),
            Y = sy(t.end.y),
            a = Math.atan2(Y - y, X - x),
            dx = -Math.sin(a) * t.r,
            dy = Math.cos(a) * t.r;
          g.fillStyle(c, 0.09)
            .beginPath()
            .arc(x, y, t.r, a + Math.PI / 2, a + Math.PI * 1.5, false)
            .arc(X, Y, t.r, a - Math.PI / 2, a + Math.PI / 2, false)
            .closePath()
            .fillPath()
            .strokePath();
          for (const side of [-1, 1]) {
            stream(
              g,
              x + dx * side,
              y + dy * side,
              X + dx * side,
              Y + dy * side,
              time,
              3,
              c,
              0.77,
              busy,
            );
            if (!busy)
              charm(
                "crystal",
                X + dx * side,
                Y + dy * side,
                17 + k * 9,
                a + 1.57,
                0.88,
              );
          }
          stream(g, x, y, X, Y, time, 3 + 6 * k, c, 0.54 + k * 0.42, busy);
          fins(g, x, y, X, Y, t.r, time, c, busy);
          glint(g, X, Y, 9 + k * 10, 0xfff9ba);
        } else if (t.end && t.kind === "fan") {
          const a = Math.atan2(t.end.y - t.at.y, t.end.x - t.at.x);
          g.beginPath()
            .moveTo(x, y)
            .arc(x, y, t.r, a - Math.PI / 3, a + Math.PI / 3, false)
            .closePath()
            .strokePath();
          sweep(g, x, y, t.r, a, Math.PI / 3, k, c, busy);
        } else {
          g.strokeCircle(x, y, t.r);
          if (t.kind === "shield") {
            const a = Math.atan2(boss.locked.y, boss.locked.x);
            for (let j = -2; j <= 2; j++)
              charm(
                "crystal",
                x + t.r * Math.cos(a + j * 0.45),
                y + t.r * Math.sin(a + j * 0.45),
                22,
                a + j * 0.45 + 1.57,
              );
          }
        }
      }
    }
    for (const x of s.rocks)
      if (x.cavernObstacle?.kind === "orbit") {
        const h = Math.max(0, x.cavernObstacle.hp / 94);
        if (!charm("crystal", sx(x.x), sy(x.y), x.r * 2.2, 0, 1, 3))
          g.fillStyle(0x9d61ff, 0.72).fillCircle(sx(x.x), sy(x.y), x.r);
        g.lineStyle(2, 0xf3ceff, 0.97);
        g.strokeCircle(sx(x.x), sy(x.y), x.r);
        g.lineStyle(3, 0xe9d8ff, 0.9);
        g.lineBetween(
          sx(x.x - x.r),
          sy(x.y - x.r - 6),
          sx(x.x - x.r + 2 * x.r * h),
          sy(x.y - x.r - 6),
        );
      }
    for (const z of s.zones)
      if (z.kind === "cavernPhantomSpear" && z.shape) {
        const a = z.shape.angle,
          d = z.shape.length * 0.5;
        beam(
          { x: z.x - Math.cos(a) * d, y: z.y - Math.sin(a) * d },
          { x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d },
          z.r * 2,
          z.delay > 0 ? 0.34 : 0.86,
        );
      }
    for (const e of s.enemies)
      if (e.hp > 0) {
        const twin = e.cavernTwin;
        if (twin?.leader) {
          const p = s.enemies.find((x) => x.id === twin.partner && x.hp > 0);
          if (p && twinLinkVisible(s, e, p))
            beam(
              e,
              p,
              twin.beam ? 31 : twin.tell?.kind === "beam" ? 10 : 2,
              twin.beam ? 0.9 : twin.tell?.kind === "beam" ? 0.58 : 0.34,
            );
        }
        if (twin?.phase === "solo") {
          const tint = e.kind === "narlie" ? 0x87ebff : 0xf9b1ee;
          g.lineStyle(2, tint, 0.68 + 0.22 * Math.sin(s.time * 7));
          g.strokeCircle(sx(e.x), sy(e.y), e.r + 9);
          label(
            "决意",
            e.x - 12,
            e.y + e.r + 9,
            e.kind === "narlie" ? "#a8efff" : "#ffbee9",
            12,
          );
        }
        if (twin?.tell?.kind === "leap" || twin?.tell?.kind === "bind") {
          const pt = twin.tell.point;
          g.lineStyle(3, 0xf7aee7, 0.8);
          g.strokeCircle(
            sx(pt.x),
            sy(pt.y),
            twin.tell.kind === "leap" ? 114 : 81,
          );
        }
        const q = e.cavernQueen;
        if (q && (q.tell > 0 || q.active > 0)) {
          if (q.attack === "ray" || q.attack === "orbit") {
            const paths =
              q.attack === "ray"
                ? prismPath(s, q.origin, q.direction, q.phase ? 3 : 2)
                : queenOrbit(s, e, q);
            for (const path of paths) {
              const x = sx(path.a.x),
                y = sy(path.a.y),
                X = sx(path.b.x),
                Y = sy(path.b.y);
              if (
                Math.max(x, X) < -42 ||
                Math.max(y, Y) < -42 ||
                Math.min(x, X) > view.width + 42 ||
                Math.min(y, Y) > view.height + 42
              )
                continue;
              const live = q.active > 0,
                c = q.attack === "ray" ? 0x67edff : 0xdf85ff;
              // Queen uses a 30px centre-to-segment hit test including end caps.
              const a = Math.atan2(Y - y, X - x);
              g.lineStyle(1.6, live ? 0xff978c : 0xffcc70, 0.92).fillStyle(
                c,
                live ? 0.19 : 0.065,
              );
              g.beginPath()
                .arc(x, y, 30, a + Math.PI / 2, a + 1.5 * Math.PI, false)
                .arc(X, Y, 30, a - Math.PI / 2, a + Math.PI / 2, false)
                .closePath()
                .fillPath()
                .strokePath();
              stream(
                g,
                x,
                y,
                X,
                Y,
                time * (live ? 2 : 1),
                live ? 17 : 4,
                c,
                live ? 0.98 : 0.67,
                busy,
              );
              if (!busy)
                for (const side of [-1, 1]) {
                  const dx = -Math.sin(a) * side,
                    dy = Math.cos(a) * side;
                  for (let j = 0; j < 6; j++) {
                    const u = (j + ((time * 3) % 1)) / 6,
                      d = 17 + 4 * Math.sin(u * 12 + time * 5);
                    glint(
                      g,
                      x + (X - x) * u + dx * d,
                      y + (Y - y) * u + dy * d,
                      live ? 6 : 3,
                      c,
                      0.91,
                    );
                  }
                }
              if (live && !busy) {
                const steps = Math.max(
                  5,
                  Math.ceil(Math.hypot(Y - y, X - x) / 14),
                );
                for (const sign of [-1, 1]) {
                  let px = x,
                    py = y;
                  for (let j = 1; j <= steps; j++) {
                    const u = j / steps,
                      d =
                        sign *
                        Math.sin(u * 19 - time * 12) *
                        16 *
                        Math.sin(Math.PI * u);
                    const ax = x + (X - x) * u - Math.sin(a) * d,
                      ay = y + (Y - y) * u + Math.cos(a) * d;
                    g.lineStyle(4, c, 0.56).lineBetween(px, py, ax, ay);
                    g.lineStyle(
                      1.5,
                      sign === 1 ? 0xffbcfc : 0xf6ffff,
                      0.97,
                    ).lineBetween(px, py, ax, ay);
                    px = ax;
                    py = ay;
                  }
                }
              }
              charm("crystal", X, Y, live ? 39 : 25, a + 1.57, 0.94);
              glint(
                g,
                X,
                Y,
                (live ? 23 : 10) + 3 * Math.sin(time * 20),
                0xffffee,
              );
            }
          } else {
            const pts =
              q.attack === "create"
                ? q.points
                : s.rocks.filter((r) =>
                    q.targets.includes(
                      r.crystalId ?? r.cavernObstacle?.id ?? -1,
                    ),
                  );
            g.lineStyle(3, 0xf6a5ff, 0.86);
            for (const x of pts) {
              const radius = q.attack === "create" ? 23 : 86;
              g.lineStyle(3, 0xf6a5ff, 0.86).strokeCircle(
                sx(x.x),
                sy(x.y),
                radius,
              );
              if (s.layout06)
                paintMark06(
                  g,
                  sx(x.x),
                  sy(x.y),
                  radius,
                  "frost",
                  q.tell,
                  s.time,
                );
            }
          }
        }
      }
  }
}
