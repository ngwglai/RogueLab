import { CAVERN_MULTI_MODE, CAVERN_MULTI_STOP } from "../core/chapterRules";
import { paidChapterDust, paidChapterInProgress, paidChapterRules, type PaidChapterAction, type PaidChapterLedger } from "./chapterPaidContinuation";
export const CHAPTER_CAVERN_KEY = "cavern-continuation-v1";
export type CavernAction = PaidChapterAction<"cavern">;
export type CavernLedger = PaidChapterLedger;
const policy=paidChapterRules({host:"cavern",label:"洞窟",mode:CAVERN_MULTI_MODE,stop:CAVERN_MULTI_STOP,cap:{reason:"wave70",bosses:14},factor:[27,320]});
export const cavernDust=paidChapterDust, cavernInProgress=paidChapterInProgress;
export const {canJoin:canJoinCavern,decodeLedger:decodeCavernLedger,
  observeCampaign:observeCavernCampaign,applyAction:applyCavernAction,emptyLedger:emptyCavernLedger}=policy;
