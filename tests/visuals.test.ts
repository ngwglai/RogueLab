import { expect, test } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { CASTLE_QA_VISUALS, CAVERN_QA_VISUALS, EXPERIMENTAL_VISUALS, GARDEN_QA_VISUALS, VISUALS, cardArt } from "../src/data/visuals";
import { cavernQaOnlyEnemy } from "../src/data/cavernSample";
import { gardenQaOnlyEnemy } from "../src/data/gardenSample";
import { castleQaOnlyEnemy } from "../src/data/castleBossSample";
import { ASSET_IDS } from "../src/services/assets";
import {
  UPGRADES,
  CHARACTERS,
  ENEMIES,
  SKILLS,
  WEAPONS,
} from "../src/data/content";
test("every character, enemy, weapon and skill has actual generated image coverage", () => {
  for (const c of CHARACTERS)
    for (const kind of ["player", "portrait", "avatar"]) {
      const id=kind+"."+c.id;
      const path=VISUALS[id]??EXPERIMENTAL_VISUALS[id];
      expect(path).toBeTruthy();
      const root = path.startsWith("experimental-roles/") ? "qa/assets/" : "public/assets/";
      expect(readFileSync(root+path).subarray(0,4).toString()).toBe("RIFF");
    }
  for (const [prefix, data] of [
    ["enemy", ENEMIES],
    ["weapon", WEAPONS],
    ["skill", SKILLS],
  ] as const)
    for (const id of Object.keys(data))
      if (prefix === "enemy" && cavernQaOnlyEnemy(id)) {
        expect(CAVERN_QA_VISUALS["cavern.enemy." + id]).toBeTruthy();
        expect(VISUALS["enemy." + id]).toBeUndefined();
        expect(ASSET_IDS.some(a => a.id === "enemy." + id)).toBe(false);
      } else if (prefix === "enemy" && gardenQaOnlyEnemy(id)) {
        expect(GARDEN_QA_VISUALS["garden.enemy."+id]).toBeTruthy();
        expect(VISUALS["enemy."+id]).toBeUndefined();
        expect(ASSET_IDS.some(a => a.id === "enemy."+id)).toBe(false);
      } else if (prefix === "enemy" && castleQaOnlyEnemy(id)) {
        expect(CASTLE_QA_VISUALS["castle.enemy."+id]).toBeTruthy();
        expect(VISUALS["enemy."+id]).toBeUndefined();
        expect(ASSET_IDS.some(a => a.id === "enemy."+id)).toBe(false);
      } else expect(VISUALS[prefix + "." + id]).toBeTruthy();
  for (const path of Object.values(VISUALS)) {
    expect(path).not.toContain("..");
    const file = "public/assets/" + path;
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(0, 4).toString()).toBe("RIFF");
  }
  expect(new Set(ASSET_IDS.map((a) => a.id)).size).toBe(ASSET_IDS.length);
  for (const id of Object.keys(VISUALS))
    expect(ASSET_IDS.some((a) => a.id === id)).toBe(true);
});
test("all cards select a real icon and destiny and negative art stay distinct", () => {
  for (const u of UPGRADES) expect(VISUALS[cardArt(u)]).toBeTruthy();
  expect(cardArt(UPGRADES.find((u) => u.id === "shuffle")!)).toBe(
    "card.shuffle",
  );
  for (const u of UPGRADES.filter((u) => u.polarity === "negative"))
    expect(cardArt(u)).toBe("card.negative");
});
test("asset manifest matches the actual runtime mapping", () => {
  expect(
    JSON.parse(readFileSync("public/assets/manifest.json", "utf8")).assets,
  ).toEqual(VISUALS);
});

test("QA visual registrations use local private files outside the public asset tree", () => {
  for (const [id, path] of Object.entries({...EXPERIMENTAL_VISUALS, ...CAVERN_QA_VISUALS, ...GARDEN_QA_VISUALS, ...CASTLE_QA_VISUALS})) {
    expect(VISUALS[id]).toBeUndefined();
    expect(existsSync("public/assets/" + path)).toBe(false);
    expect(existsSync("qa/assets/" + path)).toBe(true);
  }
});
