import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { Combat } from "../src/core/combat";
import { World } from "../src/core/world";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { baselineForestNumbers } from "../src/core/forestCombatGrowth";
import { FOREST_RULESET } from "../src/core/forestCombatState";
import { lunaState } from "../src/core/forestLunaState";
import { FOREST_LUNA_ID } from "../src/data/characters";
import { VISUALS, LUNA_VISUALS } from "../src/data/visuals";
import { ASSET_IDS } from "../src/services/assets";
import {
  aimPreview,
  DesktopSmartCast,
  sampleTouchAim,
  TouchCastGesture,
  lunaAdjustmentAvailable,
} from "../src/input/smartCast";
import { TouchState } from "../src/input/touchState";
import { paintForestPlayerVfx } from "../src/render/forestPlayerVfx";
import { paintLunaCharge } from "../src/render/forestLunaVfx";
const create = () => {
  const s = createRun(
    "standard",
    FOREST_LUNA_ID,
    428,
    undefined,
    "ward",
    "forest",
    FOREST_RULESET,
  );
  s.rocks = [];
  s.spawnTimer = 10;
  s.player.weaponTimers.ember = 99;
  s.player.crit = 0;
  return s;
};
const aim = (x: number, y = 0) => ({ x: 1800 + x, y: 1800 + y });
test("real desktop command stages preserve pre-confirm cancellation and same R preview/locked circle", () => {
  const s = create(),
    c = new Combat(s),
    k = new DesktopSmartCast("indicator");
  const ready = (i: 0 | 1 | 2) =>
    s.player.cooldowns[i] === 0 && !lunaAdjustmentAvailable(s, i);
  const pos = aim(400, 600);
  k.down("KeyR", false, pos, ready);
  const before = k.preview(s, pos, c.forestNumbers())!;
  expect(before).toMatchObject({ shape: "circle", radius: 250 });
  expect(
    Math.hypot(before.target.x - s.player.x, before.target.y - s.player.y),
  ).toBeCloseTo(600);
  expect(k.cancel()).toBe(true);
  k.up("KeyR", pos, ready);
  expect(k.consume().skills).toEqual([false, false, false]);
  expect(s.player.cooldowns[2]).toBe(0);
  expect(lunaState(s)?.r).toBeUndefined();
  k.down("KeyR", false, pos, ready);
  k.up("KeyR", pos, ready);
  const rel = k.consume();
  expect(rel.skills).toEqual([false, false, true]);
  c.cast(2, rel.skillAims[2]!);
  expect(lunaState(s)?.r?.center).toEqual(before.target);
  expect(lunaState(s)?.r?.radius).toBe(before.radius);
  expect(s.player.cooldowns[2]).toBe(60);
});
test("Luna Q preview uses real strip and rock clipping; R growth expands radius without range", () => {
  const s = create();
  s.rocks.push({ ...aim(300, 24), r: 10 });
  const stats = { ...baselineForestNumbers(s), attackRangeMultiplier: 1.25 };
  expect(aimPreview(s, 0, aim(400), stats)).toMatchObject({
    shape: "beam",
    radius: 290,
    width: 90,
    target: aim(290),
  });
  expect(aimPreview(s, 2, aim(880), stats)).toMatchObject({
    shape: "circle",
    radius: 312.5,
    target: aim(600),
  });
});
test("location drag is proportional; a short/tap sample uses a real nearby target even across a rock", () => {
  const s = create(),
    c = new Combat(s);
  const near = spawn(c, "crawler", aim(290))!;
  near.x = 2090;
  near.y = 1800;
  s.rocks.push({ ...aim(150), r: 16 });
  expect(
    sampleTouchAim(s, 2, { x: 1, y: 0 }, undefined, c.forestNumbers()),
  ).toEqual(aim(290));
  expect(
    sampleTouchAim(s, 2, { x: 0, y: 1 }, { x: 48, y: 0 }, c.forestNumbers()),
  ).toEqual(aim(300));
  expect(
    sampleTouchAim(s, 2, { x: 0, y: 1 }, { x: 192, y: 0 }, c.forestNumbers()),
  ).toEqual(aim(600));
});
test("touch Q separately tracks a correction, drag/cancel under another active movement finger, expiry is not a recast", () => {
  const s = create(),
    w = new World(s),
    move = new TouchState(),
    g = new TouchCastGesture();
  expect(move.begin(3)).toBe(true);
  move.move(3, 35, 0, 41);
  g.begin(7, 0, { x: 300, y: 730 });
  g.move(7, { x: 358, y: 730 }, false);
  const confirm = g.release(7, true, true)!;
  const step = (q?: { x: number; y: number }) =>
    w.step(1 / 60, {
      ...move.vector,
      aim: aim(620),
      forestQStick: { steer: q },
    });
  expect(confirm).toMatchObject({ slot: 0, drag: { x: 58, y: 0 } });
  const ni = sampleTouchAim(
    s,
    0,
    move.vector,
    confirm.direction,
    w.forestNumbers(),
  );
  w.step(1 / 60, { ...move.vector, aim: ni, skills: [true], skillAims: [ni] });
  expect(lunaAdjustmentAvailable(s, 0)).toBe(true);
  expect(lunaState(s)!.q!.angle).toBe(0);
  expect(s.player.cooldowns[0]).toBe(7);
  g.begin(7, 0, { x: 300, y: 730 }, true);
  g.move(7, { x: 319, y: 580 }, true);
  expect(g.release(7, true, true)).toBeUndefined();
  step();
  expect(lunaState(s)!.q!.angle).toBe(0);
  g.begin(9, 0, { x: 300, y: 730 }, true);
  g.move(9, { x: 300, y: 640 }, false);
  const redirect = g.release(9, true, true)!;
  expect(redirect).toMatchObject({
    slot: 0,
    drag: { x: 0, y: -90 },
    correction: true,
  });
  const before = s.player.x;
  step(redirect.drag);
  expect(s.player.x).toBeGreaterThan(before);
  expect(s.player.cooldowns[0]).toBeLessThan(7);
  expect(lunaState(s)!.q!.angle).toBeCloseTo(-Math.PI / 2, 12);
  expect(w.poseEvents.cast).toBe(1);
  g.begin(12, 0, { x: 300, y: 730 }, true);
  g.move(12, { x: 300, y: 640 }, false);
  for (let i = 0; i < 52; i++) step();
  expect(lunaAdjustmentAvailable(s, 0)).toBe(false);
  expect(g.release(12, true, true)?.correction).toBe(true);
  expect(w.poseEvents.cast).toBe(1);
});
test("active release uses an uncancelled temporary aim without mutating the committed turn before the deadline", () => {
  const s = create(),
    c = new Combat(s);
  c.cast(0, aim(500));
  const direct = lunaState(s)!.q!.angle;
  const preview = aim(0, 600);
  s.time = 0.3;
  c.auto(1 / 60, preview);
  expect(lunaState(s)!.q!.angle).toBe(direct);
  expect(c.lunaRelease).toBeUndefined();
  s.time = 0.8;
  c.auto(1 / 60, preview);
  expect(c.lunaRelease?.angle).toBeCloseTo(Math.PI / 2);
  expect(lunaState(s)!.q).toBeUndefined();
});
test("Q/R charge particles without projected guides survive low quality; actual impact remains one independent pose event", () => {
  const s = create(),
    c = new Combat(s);
  c.cast(0, aim(430));
  c.cast(2, aim(600));
  const before = JSON.stringify(s);
  let draw: Record<string, unknown[][]> = {};
  const painter = new Proxy(
    {},
    {
      get:
        (_obj, key) =>
        (...args: unknown[]) => {
          (draw[String(key)] ??= []).push(args);
          return painter;
        },
    },
  ) as unknown as Parameters<typeof paintLunaCharge>[0];
  for (const high of [false, true]) {
    draw = {};
    paintLunaCharge(
      painter,
      s,
      c.forestNumbers(),
      (x) => x,
      (y) => y,
      undefined,
      high,
    );
    expect(draw.strokeCircle).toBeUndefined();
    expect(draw.strokePath).toBeUndefined();
    expect(draw.fillTriangle.some(([x])=>Math.abs(Number(x)-1800)<50)).toBe(true);
    expect(draw.fillTriangle.some(([x])=>Math.abs(Number(x)-2400)<50)).toBe(true);
    expect(lunaState(s)?.r).toMatchObject({center:{x:2400,y:1800},radius:250});
    expect(JSON.stringify(s)).toBe(before);
  }
  s.time = 0.8;
  c.auto(1 / 60);
  expect(c.lunaRelease).toMatchObject({ at: 0.8, angle: 0 });
  const results = [...c.effects];
  expect(
    paintForestPlayerVfx(
      painter,
      s,
      results,
      (x) => x,
      (y) => y,
      "low",
    ),
  ).toBe(1);
  expect(JSON.stringify(s)).not.toBe(before);
});
test("normal preload excludes the experiment, whose art ships only in the private build", () => {
  expect(
    Object.keys(VISUALS).some(
      (id) => id.includes("forest-luna") || id.startsWith("skill.forest.luna."),
    ),
  ).toBe(false);
  expect(Object.keys(LUNA_VISUALS)).toHaveLength(10);
  expect(ASSET_IDS.some((a)=>a.id.includes("forest-luna"))).toBe(false);
  for (const name of Object.values(LUNA_VISUALS)) {
    expect(name.startsWith("experimental-roles/luna/")).toBe(true);
    expect(
      readFileSync(new URL("../qa/assets/" + name, import.meta.url)).length,
    ).toBeGreaterThan(150);
  }
});
