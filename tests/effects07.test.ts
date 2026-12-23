import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { EFFECT_SHEETS, EFFECT_VISUALS } from "../src/data/effects";
import { frames, commonFrame, atlasTasks } from "../src/render/fx/atlas";
import { artTasks } from "../src/render/prepareArt";
import manifest from "../src/render/fx/common.json";
import { fins, sparks, stream, sweep, type G } from "../src/render/fx/brushes";
import type Phaser from "phaser";

const hash = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const textures = {
  exists: () => false,
} as unknown as Phaser.Textures.TextureManager;
it("packed effects track their source files and preserve ordered impact frames", () => {
  expect(Object.keys(manifest.frames).sort()).toEqual(
    Object.keys(EFFECT_VISUALS).sort(),
  );
  const slots: number[] = [];
  for (const [key, meta] of Object.entries(manifest.frames)) {
    expect(hash("public/assets/" + EFFECT_VISUALS[key])).toBe(meta.sha);
    expect(meta.count).toBe(EFFECT_SHEETS[key]?.frames ?? 1);
    for (let i = 0; i < meta.count; i++) slots.push(commonFrame(key, i)!);
    expect(commonFrame(key, -1)).toBeUndefined();
    expect(commonFrame(key, meta.count)).toBeUndefined();
  }
  expect(slots).toEqual(Array.from({ length: 28 }, (_, i) => i));
  expect(hash("qa/assets/fx/common.webp")).toBe(manifest.sha);
  expect(commonFrame("vfx.unknown")).toBeUndefined();
  expect(commonFrame("toString")).toBeUndefined();
});
it("uses two sheets at startup, never on repeated encounter changes", () => {
  vi.stubEnv("MODE", "chapter-complete");
  vi.stubEnv("VITE_CHAPTER_EDITION", "chapters-complete-v1");
  try {
    const tasks = artTasks(textures);
    expect(
      tasks.filter((t) => t.name.startsWith("assets/fx/")).map((t) => t.name),
    ).toEqual(atlasTasks(textures).map((t) => t.name));
    expect(tasks.some((t) => t.name.includes("v1.9.0/effects/"))).toBe(false);
    expect(
      artTasks(textures, false, false, false, new Set(["vfx.impact"])),
    ).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
it("all charm cells and common frames fit their WebP canvases", () => {
  expect(Object.values(frames)).toEqual(
    Array.from({ length: 32 }, (_, i) => i),
  );
  for (const [path, w, h] of [
    ["charms", 512, 1024],
    ["common", 1372, 784],
  ] as const) {
    const b = readFileSync("qa/assets/fx/" + path + ".webp");
    expect(b.toString("ascii", 12, 16)).toBe("VP8X");
    expect(b[20] & 16).toBe(16);
    expect([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]).toEqual([w, h]);
  }
});
it("zero-length beams and both quality tiers stay finite and deterministic", () => {
  function trace(busy: boolean) {
    const out: unknown[] = [];
    const g: G = new Proxy({} as G, {
      get:
        (_, k) =>
        (...args: number[]) => {
          if (!args.every(Number.isFinite)) throw Error(String(k));
          out.push([k, ...args]);
          return g;
        },
    });
    for (const width of [0, 1, 320]) {
      stream(g, 0, 0, width, 0, 0.4, 6, 0xabcdef, 0.7, busy);
      fins(g, 0, 0, width, 0, 40, 0.4, 0xabcdef, busy);
    }
    sweep(g, 0, 0, 130, 1, 0.6, 0.48, 0xabcdef, busy);
    sparks(g, 0, 0, 51, 1.06, 0xabcdef, busy);
    return out;
  }
  expect(trace(false)).toEqual(trace(false));
  expect(trace(true).length).toBeLessThan(trace(false).length);
});
