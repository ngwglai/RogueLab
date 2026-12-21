export const CASTLE_BELL_KINDS = [
  "bloodMoon", "goldenNight", "undeadRise", "manaTide", "blackout", "timeStasis",
] as const;
export type CastleBellKind = (typeof CASTLE_BELL_KINDS)[number];
type Weights = Readonly<Record<CastleBellKind, number>>;
export interface CastleBellPeriod {
  /** Crown phase begins at this much active combat time, in seconds. */
  readonly from: number;
  /** First toll in this phase, measured on the same absolute combat clock. */
  readonly first: number;
  readonly every: number;
  readonly weights: Weights;
}
export interface CastleBellConfig {
  readonly warningS: number;
  readonly periods: readonly CastleBellPeriod[];
  readonly durationS: Weights;
}
// Schema v1 calibration, not settled balance. Preserve config for existing v1
// snapshots; if a release retunes it, introduce an explicit new clock schema.
export const CASTLE_BELLS: CastleBellConfig = Object.freeze({
  warningS: 2.4,
  periods: Object.freeze([
    Object.freeze({ from: 0, first: 26, every: 40, weights: Object.freeze({
      bloodMoon: 3, goldenNight: 4, undeadRise: 2, manaTide: 4, blackout: 2, timeStasis: 2,
    }) }),
    Object.freeze({ from: 160, first: 184, every: 32, weights: Object.freeze({
      bloodMoon: 4, goldenNight: 3, undeadRise: 4, manaTide: 3, blackout: 3, timeStasis: 2,
    }) }),
    Object.freeze({ from: 520, first: 540, every: 28, weights: Object.freeze({
      bloodMoon: 4, goldenNight: 3, undeadRise: 5, manaTide: 3, blackout: 4, timeStasis: 3,
    }) }),
  ]),
  durationS: Object.freeze({
    bloodMoon: 11, goldenNight: 12, undeadRise: 6, manaTide: 10, blackout: 9, timeStasis: 4,
  }),
});
export const CASTLE_BELL_BALANCE = Object.freeze({
  bloodMoonMove: 1.22,
  manaTideRate: 1.55,
  goldCommon: 4,
  goldElite: 14,
  goldBoss: 36,
  wraithBatch: 6,
  wraithAliveCap: 8,
  wraithMinPlayerDistance: 235,
  wraithMaxPlayerDistance: 930,
});
export const CASTLE_BELL_TEXT = {
  bloodMoon: { label: "血月", effect: "怪物移动加快", color: 0xdd9bb1, glyph: "moon" },
  goldenNight: { label: "金色之夜", effect: "击杀额外获得金币", color: 0xffdc98, glyph: "coin" },
  undeadRise: { label: "亡灵苏醒", effect: "幽魂从门廊入场", color: 0xcbb8fb, glyph: "gate" },
  manaTide: { label: "魔力潮汐", effect: "Q/E/R 冷却流逝更快", color: 0x9be3eb, glyph: "ripple" },
  blackout: { label: "黑暗降临", effect: "宫灯熄灭，危险仍可看清", color: 0xe0caf9, glyph: "candle" },
  timeStasis: { label: "时间停滞", effect: "普通怪物暂时停下", color: 0xbce0ff, glyph: "clock" },
} as const satisfies Record<CastleBellKind, { label: string; effect: string; color: number; glyph: string }>;
