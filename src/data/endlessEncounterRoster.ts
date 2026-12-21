import type { EnemyId } from "../core/types";

export const ENDLESS_CHAPTERS = ["forest", "cavern", "garden", "castle"] as const;
export type EndlessChapter = (typeof ENDLESS_CHAPTERS)[number];
type Entry = { id: string; members: readonly EnemyId[] };
export const ENDLESS_ROSTER = {
  forest: [
    { id: "warden", members: ["warden"] }, { id: "wolfKing", members: ["wolfKing"] },
    { id: "witch", members: ["witch"] }, { id: "flora", members: ["flora"] },
  ],
  cavern: [
    { id: "titan", members: ["titan"] }, { id: "alice", members: ["alice"] },
    { id: "twins", members: ["narlie", "noya"] }, { id: "crystalQueen", members: ["crystalQueen"] },
  ],
  garden: [
    { id: "mimi", members: ["mimi"] }, { id: "pudding", members: ["pudding"] },
    { id: "nicole", members: ["nicole"] }, { id: "aili", members: ["aili"] },
  ],
  castle: [
    { id: "eina", members: ["eina"] }, { id: "shion", members: ["shion"] },
    { id: "mia", members: ["mia"] }, { id: "selena", members: ["selena"] },
  ],
} as const satisfies Record<EndlessChapter, readonly [Entry, Entry, Entry, Entry]>;
export type EncounterId = (typeof ENDLESS_ROSTER)[EndlessChapter][number]["id"];
export type Encounter = { id: EncounterId; home: EndlessChapter; members: readonly EnemyId[] };
export function encounterPool(host: EndlessChapter): readonly Encounter[] {
  return ENDLESS_CHAPTERS.slice(0, ENDLESS_CHAPTERS.indexOf(host) + 1).flatMap(home =>
    ENDLESS_ROSTER[home].map(x => ({ id: x.id, home, members: [...x.members] })));
}
