import { describe, expect, it } from "vitest";
import { createRun } from "../src/core/create";
import { begin } from "../src/core/market";
import { addBuff, environment, temporary } from "../src/core/environment";
import { forestCombat } from "../src/core/forestCombatState";
import { FOREST_SAMPLE_RULESET } from "../src/core/rulesets";
import { World } from "../src/core/world";
import { ai, spawn } from "../src/core/director";
import { validateRun, DEFAULT_PROFILE } from "../src/services/storage";

const make = (role: "ranger" | "warrior" = "ranger") =>
  new World(begin(createRun("standard", role, 4027, undefined, "ward", "forest", FOREST_SAMPLE_RULESET), DEFAULT_PROFILE));
const aim = { x: 2080, y: 1800 };

describe("forest production runtime recovery", () => {
  it.each(["ranger", "warrior"] as const)("uses the real factory and validates %s before and after live actions", (role) => {
    const w = make(role), p = w.s.player;
    expect(p.maxHp).toBe(role === "ranger" ? 580 : 680);
    expect(validateRun(w.s).journey?.growth?.schema).toBe(1);
    w.step(1 / 60, { x: 0, y: 0, aim, skills: [true, false, false] });
    expect(p.cooldowns[0]).toBeGreaterThan(0);
    const reopened = new World(validateRun(structuredClone(w.s)));
    expect(reopened.s.player.cooldowns[0]).toBe(p.cooldowns[0]);
    expect(reopened.s.ruleset).toBe(FOREST_SAMPLE_RULESET);
    expect(reopened.s.forestedCombat).toEqual(w.s.forestedCombat);
    expect(() => validateRun({ ...w.s, ruleset: undefined })).toThrow();
    expect(() => validateRun({ ...w.s, journey: { ...w.s.journey, growth: undefined } })).toThrow();
  });

  it("reopens a real pending wolf roar without aliasing its owner to a crystal", () => {
    const w = make(), s = w.s;
    s.rocks = [];
    s.bossIndex = 2;
    const wolf = spawn(w, "wolfKing", { x: s.player.x + 130, y: s.player.y })!;
    wolf.bossOrdinal = 2;
    ai(w, 1 / 60);
    // Model the genuine state after the player clears the three temporary guards.
    s.enemies = s.enemies.filter((e) => e.id === wolf.id);
    ai(w, 1 / 60);
    const roar = s.zones.find((z) => z.kind === "forestLoneRoar")!;
    expect(roar?.delay).toBeGreaterThan(0);
    expect(roar.forestOwner).toBe(wolf.id);
    expect(roar.anchor).toBeUndefined();
    const reopened = validateRun(s);
    expect(reopened.zones.find((z) => z.kind === "forestLoneRoar")?.forestOwner).toBe(wolf.id);
    const corrupt = structuredClone(s);
    corrupt.zones.find((z) => z.kind === "forestLoneRoar")!.forestOwner = s.nextId + 15;
    expect(() => validateRun(corrupt)).toThrow();
    const old = createRun("standard", "ranger", 4027);
    expect(() => validateRun({ ...old, zones: [roar] })).toThrow();
  });

  it("uses real directional dash motion and independent debuff immunity", () => {
    const w = make(),
      s = w.s,
      p = s.player,
      x = p.x;
    w.step(1 / 60, { x: 0, y: 0, aim, dash: true, dashAim: { x: -1, y: 0 } });
    expect(p.x).toBeLessThan(x);
    expect(p.dx).toBe(-1);
    expect(p.dashCd).toBeGreaterThan(0);
    addBuff(s, "slow", 9);
    expect(temporary(s, "speed")).toBe(0.75);
    expect(w.cast(1, aim)).toBe(true);
    expect(temporary(s, "speed")).toBe(1);
    addBuff(s, "weak", 6);
    expect(environment(s).buffs.some((b) => b.kind === "weak")).toBe(false);
    s.time = forestCombat(s)!.gustUntil + 0.0001;
    expect(temporary(s, "speed")).toBe(0.75);
  });
});
