import type { Run, Vec } from "../core/types";
import { LIMITS } from "../data/content";
import { FOREST_LUNA_ID } from "../data/characters";
import { fixedRangePoint } from "../core/attackGeometry";
import { lunaAimBeam } from "../core/forestLuna";
import { lunaState } from "../core/forestLunaState";
import { selectTarget } from "../core/targeting";
import {
  forestAttackRadius,
  baselineForestNumbers,
  type ForestNumbers,
} from "../core/forestCombatGrowth";
import { forestSkill, type ForestSkillSlot } from "../data/forestSkills";
import { touchAim } from "./touchState";
export type DesktopCastMode = "instant" | "indicator";
export type AimSlot = ForestSkillSlot | "dash";
export type AimPreview = {
  slot: AimSlot;
  shape: "fan" | "circle" | "direction" | "beam";
  width?: number;
  origin: Vec;
  target: Vec;
  radius: number;
  halfAngle?: number;
};
const controls = { KeyQ: 0, KeyE: 1, KeyR: 2 } as const;
const finite = (v: Vec) => Number.isFinite(v.x) && Number.isFinite(v.y);
const delta = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y });
const head = (r: Run) => ({ x: r.player.dx, y: r.player.dy });
function unit(v: Vec, f: Vec = { x: 1, y: 0 }): Vec {
  const d = Math.hypot(v.x, v.y);
  if (d > 1e-6 && Number.isFinite(d)) return { x: v.x / d, y: v.y / d };
  const q = Math.hypot(f.x, f.y);
  return q > 1e-6 && Number.isFinite(q)
    ? { x: f.x / q, y: f.y / q }
    : { x: 1, y: 0 };
}
export const dashDirection = (r: Run, m: Vec, d?: Vec) => unit(d ?? m, head(r));
export function desktopDashAim(r: Run, m: Vec, point: Vec) {
  return Math.hypot(m.x, m.y) > 1e-6
    ? unit(m)
    : unit(delta(point, r.player), head(r));
}
export function forestCastRange(r: Run, slot: number, n?: ForestNumbers) {
  const f = forestSkill(r, slot);
  return f?.range ? f.aim === "area" ? f.range : forestAttackRadius(r, f.range, n) : 0;
}
export function aimPreview(
  r: Run,
  slot: AimSlot,
  point: Vec,
  n?: ForestNumbers,
): AimPreview | undefined {
  if (!finite(point)) return;
  const p = r.player,
    origin = { x: p.x, y: p.y };
  if (slot === "dash") {
    const v = unit(delta(point, p), head(r)),
      radius = 0.18 * 4 * (n?.speed ?? p.speed);
    return {
      slot,
      shape: "direction",
      origin,
      target: { x: p.x + v.x * radius, y: p.y + v.y * radius },
      radius,
    };
  }
  const f = forestSkill(r, slot);
  if (!f) return;
  if (f.aim === "direction" && r.character === FOREST_LUNA_ID && slot === 0) {
    const b=lunaAimBeam(r,point,n??baselineForestNumbers(r));
    return {slot,shape:"beam",origin,
      target:{x:origin.x+b.length*Math.cos(b.angle),y:origin.y+b.length*Math.sin(b.angle)},
      radius:b.length,width:b.width};
  }
  if (f.aim === "direction") {
    const radius = forestCastRange(r, slot, n),
      d = unit(delta(point, p), head(r));
    return {
      slot,
      shape: "fan",
      origin,
      target: { x: p.x + radius * d.x, y: p.y + radius * d.y },
      radius,
      halfAngle: (f.arc ?? 0) / 2,
    };
  }
  if (f.radius)
    return {
      slot,
      shape: "circle",
      origin,
      target: f.aim === "area" ? fixedRangePoint(origin,point,forestCastRange(r,slot,n),LIMITS.world) : origin,
      radius: forestAttackRadius(r, f.radius, n),
    };
}
export function sampleTouchAim(
  r: Run,
  slot: ForestSkillSlot,
  m: Vec,
  drag?: Vec,
  n?: ForestNumbers,
): Vec {
  const f = forestSkill(r, slot),
    p = r.player;
  if (!f)
    return touchAim(
      r,
      r.player.skills[slot],
      drag ? { x: p.x + drag.x, y: p.y + drag.y } : undefined,
      m,
    );
  if (f.aim === "self") return { x: p.x, y: p.y };
  const radius = forestCastRange(r, slot, n);
  if (!drag) {
    if (f.aim === "area") {
      // A ground-targeted spell can legitimately affect enemies across occluders, unlike a
      // direction shot. Choose a living center in range without looking beyond the circle.
      let best:Run["enemies"][number]|undefined,d0=radius;
      for(const enemy of r.enemies) {
        const d=Math.hypot(enemy.x-p.x,enemy.y-p.y);
        if(enemy.hp>0&&(d<d0||(d===d0&&(!best||enemy.id<best.id)))){best=enemy;d0=d;}
      }
      if(best)return {x:best.x,y:best.y};
    } else {
      const t = selectTarget(r, "bow", radius + 0.0001);
      if (t) return { x: t.x, y: t.y };
    }
  }
  const v = unit(drag ?? m, head(r));
  const distance=f.aim==="area" && drag ? Math.min(1,Math.hypot(drag.x,drag.y)/TOUCH_AREA_FULL_DRAG)*radius : radius;
  return { x: p.x + v.x * distance, y: p.y + v.y * distance };
}
export class DesktopSmartCast {
  private pressed = new Set<ForestSkillSlot>();
  private pending: ForestSkillSlot[] = [];
  private commands = new Map<ForestSkillSlot, Vec>();
  constructor(public mode: DesktopCastMode = "instant") {}
  configure(mode?: DesktopCastMode) {
    const next = mode === "indicator" ? "indicator" : "instant";
    if (next !== this.mode) this.reset();
    this.mode = next;
  }
  down(
    code: string,
    repeat: boolean,
    aim: Vec,
    ready: (slot: ForestSkillSlot) => boolean,
  ) {
    const slot = controls[code as keyof typeof controls];
    if (slot === undefined) return false;
    if (repeat || this.pressed.has(slot)) return true;
    this.pressed.add(slot);
    if (!ready(slot) || !finite(aim)) return true;
    if (this.mode === "instant") this.commands.set(slot, { ...aim });
    else this.pending.push(slot);
    return true;
  }
  up(code: string, aim: Vec, ready: (slot: ForestSkillSlot) => boolean) {
    const slot = controls[code as keyof typeof controls];
    if (slot === undefined) return false;
    this.pressed.delete(slot);
    if (this.pending.includes(slot)) {
      this.pending = this.pending.filter((i) => i !== slot);
      if (ready(slot) && finite(aim)) this.commands.set(slot, { ...aim });
    }
    return true;
  }
  cancel() {
    const had = this.pending.length > 0;
    this.pending.length = 0;
    return had;
  }
  reset() {
    this.pressed.clear();
    this.pending.length = 0;
    this.commands.clear();
  }
  preview(r: Run, aim: Vec, n?: ForestNumbers) {
    const slot = this.pending.at(-1);
    return slot === undefined ? undefined : aimPreview(r, slot, aim, n);
  }
  consume() {
    const skills = [false, false, false],
      skillAims: (Vec | undefined)[] = [];
    for (const [slot, v] of this.commands) {
      skills[slot] = true;
      skillAims[slot] = v;
    }
    this.commands.clear();
    return { skills, skillAims };
  }
}
export const TOUCH_AIM_DEAD_ZONE = 11;
export const TOUCH_AREA_FULL_DRAG = 96;
export const lunaAdjustmentAvailable = (run:Run,slot:AimSlot) => slot===0 && !!lunaState(run)?.q;
export class TouchCastGesture {
  held?: { id: number; slot: AimSlot; start: Vec; shift: Vec; cancel: boolean; correction?: true };
  begin(id: number, slot: AimSlot, at: Vec, correction = false) {
    if (this.held || !finite(at)) return false;
    this.held = {
      id,
      slot,
      start: { ...at },
      shift: { x: 0, y: 0 },
      cancel: false,
      ...(correction ? {correction: true as const} : {}),
    };
    return true;
  }
  move(id: number, at: Vec, cancel: boolean) {
    if (this.held?.id !== id || !finite(at)) return false;
    this.held.shift = delta(at, this.held.start);
    this.held.cancel = cancel;
    return true;
  }
  release(id: number, pointerUp: boolean, includeRawDrag = false) {
    const a = this.held;
    if (!a || a.id !== id) return;
    this.held = undefined;
    if (!pointerUp || a.cancel) return;
    const valid = Math.hypot(a.shift.x, a.shift.y) >= TOUCH_AIM_DEAD_ZONE;
    return {
      slot: a.slot,
      direction: valid ? unit(a.shift) : undefined,
      ...(valid && includeRawDrag ? { drag: {...a.shift} } : {}),
      ...(a.correction ? { correction: true as const } : {}),
    };
  }
  reset() {
    this.held = undefined;
  }
}
