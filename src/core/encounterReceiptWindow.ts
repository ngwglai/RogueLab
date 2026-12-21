import {decodeEncounterSchedule,type EncounterSchedule} from "./endlessEncounterSchedule";

export type EncounterTerminal={
 receipt:NonNullable<EncounterSchedule["active"]>;
 bosses:number;
};
export type EncounterWatermark={ordinal:number;highActorId:number};
export const KEEP_ENCOUNTER_RECEIPTS=8;
export type EncounterLedger={history:EncounterTerminal[];compacted?:EncounterWatermark};

export function appendEncounterTerminal(history:EncounterTerminal[],item:EncounterTerminal){
 history.push(item);
 if(history.length>KEEP_ENCOUNTER_RECEIPTS){
  const dropped=history.shift()!;
  return {ordinal:dropped.receipt.ordinal,highActorId:dropped.receipt.actors.at(-1)!.id};
 }
}

/** Pure bounded replay validation: the caller owns the actual game, enumeration and reward transaction. */
export function encounterReceiptWatermark(
 ledger:EncounterLedger,schedule:EncounterSchedule,baseline:number,nextId:number,occupied:ReadonlySet<number>
){
 const complete=schedule.admitted-(schedule.active?1:0);
 const length=Math.min(KEEP_ENCOUNTER_RECEIPTS,complete-baseline);
 if(length<0||ledger.history.length!==length)return;
 const floor=complete-length;
 const origin=ledger.compacted;
 let last=0;
 if(floor>baseline){
  if(!origin||Object.keys(origin).length!==2||origin.ordinal!==floor||
   !Number.isSafeInteger(origin.highActorId)||origin.highActorId<=0||origin.highActorId>=nextId||occupied.has(origin.highActorId))return;
  last=origin.highActorId;
 }else if(origin!==undefined)return;
 for(const [i,item] of ledger.history.entries()){
  const n=floor+1+i;
  if(!item||Object.keys(item).length!==2||!item.receipt||item.bosses!==n-baseline||
     !decodeEncounterSchedule({...schedule,admitted:n,active:item.receipt},n*5))return;
  for(const x of item.receipt.actors){
   if(x.id>=nextId||x.id<=last||occupied.has(x.id))return;
   last=x.id;
  }
 }
 return {last,complete};
}
