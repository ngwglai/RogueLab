import { describe, expect, it } from "vitest";
import { createCavernQaRun } from "../src/core/cavernWorld";
import { createRun } from "../src/core/create";
import { spawn } from "../src/core/director";
import { begin } from "../src/core/market";
import { FOREST_PRIVATE_ROLE, FOREST_SAMPLE_RULESET } from "../src/core/rulesets";
import { World } from "../src/core/world";
import { decodeQaRun, openQaRuns } from "../src/services/qaRunStorage";
import { DEFAULT_PROFILE, finishRun, saveRun, validateRun } from "../src/services/storage";
import { enemyBrowser } from "../src/ui/cards";

const seed = 4141;
const release = () => createRun("standard", "mage", seed);
const forest = () => begin(createRun("standard", "ranger", seed, undefined, "ward", "forest", FOREST_SAMPLE_RULESET), DEFAULT_PROFILE);
const cavern = () => createCavernQaRun(seed);
const roles = ["luna", "meilu", "feiye"] as const;
const trial = (role: (typeof roles)[number]) => begin(createRun(
  "standard", FOREST_PRIVATE_ROLE[role], seed, undefined, "ward", "forest", FOREST_SAMPLE_RULESET,
), DEFAULT_PROFILE);
const luna = () => trial("luna");

describe("private QA dispatch without a product save channel", () => {
  it("only the matching explicit decoder admits each legitimate run", () => {
    for (const s of [release(), forest()]) {
      expect(validateRun(s).character).toBe(s.character);
      for (const lane of ["cavern", ...roles] as const)
        expect(() => decodeQaRun(lane, s)).toThrow();
    }
    const lanes = ["cavern", ...roles] as const;
    for (const lane of lanes) {
      const s = lane === "cavern" ? cavern() : trial(lane);
      expect(decodeQaRun(lane, s)).toEqual(validateRun(s, lane));
      for (const other of lanes.filter(value => value !== lane))
        expect(() => decodeQaRun(other, s)).toThrow();
      expect(() => validateRun(s)).toThrow();
      expect(() => saveRun(s)).toThrow();
      expect(() => finishRun({...s, phase:"dead"}, {
        time:s.time, character:s.character, kills:0, level:1, date:"2026-12-20", mode:s.mode,
      })).toThrow();
    }
  });

  it("rejects a marked mix, unrestricted Luna and a sibling write before accessing storage", async () => {
    expect(() => decodeQaRun("cavern", {...luna(), cavernQa:1})).toThrow();
    expect(() => decodeQaRun("luna", {...luna(), mode:"endless"})).toThrow();
    expect(() => decodeQaRun("luna", {...luna(), ruleset:undefined})).toThrow();
    expect(() => decodeQaRun("cavern", {...cavern(), cavernQa:2})).toThrow();
    await expect(openQaRuns("luna").save(cavern())).rejects.toThrow(/存档损坏/);
    await expect(openQaRuns("cavern").save(luna())).rejects.toThrow(/存档损坏/);
  });

  it("binds source characters to their own real sidecars without changing old knight/ember", async () => {
    const meilu = trial("meilu"), feiye = trial("feiye");
    expect(meilu.forestedCombat?.meilu).toBeDefined();
    expect(feiye.forestedCombat?.feiye).toBeDefined();
    expect(() => decodeQaRun("meilu", {
      ...meilu, forestedCombat: {...meilu.forestedCombat, feiye: feiye.forestedCombat?.feiye},
    })).toThrow();
    expect(() => decodeQaRun("feiye", {
      ...feiye, forestedCombat: {...feiye.forestedCombat, meilu: meilu.forestedCombat?.meilu},
    })).toThrow();
    await expect(openQaRuns("meilu").save(feiye)).rejects.toThrow(/存档损坏/);
    await expect(openQaRuns("feiye").save(meilu)).rejects.toThrow(/存档损坏/);
    const mage = validateRun(createRun("standard", "mage", seed));
    const knight = validateRun(createRun("standard", "knight", seed));
    expect([mage.player.maxHp, knight.player.maxHp]).toEqual([95, 155]);
    expect(mage.player.weapons).toEqual({ ember: 1 });
    expect(knight.player.weapons).toEqual({ blade: 1 });
    expect([mage.forestedCombat, knight.forestedCombat]).toEqual([undefined, undefined]);
  });

  it("does not admit or list private actors as released but keeps the old Titan and Queen", () => {
    const codex = enemyBrowser(id => id);
    for (const id of ["alice", "narlie", "noya"] as const) {
      const w = new World(release());
      expect(spawn(w, id, {x:1900,y:1800})).toBeDefined();
      expect(() => validateRun(w.s)).toThrow();
      expect(codex).not.toContain("enemy." + id);
    }
    expect(codex).toContain("enemy.titan");
    expect(codex).toContain("enemy.crystalQueen");
  });
});
