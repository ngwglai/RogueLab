import { afterEach, expect, it, vi } from "vitest";
import {
  chapterDatabaseName,
  emptyChapterSlot,
  nextChapterSlot,
} from "../src/services/expeditionStorage";
import {
  PRIVATE_CHAPTERS,
  PRIVATE_CHAPTER_HEROES,
} from "../src/core/chapterRules";
import { fullChapterRanks } from "../src/core/chapterForestTalents";
import {
  chapterAvailable,
  freshChapterProgress,
} from "../src/core/chapterProgress";
afterEach(() => vi.unstubAllEnvs());
it("keeps preview ranks and permission overrides outside earned progress", () => {
  vi.stubEnv("MODE", "chapter-complete");
  vi.stubEnv("VITE_CHAPTER_EDITION", "chapters-complete-v1");
  vi.stubEnv("VITE_PROGRESS_MODE", "preview");
  const db = chapterDatabaseName("chapters-v2");
  for (const chapter of PRIVATE_CHAPTERS)
    for (const hero of PRIVATE_CHAPTER_HEROES)
      for (const mode of ["standard", "endless"] as const) {
        const s = nextChapterSlot(
          emptyChapterSlot(),
          0,
          { kind: "start", chapter, hero, mode, id: "a".repeat(32), seed: 23 },
          "chapters-v2",
        );
        expect(s.current?.journey?.ranks).toEqual(fullChapterRanks());
        expect(s.progress.results).toEqual([]);
        expect(
          nextChapterSlot(
            s,
            s.revision,
            { kind: "save", run: s.current! },
            "chapters-v2",
          ).current?.character,
        ).toBe(hero);
      }
  vi.stubEnv("VITE_PROGRESS_MODE", "release");
  expect(chapterDatabaseName("chapters-v2")).not.toBe(db);
  for (const chapter of PRIVATE_CHAPTERS) {
    expect(chapterAvailable(freshChapterProgress(), chapter, "standard")).toBe(
      chapter === "forest",
    );
    expect(chapterAvailable(freshChapterProgress(), chapter, "endless")).toBe(
      false,
    );
  }
});
