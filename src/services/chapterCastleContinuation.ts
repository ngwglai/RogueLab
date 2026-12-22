import { CASTLE_MULTI_MODE, CASTLE_MULTI_STOP } from "../core/chapterRules";
import { paidChapterDust, paidChapterInProgress, paidChapterRules, type PaidChapterAction, type PaidChapterLedger } from "./chapterPaidContinuation";
export const CHAPTER_CASTLE_KEY = "castle-continuation-v1";
export type CastleAction = PaidChapterAction<"castle">;
export type CastleLedger = PaidChapterLedger<"wave35">;
const policy=paidChapterRules({host:"castle",label:"城堡",mode:CASTLE_MULTI_MODE,stop:CASTLE_MULTI_STOP,cap:{reason:"wave35",bosses:7},factor:[41,320],
  additionalQualification:s=>s.journey?.growth?.bossMask===15&&s.journey.growth.lastBossOrdinal===4&&s.revival?.rewardedBoss===4});
export const castleDust=paidChapterDust, castleInProgress=paidChapterInProgress;
export const {canJoin:canJoinCastle,decodeLedger:decodeCastleLedger,
  observeCampaign:observeCastleCampaign,applyAction:applyCastleAction,emptyLedger:emptyCastleLedger}=policy;
