import type { ChapterId } from "../core/chapterRules";

/** Exact local, project-authored browser encodes only. The source masters stay private. */
export const CHAPTER_ORIGINAL_LOOPS = {
  forest: {file:"forest-moon-canopy-loop.ogg",bytes:191123,frames:588000,sha256:"5c724761566a8bc49150b23e96c545657b55c3f28629ecd8815acaa201a85500"},
  cavern: {file:"cavern-glass-runnels.ogg",bytes:78604,frames:793800,sha256:"3c31b13c659379d9e60aa8bf8b25d3a622442e569f31bceb058d4475a6f14483"},
  garden: {file:"garden-paper-parade.ogg",bytes:72580,frames:705600,sha256:"992b32d3c01ab45e45c944692bb43015e7fbc5f60d825bbd4bacba50ff966fc8"},
  castle: {file:"castle-velvet-arcade.ogg",bytes:77708,frames:793800,sha256:"b0840d3ca75a9ebc4ff59e476c15561977bdb6a438c067bc7b0e0d16a3175c78"},
} as const satisfies Record<ChapterId,{file:string;bytes:number;frames:number;sha256:string}>;
export const CHAPTER_MUSIC_GAIN_CEILING=.6;
