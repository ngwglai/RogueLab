/** Dedicated development edition. It starts fresh and does not import earlier chapters. */
export const CHAPTER_V2_BUILD_MODE = "chapter-forest-v2";
export const CHAPTER_V2_CARD_POOL = "forest-cards-v2" as const;
export type ChapterCardPool = typeof CHAPTER_V2_CARD_POOL;
const lifeCards = ["life_overflow", "reflection", "one_life"] as const;
export const isChapterLifeCard = (id:string):boolean => lifeCards.some(x=>x===id);
