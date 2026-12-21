import { describe, expect, test } from "vitest";
import { createRun } from "../src/core/create";
import { begin } from "../src/core/market";
import { FOREST_PRIVATE_ROLE, FOREST_SAMPLE_RULESET } from "../src/core/rulesets";
import { BACKUP_SLOTS, backupFileText, checkBackupSize, foreignBackup, hasExistingProgress, makeBackupEnvelope, MAX_SAVE_BACKUP_BYTES } from "../src/services/saveBackupFormat";
import { decodeRogueLabBackup, DEFAULT_PROFILE, validateRogueLabBackup } from "../src/services/storage";
import { ROGUELAB_DB_NAME, ROGUELAB_AI_HISTORY } from "../src/services/saveNamespace";

const date = new Date("2026-12-20T00:00:00.000Z");
const makeOrdinary = () => { const run = createRun("standard", "knight", 4813); begin(run,DEFAULT_PROFILE); return run; };
const makeSample = (character="warrior") => { const run = createRun("standard",character,4814,undefined,"ward","forest",FOREST_SAMPLE_RULESET); begin(run,DEFAULT_PROFILE); return run; };

describe("released project and explicit backup origin fences", () => {
  test("keeps the Pages game database but separates AI from the inherited name", () => {
    expect(ROGUELAB_DB_NAME).toBe("roguelab-starfall");
    expect(ROGUELAB_AI_HISTORY).toBe("roguelab-release-ai-lab:v1");
  });
  test("exports only explicit valid released and sample slots without modifying input", () => {
    const original = makeBackupEnvelope({run:makeOrdinary(), backup:makeOrdinary(), "forest-sample-run":makeSample(), "forest-sample-backup":makeSample(), profile:DEFAULT_PROFILE},date);
    const before = JSON.stringify(original);
    const copy = decodeRogueLabBackup(before);
    expect(Object.keys(copy.slots)).toEqual([...BACKUP_SLOTS]);
    expect(copy.slots.run?.character).toBe("knight");
    expect(copy.slots["forest-sample-run"]?.ruleset).toBe(FOREST_SAMPLE_RULESET);
    expect(JSON.stringify(original)).toBe(before);
    expect(decodeRogueLabBackup(JSON.stringify(copy))).toEqual(copy);
  });
  test("refuses unidentified or foreign files, invalid dates, stray keys and empty envelopes", () => {
    expect(() => validateRogueLabBackup(makeOrdinary())).toThrow(foreignBackup);
    const own = makeBackupEnvelope({run:makeOrdinary()},date);
    expect(() => validateRogueLabBackup({...own, project:"ngwglai/GPT"})).toThrow(foreignBackup);
    expect(() => validateRogueLabBackup({...own, savedAt:"2026-02-30T00:00:00.000Z"})).toThrow();
    expect(() => validateRogueLabBackup({...own, slots:{}})).toThrow();
    expect(() => validateRogueLabBackup({...own, slots:{...own.slots,settings:{}}})).toThrow();
    expect(() => validateRogueLabBackup({...own, slots:{...own.slots,"cavern-qa-v1-run":{}}})).toThrow();
    expect(() => decodeRogueLabBackup("{")).toThrow();
  });
  test("rejects crossed slots, QA characters, and private payloads even with a matching outer label", () => {
    expect(() => validateRogueLabBackup(makeBackupEnvelope({run: makeSample()},date))).toThrow();
    expect(() => validateRogueLabBackup(makeBackupEnvelope({"forest-sample-run":makeOrdinary()},date))).toThrow();
    expect(() => validateRogueLabBackup(makeBackupEnvelope({"forest-sample-run":makeSample(FOREST_PRIVATE_ROLE.luna)},date))).toThrow();
    const cavern = {...makeOrdinary(),cavernQa:1 as const};
    expect(() => validateRogueLabBackup(makeBackupEnvelope({run:cavern},date))).toThrow();
    const profile = {...DEFAULT_PROFILE,diagnostic:{private:true}};
    expect(() => validateRogueLabBackup(makeBackupEnvelope({profile},date))).toThrow();
  });
  test("bounds bytes before loading and treats any occupied supported slot as non-empty", async () => {
    let reads = 0;
    await expect(backupFileText({size:MAX_SAVE_BACKUP_BYTES+1,text:async()=>{reads++;return "";}})).rejects.toThrow("12 MiB");
    expect(reads).toBe(0);
    expect(() => checkBackupSize("云".repeat(Math.floor(MAX_SAVE_BACKUP_BYTES/3)+1))).toThrow("12 MiB");
    expect(hasExistingProgress(BACKUP_SLOTS.map(() => undefined))).toBe(false);
    for (const key of BACKUP_SLOTS) expect(hasExistingProgress(BACKUP_SLOTS.map(slot=>slot===key ? slot : undefined))).toBe(true);
  });
});
