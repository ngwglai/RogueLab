/** The private C22 card candidate has its own build and new-run identity. */
export const CHAPTER_C22_BUILD_MODE = "chapter-c22-qa";
export const CHAPTER_C22_CARD_POOL = "forest-life-c22-v1" as const;
export type ChapterCardPool = typeof CHAPTER_C22_CARD_POOL;
const lifeCards = ["life_overflow", "reflection", "one_life"] as const;
export const isChapterC22Card = (id:string):boolean => lifeCards.some(x=>x===id);
