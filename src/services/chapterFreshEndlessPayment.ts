import {COMPLETE_CHAPTER_EDITION,completeChapterEdition} from "../core/chapterEdition";
import {FRESH_ROLE_ENDLESS_UNIFIED,type ChapterId} from "../core/chapterRules";
import type {Run} from "../core/types";
import type {ChapterSlot} from "./expeditionStorage";

type Score=(kills:number,bosses:number)=>number;
export type FreshEndlessReceipt={id:string;reason:"death"|"limit";kills:number;bosses:number;dust:number};
const uint=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=1e12;
const fail=():never=>{throw Error("独立无尽的结算或星尘凭证不匹配。");};
export function freshEndlessRun(s:Run|undefined){
  return !!s&&completeChapterEdition()&&s.chapterEdition===COMPLETE_CHAPTER_EDITION&&s.mode==="endless"&&
    s.victoryClaimed!==true&&(s.environment?.mapId==="forest"||s.chapterRoleEndlessTrial===FRESH_ROLE_ENDLESS_UNIFIED);
}
export function checkFreshEndlessReceipts(c:ChapterSlot,host:ChapterId,input:unknown,score:Score){
  if(!completeChapterEdition()){if(input!==undefined)fail();return;}
  const eligible=c.progress.results.filter(row=>row.chapter===host&&row.mode==="endless");
  const receipts=input===undefined?[]:input;
  if(!Array.isArray(receipts)||receipts.length!==eligible.length||receipts.length>1000)return fail();
  for(let i=0;i<receipts.length;i++){
    const receipt=receipts[i] as FreshEndlessReceipt,r=eligible[i];
    if(!receipt||Object.keys(receipt).sort().join(",")!=="bosses,dust,id,kills,reason"||
       receipt.id!==r.id||r.victory||r.stars!==0||receipt.reason!==(r.supportedStop?"limit":"death")||
       !uint(receipt.kills)||!uint(receipt.bosses)||receipt.kills<receipt.bosses||receipt.bosses!==r.bosses||
       receipt.dust!==score(receipt.kills,receipt.bosses))fail();
    if(c.current?.recordId===receipt.id&&(!freshEndlessRun(c.current)||c.current.stats.kills!==receipt.kills||
      c.current.stats.bosses!==receipt.bosses||(receipt.reason==="death"&&(c.current.phase!=="dead"||c.current.player.hp!==0))))fail();
  }
}
export function appendFreshEndlessReceipt(c:ChapterSlot,next:ChapterSlot,host:ChapterId,
    existing:FreshEndlessReceipt[]|undefined,score:Score,kind:string){
  const s=next.current,before=c.current;
  if(kind!=="settle"||!s||s.environment?.mapId!==host||!freshEndlessRun(s))return;
  const row=next.progress.results.at(-1);
  if(!freshEndlessRun(before)||before?.recordId!==s.recordId||!row||row.id!==s.recordId||row.stars!==0||
    c.progress.results.some(r=>r.id===row.id)||existing?.some(r=>r.id===row.id))return fail();
  const {kills,bosses}=s.stats;
  if(!uint(kills)||!uint(bosses)||kills<bosses||(!row.supportedStop&&(s.phase!=="dead"||s.player.hp!==0||row.deaths===0)))return fail();
  return [...(existing??[]),{id:row.id,reason:row.supportedStop?"limit" as const:"death" as const,kills,bosses,dust:score(kills,bosses)}];
}
