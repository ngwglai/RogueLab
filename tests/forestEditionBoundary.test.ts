import { describe, expect, it } from "vitest";
import { createRun } from "../src/core/create";
import { FOREST_SAMPLE_RULESET, runSlotKeys, validRulesetMarker } from "../src/core/rulesets";
import type { Run } from "../src/core/types";
import { validateRun } from "../src/services/storage";

describe("forest ruleset and archive boundary", () => {
  it("keeps ordinary current and backup separate from every sample slot", () => {
    const ordinary = runSlotKeys();
    const sample = runSlotKeys(FOREST_SAMPLE_RULESET);
    expect(ordinary).toEqual({ current: "run", backup: "backup" });
    expect(sample).toEqual({ current: "forest-sample-run", backup: "forest-sample-backup" });
    expect(new Set([...Object.values(ordinary), ...Object.values(sample)]).size).toBe(4);
  });

  it("recognizes only explicit forest sample roles and rejects unknown archive routing", () => {
    expect(validRulesetMarker(undefined, "forest", "ranger")).toBe(true);
    expect(validRulesetMarker(undefined, "forest", "warrior")).toBe(false);
    expect(validRulesetMarker(FOREST_SAMPLE_RULESET, "forest", "ranger")).toBe(true);
    expect(validRulesetMarker(FOREST_SAMPLE_RULESET, "forest", "warrior")).toBe(true);
    expect(validRulesetMarker(FOREST_SAMPLE_RULESET, "forest", "mage")).toBe(false);
    expect(validRulesetMarker(FOREST_SAMPLE_RULESET, "court", "warrior")).toBe(false);
    expect(validRulesetMarker("forest-sample-v2", "forest", "ranger")).toBe(false);
    expect(() => runSlotKeys("forest-sample-v2" as Run["ruleset"])).toThrow();
  });

  it("keeps normal save shape and never upgrades an incomplete sampled payload to ordinary", () => {
    const ordinary = createRun("standard", "ranger", 4027);
    const restored = validateRun(ordinary);
    expect(Object.hasOwn(restored, "ruleset")).toBe(false);
    expect(restored.seed).toBe(ordinary.seed);
    expect(() => validateRun({ ...ordinary, ruleset: FOREST_SAMPLE_RULESET })).toThrow();
    expect(() => validateRun({ ...ordinary, ruleset: "other" })).toThrow();
    expect(() => validateRun({ ...ordinary, character: "warrior" })).toThrow();
    expect(Object.hasOwn(ordinary, "ruleset")).toBe(false);
  });
});
