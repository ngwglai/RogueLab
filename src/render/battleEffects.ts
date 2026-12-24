import { chapterOptionalParticle } from "../input/chapterDisplayPrefs";
import type { Run, Effect, Vec } from "../core/types";
import { skillEffect, FX_DEPTH } from "../data/effects";
import type { VisualPulse } from "./battleFeedback";
export type FxDraw = (
  name: string,
  p: Vec,
  width: number,
  height?: number,
  angle?: number,
  alpha?: number,
  progress?: number,
  depth?: number,
  essential?: boolean,
) => boolean;
const TRANSIENT_EFFECTS: Record<string, string> = {
  slash: "slash",
  orbit: "slash",
  fire: "starfall",
  ice: "frost",
  lance: "lance",
  ward: "shield",
  bloom: "heal",
  storm: "starfall",
  hurt: "critical",
  heal: "heal",
  shield: "shield",
  portal: "mirror",
  reflect: "mirror",
  warning: "critical",
  crystal: "frost",
  candy: "candy",
  mimicEscape: "candy",
  pickup: "hit",
  revive: "revive",
  critical: "critical",
};
export function transientEffect(kind: string): string | undefined {
  return TRANSIENT_EFFECTS[kind];
}
/** One bounded pass of painted materials. Danger outlines remain in GameScene. */
export function paintBattleEffects(
  s: Run,
  effects: readonly Effect[],
  pulses: readonly VisualPulse[],
  draw: FxDraw,
  presentation: number,
  display?: {ownOpacity:number;particles:boolean},
) {
  const p = s.player,
    t = s.time;
  // Critical player states get first access to the optional decoration budget.
  if (s.phase === "reviving")
    draw(
      "revive",
      p,
      100 + Math.min(1, presentation) * 85,
      undefined,
      -presentation * 0.8,
      0.7,
      undefined,
      9,
    );
  else if (s.phase === "dying" || s.phase === "revive")
    draw("dissolve", p, 105, undefined, presentation * 0.25, 0.5, undefined, 9);
  if (p.shield > 0 && !s.chapterTerrain04)
    draw("shield", p, 98, undefined, t * 0.12, 0.65, undefined, 9);
  if (p.dash > 0)
    draw(
      "dash",
      { x: p.x - p.dx * 30, y: p.y - p.dy * 30 },
      115,
      55,
      Math.atan2(p.dy, p.dx),
      0.8,
      undefined,
      9,
    );
  for (const z of s.zones) {
    const h=z.shape,warning=z.delay>0;
    if(z.enemy){
      if(z.kind==="beam"&&h?.kind==="bar"&&!warning)
        draw("beam",z,h.length,z.r*2,h.angle,.72,undefined,11);
      else if(!h&&z.kind==="storm")
        draw("starfall",z,z.r*1.65,undefined,t*.1,.7,undefined,7);
      continue;
    }else{
      draw(
        skillEffect(z.kind),
        z,
        z.r * 1.9,
        undefined,
        z.kind === "lance" ? 0 : t * 0.08,
        (warning ? 0.18 : 0.34)*(display?.ownOpacity??1),
        undefined,
        FX_DEPTH.ground,
      );
      if (warning && (z.kind === "fire" || z.kind === "storm"))
        draw(
          z.kind === "fire" ? "meteor" : "starfall",
          { x: z.x - 30 * z.delay, y: z.y - 110 * z.delay },
          Math.min(100, z.r),
          undefined,
          0,
          0.65*(display?.ownOpacity??1),
          undefined,
          7,
        );
    }
  }
  for (const v of pulses) {
    if(display?.particles===false&&chapterOptionalParticle(v.kind))continue;
    const progress = v.age / v.duration;
    const name =
      (
        {
          spawn: "critical",
          hit: "impact",
          level: "starfall",
          reward: "critical",
        } as Record<string, string>
      )[v.kind] || v.kind;
    draw(
      name,
      v,
      v.size * (0.8 + progress * 0.25),
      undefined,
      0,
      (1 - progress) * 0.65,
      name === "impact" ? progress : undefined,
      v.kind === "spawn" ? 1 : 7,
    );
  }
  for (const e of effects) {
    if(display?.particles===false&&chapterOptionalParticle(e.kind))continue;
    const progress = 1 - e.life / e.maxLife;
    const name = transientEffect(e.kind);
    if (name)
      draw(
        name,
        e,
        Math.min(360, e.r * 2) * (0.8 + progress * 0.2),
        undefined,
        e.kind === "slash" ? -Math.PI / 4 : progress * 0.2,
        (1 - progress) * 0.65,
        undefined,
        7,
      );
  }
  for (const e of s.enemies) {
    if (e.freeze > 0)
      draw("frost", e, e.r * 2.6, undefined, -t * 0.08, 0.45, undefined, 3);
    else if (e.burn > 0)
      draw("fireball", e, e.r * 2, undefined, -Math.PI / 2, 0.45, undefined, 3);
  }
}
