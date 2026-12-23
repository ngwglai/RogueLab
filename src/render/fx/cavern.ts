import { type Paint, glint, sparks, stream, sweep } from "./brushes";
import { paintMark06 } from "../hazards06";
import { twinLinkVisible } from "../../core/cavernTwins";
import { hasCavernBossContext } from "../../core/cavernWorld";
import { cavernTell } from "../../core/cavernBoss";
import { prismPath, queenOrbit } from "../../core/cavernQueen";

export function paintCavern(ctx: Paint) {
  const { g, s, sx, sy, busy, label, view, charm } = ctx,
    time = s.time;
  if (hasCavernBossContext(s)) {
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
        const X = x - boss.locked.x * e.r,
          Y = y - boss.locked.y * e.r;
        for (let i = 0; i < 4; i++) {
          const d = (time * 3 + i * 0.25) % 1;
          charm(
            boss.kind === "titan" ? "rock" : "ice",
            X - boss.locked.x * d * 79,
            Y - boss.locked.y * d * 79,
            42 * (1 - d) + 11,
            i,
            0.87 * (1 - d),
          );
        }
        sparks(g, X, Y, 36, time, c, true);
      }
      for (const t of cavernTell(boss)) {
        const x = sx(t.at.x),
          y = sy(t.at.y),
          k = 1 / (1 + t.time * 4);
        if (t.end && t.kind === "capsule") {
          const a = Math.atan2(t.end.y - t.at.y, t.end.x - t.at.x);
          const titan = boss.kind === "titan";
          const material = titan
            ? "rock"
            : boss.skill === "flash"
              ? "spear"
              : boss.skill === "guard"
                ? "wing"
                : "ice";
          const X = x + Math.cos(a) * boss.r,
            Y = y + Math.sin(a) * boss.r;
          charm(
            material,
            X,
            Y + (titan ? 17 : 0),
            boss.r * (1.2 + 0.8 * k),
            material === "spear" ? a : 0,
            0.96,
            4,
          );
          sparks(g, X, Y, boss.r, time, c, busy);
        } else if (t.end && t.kind === "fan") {
          const a = Math.atan2(t.end.y - t.at.y, t.end.x - t.at.x);
          sweep(g, x, y, t.r, a, Math.PI / 3, k, c, busy);
        } else {
          if (t.kind === "circle")
            charm(
              boss.kind === "titan" ? "rock" : "ice",
              x,
              y,
              Math.min(116, t.r * (0.75 + k)),
              0,
              0.7 + 0.3 * k,
            );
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
          d = (z.delay > 0 ? -0.32 : 0.22) * z.shape.length;
        charm(
          "spear",
          sx(z.x) + d * Math.cos(a),
          sy(z.y) + d * Math.sin(a),
          z.r * 3,
          a,
          0.94,
          6,
        );
      }
    for (const e of s.enemies)
      if (e.hp > 0) {
        const twin = e.cavernTwin;
        if (twin?.leader) {
          const p = s.enemies.find((x) => x.id === twin.partner && x.hp > 0);
          if (p && twinLinkVisible(s, e, p) && twin.beam)
            stream(
              g,
              sx(e.x),
              sy(e.y),
              sx(p.x),
              sy(p.y),
              time,
              30,
              0x99d6ff,
              0.93,
              busy,
            );
        }
        if (twin?.phase === "solo") {
          const tint = e.kind === "narlie" ? 0x87ebff : 0xf9b1ee;
          sparks(g, sx(e.x), sy(e.y), e.r + 10, time, tint, busy);
          label(
            "决意",
            e.x - 12,
            e.y + e.r + 9,
            e.kind === "narlie" ? "#a8efff" : "#ffbee9",
            12,
          );
        }
        const q = e.cavernQueen;
        if (q && (q.tell > 0 || q.active > 0)) {
          if (q.attack === "ray" || q.attack === "orbit") {
            if (q.active <= 0) {
              charm(
                "crystal",
                sx(e.x),
                sy(e.y) - e.r,
                46 + 12 * Math.sin(time * 9),
                0,
                0.95,
                4,
              );
              sparks(g, sx(e.x), sy(e.y) - e.r, 53, time, 0x86ecff, busy);
              continue;
            }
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
              // The glow is part of the live beam, never a preview or a boundary.
              for (const [width, alpha] of [
                [57, 0.12],
                [41, 0.28],
                [28, 0.47],
              ])
                g.lineStyle(width, c, alpha).lineBetween(x, y, X, Y);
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
              charm(
                "ice",
                sx(x.x),
                sy(x.y),
                Math.min(96, radius * 1.6),
                0,
                0.9,
              );
              paintMark06(g, sx(x.x), sy(x.y), radius, "frost", q.tell, s.time);
            }
          }
        }
      }
  }
}
