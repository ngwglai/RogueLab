import { GARDEN_MULTI_MODE, GARDEN_MULTI_STOP } from "../core/chapterRules";
import { paidChapterDust, paidChapterInProgress, paidChapterRules, type PaidChapterAction, type PaidChapterLedger } from "./chapterPaidContinuation";
export const CHAPTER_GARDEN_KEY = "garden-continuation-v1";
export type GardenAction = PaidChapterAction<"garden">;
export type GardenLedger = PaidChapterLedger;
const policy=paidChapterRules({host:"garden",label:"庭院",mode:GARDEN_MULTI_MODE,stop:GARDEN_MULTI_STOP,cap:{reason:"wave70",bosses:14},factor:[17,160],
  additionalQualification:s=>s.journey?.growth?.bossMask===15&&s.journey.growth.lastBossOrdinal===4&&s.revival?.rewardedBoss===4});
export const gardenDust=paidChapterDust, gardenInProgress=paidChapterInProgress;
export const {canJoin:canJoinGarden,decodeLedger:decodeGardenLedger,
  observeCampaign:observeGardenCampaign,applyAction:applyGardenAction,emptyLedger:emptyGardenLedger}=policy;
