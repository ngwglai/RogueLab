// Bosses keep their authored phase machines. This layer covers the approach and the space
// between named moves in the complete expedition only; legacy/samples and cross-map challenges stay exact.
import type { Combat } from "./combat";
import type { Enemy, Run } from "./types";
import { pursuit04 } from "./chapterNavigation04";
import {
  terrainMove04,
  terrainSegmentClear04,
  terrainBoundaryPath04,
} from "./chapterTerrain04";
import { distance, unit } from "./math";

type Role = "duelist" | "keeper" | "skirmisher";
type Profile = readonly [
  role: Role,
  range: number,
  cadence: number,
  pace: number,
  hpScale: number,
];
export const profiles = {
  warden: ["keeper", 150, 3.35, 114, 1.12],
  wolfKing: ["duelist", 125, 2.75, 165, 3.45],
  witch: ["skirmisher", 285, 3.35, 128, 1.65],
  flora: ["keeper", 270, 3.15, 105, 1.8],
  titan: ["duelist", 138, 3.6, 134, 1.14],
  alice: ["duelist", 144, 3.05, 150, 2.48],
  narlie: ["skirmisher", 280, 3.65, 120, 3.0],
  noya: ["duelist", 146, 3.75, 138, 3.0],
  crystalQueen: ["keeper", 260, 3.15, 118, 4.2],
  mimi: ["skirmisher", 232, 3.6, 122, 1.0],
  pudding: ["duelist", 146, 3.6, 119, 1.05],
  nicole: ["skirmisher", 245, 3.0, 144, 2.6],
  aili: ["keeper", 268, 3.4, 109, 2.15],
  eina: ["keeper", 275, 3.65, 115, 1.0],
  shion: ["keeper", 260, 3.5, 113, 1.05],
  mia: ["skirmisher", 229, 3.25, 142, 1.75],
  selena: ["keeper", 250, 3.25, 123, 1.68],
} as const satisfies Record<string, Profile>;
type Id = keyof typeof profiles;
export function expeditionProfile(s: Run, e: Enemy): Profile | undefined {
  return s.layout06 &&
    s.chapterEdition === "chapters-complete-v1" &&
    e.bossOrdinal &&
    e.bossOrdinal <= 4 &&
    Object.hasOwn(profiles, e.kind)
    ? profiles[e.kind as Id]
    : undefined;
}
// A physical guard catches an opening burst and sustained focus. Small/ordinary attacks pass
// in full until pressure exceeds the guard threshold; overdrive ALWAYS goes through, even the
// very first frame. This is not minimum lifetime, invulnerability or an adaptive player-DPS model.
export function expeditionGuard(s: Run, e: Enemy, damage: number) {
  if (
    !(damage > 0) ||
    !expeditionProfile(s, e) ||
    !e.bossOrdinal ||
    (e.bossOrdinal < 2 && e.kind !== "warden" && e.kind !== "titan")
  )
    return damage;
  const q = (e.bossGuard117 ??= { at: s.time, spent: 0 });
  const elapsed = Math.max(0, s.time - q.at);
  const recover =
    elapsed * e.maxHp * [0.009, 0.013, 0.011, 0.01][e.bossOrdinal - 1];
  q.at = s.time;
  q.spent = Math.max(0, q.spent - recover);
  const cap = e.maxHp * 0.065,
    free = Math.min(damage, Math.max(0, cap - q.spent));
  q.spent = Math.min(cap, q.spent + damage);
  const open =
    e.cavernBoss?.weak ||
    e.cavernTwin?.weakened ||
    e.gardenAili?.weak ||
    e.forestBoss?.weak;
  const leak =
    open && open > 0 ? 0.68 : [0.15, 0.27, 0.23, 0.19][e.bossOrdinal - 1];
  // A second, fast-decaying surge pool softens exceptional high-roll combos but leaves
  // ordinary swings alone. Integrating the curve makes ten projectiles in the same
  // frame equivalent to one hit of the same total. There is NO cap on a lethal hit.
  const surge = (q.surge ?? 0) * Math.exp(-elapsed),
    capacity = e.maxHp * 0.034;
  const overflow = damage - free,
    next = surge + overflow;
  const curve = (n: number) =>
    n <= capacity
      ? n
      : capacity + capacity * Math.log1p((n - capacity) / capacity);
  q.surge = next;
  const retained = curve(next) - curve(surge);
  return (
    free +
    leak *
      (open && open > 0
        ? 0.42 * overflow + 0.58 * retained
        : 0.08 * overflow + 0.92 * retained)
  );
}
export function applyExpeditionVitals(s: Run, e: Enemy) {
  const p = expeditionProfile(s, e);
  if (!p) return;
  e.maxHp *= p[4];
  e.hp = e.maxHp;
  // Two full authored attack streams now overlap for much longer. Keep the duet's
  // timing, volleys and partner mechanics but avoid making one missed dodge a death spiral.
  if (e.cavernTwin) e.damage *= 0.54;
}
export function committed(e: Enemy) {
  return !!(
    e.dashPattern ||
    e.forestBoss?.rooted ||
    e.forestBoss?.orbit ||
    (e.cavernBoss && e.cavernBoss.mode !== "ready") ||
    e.cavernTwin?.tell ||
    e.cavernTwin?.beam ||
    (e.cavernQueen && (e.cavernQueen.tell > 0 || e.cavernQueen.active > 0)) ||
    e.gardenBoss?.move ||
    (e.gardenNicole && e.gardenNicole.mode !== "hunt") ||
    (e.gardenAili &&
      (e.gardenAili.mode !== "free" ||
        e.gardenAili.possess ||
        e.gardenAili.soul)) ||
    (e.castleBoss?.kind === "eina" && e.castleBoss.aim) ||
    (e.castleBoss?.kind === "shion" &&
      (e.castleBoss.movement === "rest" || e.castleBoss.solo)) ||
    (e.castleLate?.kind === "mia" && e.castleLate.switch) ||
    (e.castleLate?.kind === "selena" &&
      (e.castleLate.pending ||
        e.castleLate.wave ||
        e.castleLate.finale === "chant"))
  );
}
/** Saved cadence tracks active simulation dt. No game RNG, clocks or phases shared between bosses. */
export function stepExpeditionPressure(c: Combat, e: Enemy, dt: number) {
  const s = c.s,
    profile = expeditionProfile(s, e);
  if (!profile || dt <= 0) return;
  const [role, range, cadence, pace] = profile,
    p = s.player;
  const state = (e.bossFootwork117 ??= {
    cool: 1.4 + (e.id % 11) * 0.09,
    turn: e.id % 2,
  });
  state.cool = Math.max(0, state.cool - dt);
  if (committed(e)) return;
  const d = distance(e, p),
    n = unit(p.x - e.x, p.y - e.y),
    side = state.turn % 2 ? 1 : -1;
  const steer = pursuit04(s, e),
    far = d > range + 70;
  const close = d < range - 55;
  const move =
    steer ??
    (far
      ? n
      : unit(
          (close ? -n.x * 0.85 : 0) - n.y * side,
          (close ? -n.y * 0.85 : 0) + n.x * side,
        ));
  const speed = pace * (e.slow > 0 ? 0.48 : 1) * (steer || far ? 1 : 0.48);
  // The twins already pursue, retake spacing and move during their own combo.
  // Do not double their native approach when the melee fighter has entered striking range.
  const footwork = e.cavernTwin
    ? role === "duelist" && !far
      ? 0.15
      : 0.48
    : 1;
  terrainMove04(
    s,
    e,
    move.x * speed * dt * footwork,
    move.y * speed * dt * footwork,
    e.r,
    s.rocks,
  );
  if (e.cavernBoss) e.cavernBoss.pos = { x: e.x, y: e.y };
  if (
    state.cool > 0 ||
    d > 880 ||
    !terrainBoundaryPath04(s, e, p, 5) ||
    !terrainSegmentClear04(e, p, 5, s.rocks)
  )
    return;
  // Don't stack several new simultaneous volleys when an old boss is still on the field.
  const blocking = s.enemies.some(
    (x) =>
      x !== e &&
      x.hp > 0 &&
      x.bossFootwork117 &&
      (x.bossFootwork117.last ?? -100) > s.time - 0.75,
  );
  if (blocking) return;
  const phase = e.hp / e.maxHp < 0.42;
  const lead = role === "skirmisher" ? 65 : role === "duelist" ? 24 : 42;
  const a = Math.atan2(p.y + p.dy * lead - e.y, p.x + p.dx * lead - e.x),
    speedShot = role === "duelist" ? 290 : role === "skirmisher" ? 258 : 225;
  const offsets =
    role === "keeper"
      ? phase
        ? [-0.29, 0, 0.29]
        : [-0.15, 0.15]
      : role === "skirmisher"
        ? phase
          ? [-0.14, 0.14]
          : [0]
        : [0];
  const origin = { x: e.x, y: e.y };
  let fired = false;
  for (const offset of offsets) {
    const dir = { x: Math.cos(a + offset), y: Math.sin(a + offset) };
    fired =
      c.shoot(
        origin,
        dir,
        e.damage * (e.bossOrdinal === 1 ? 0.2 : e.cavernTwin ? 0.29 : 0.34),
        "enemy",
        e.kind,
        true,
        {
          vx: dir.x * speedShot,
          vy: dir.y * speedShot,
          r: role === "duelist" ? 9 : 7,
          life: 4.2,
          motion: {
            owner: e.id,
            wait: role === "duelist" ? 0.68 : 0.72,
            track: 0,
            turn: 0,
            bounces: 0,
          },
        },
      ) || fired;
  }
  if (fired) {
    state.turn++;
    state.last = s.time;
    state.cool = cadence * (phase ? 0.87 : 1) + (state.turn % 3) * 0.13;
  } else state.cool = 0.4;
}

/** Optional additive state: old snapshots continue without synthetic damage or firing credit. */
export function validExpeditionPressure(s: Run, e: Enemy) {
  const f = e.bossFootwork117,
    g = e.bossGuard117;
  if (f === undefined && g === undefined) return true;
  if (!expeditionProfile(s, e)) return false;
  const validTime = (v: number) =>
    Number.isFinite(v) && v >= 0 && v <= s.time + 0.001;
  return (
    (f === undefined ||
      (!!f &&
        Number.isFinite(f.cool) &&
        f.cool >= 0 &&
        f.cool < 8 &&
        Number.isSafeInteger(f.turn) &&
        f.turn >= 0 &&
        (f.last === undefined || validTime(f.last)))) &&
    (g === undefined ||
      (!!g &&
        validTime(g.at) &&
        Number.isFinite(g.spent) &&
        g.spent >= 0 &&
        g.spent <= e.maxHp * 0.066 &&
        (g.surge === undefined || (Number.isFinite(g.surge) && g.surge >= 0)) &&
        (g.cueAt === undefined || validTime(g.cueAt))))
  );
}
