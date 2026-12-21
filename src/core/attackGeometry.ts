import { segmentDistance } from "./math";
import type { Vec, Zone } from "./types";
export function zoneContains(z: Zone, p: Vec, padding = 16) {
  const dx = p.x - z.x,
    dy = p.y - z.y,
    a = z.shape?.angle || 0;
  if (z.shape?.kind === "bar") {
    const x = dx * Math.cos(a) + dy * Math.sin(a),
      y = -dx * Math.sin(a) + dy * Math.cos(a);
    return (
      Math.hypot(
        Math.max(0, Math.abs(x) - z.shape.length / 2),
        Math.max(0, Math.abs(y) - z.r),
      ) <= padding
    );
  }
  if (z.shape?.kind === "fan") {
    const d = Math.hypot(dx, dy),
      delta = Math.atan2(
        Math.sin(Math.atan2(dy, dx) - a),
        Math.cos(Math.atan2(dy, dx) - a),
      );
    if (d <= z.r && Math.abs(delta) <= z.shape.halfAngle) return true;
    if (Math.abs(delta) <= z.shape.halfAngle && Math.abs(d - z.r) <= padding)
      return true;
    return [-1, 1].some((sign) => {
      const angle = a + sign * z.shape!.halfAngle;
      return (
        segmentDistance(p, z, {
          x: z.x + Math.cos(angle) * z.r,
          y: z.y + Math.sin(angle) * z.r,
        }) <= padding
      );
    });
  }
  return Math.hypot(dx, dy) < z.r + padding;
}

export function segmentCircleTime(a: Vec, b: Vec, c: Vec, r: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    x = a.x - c.x,
    y = a.y - c.y;
  const start = x * x + y * y - r * r;
  if (start <= 0) return 0;
  const len = dx * dx + dy * dy,
    pr = x * dx + y * dy;
  if (!len || pr >= 0) return;
  const dis = pr * pr - len * start;
  if (dis < 0) return;
  const t = (-pr - Math.sqrt(dis)) / len;
  return t >= 0 && t <= 1 ? t : undefined;
}
export function fanContains(
  origin: Vec,
  radius: number,
  aim: number,
  half: number,
  target: Vec,
  pad = 0,
) {
  const x = target.x - origin.x,
    y = target.y - origin.y,
    d = Math.hypot(x, y);
  if (d > radius + pad) return false;
  if (d <= pad || half >= Math.PI) return true;
  const diff = Math.atan2(
    Math.sin(Math.atan2(y, x) - aim),
    Math.cos(Math.atan2(y, x) - aim),
  );
  if (Math.abs(diff) <= half) return true;
  const a = aim + Math.sign(diff) * half;
  return (
    segmentDistance(target, origin, {
      x: origin.x + radius * Math.cos(a),
      y: origin.y + radius * Math.sin(a),
    }) <= pad
  );
}

// A flat-ended forward strip. Padding intersects object hit circles (true corner distance,
// rather than separately expanding both axes and admitting phantom corner hits).
export type Beam = { origin: Vec; angle: number; length: number; width: number };
export type BeamObstacle = Vec & { r: number };
export function beamAxes(beam: Beam, p: Vec) {
  const x = p.x - beam.origin.x, y = p.y - beam.origin.y;
  const c = Math.cos(beam.angle), s = Math.sin(beam.angle);
  return { along: x*c + y*s, across: y*c - x*s };
}
export function beamContains(beam: Beam, p: Vec, pad = 0) {
  const a = beamAxes(beam, p);
  return Math.hypot(
    Math.max(0, -a.along, a.along - beam.length),
    Math.max(0, Math.abs(a.across) - beam.width / 2),
  ) <= pad + 1e-8;
}
export function beamLimit(beam: Beam, obstacles: readonly BeamObstacle[]) {
  let length = beam.length;
  for (const o of obstacles) {
    const a = beamAxes(beam, o), across = Math.max(0, Math.abs(a.across) - beam.width / 2);
    if (across > o.r) continue;
    const cross = Math.sqrt(Math.max(0, o.r * o.r - across * across));
    if (a.along + cross < 0) continue;
    length = Math.min(length, Math.max(0, a.along - cross));
  }
  return length;
}
export function fixedRangePoint(origin: Vec, aim: Vec, range: number, world: number) {
  const dx=aim.x-origin.x,dy=aim.y-origin.y,d=Math.hypot(dx,dy);
  if(!Number.isFinite(d)||!d)return {...origin};
  let k=Math.min(1,range/d);
  if(dx)k=Math.min(k, ((dx>0?world:0)-origin.x)/dx);
  if(dy)k=Math.min(k, ((dy>0?world:0)-origin.y)/dy);
  return {x:origin.x+dx*k,y:origin.y+dy*k};
}
