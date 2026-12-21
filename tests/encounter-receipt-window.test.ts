import {expect,it} from "vitest";
import { appendEncounterTerminal,encounterReceiptWatermark,type EncounterLedger } from "../src/core/encounterReceiptWindow";
import { closeEncounter,newEncounterSchedule,recordEncounter,selectEncounter } from "../src/core/endlessEncounterSchedule";
import { ENDLESS_CHAPTERS } from "../src/data/endlessEncounterRoster";

for(const host of ENDLESS_CHAPTERS)it("uses shared "+host+" roster and bounded replay validation, not a Cave map dependency",()=>{
 let schedule={...newEncounterSchedule(903,host,"endless"),admitted:4};
 const ledger:EncounterLedger={history:[]};
 let id=200;
 for(let ordinal=5;ordinal<=15;ordinal++){
  const plan=selectEncounter(host,"endless",903,ordinal)!;
  const receipt={ordinal,encounter:plan.encounter.id,actors:plan.encounter.members.map(kind=>({kind,id:id++}))};
  const b=recordEncounter(schedule,ordinal*5,receipt)!;
  expect(b.active).toEqual(receipt);
  schedule=closeEncounter(b,ordinal,receipt.actors.map(a=>a.id))!;
  const dropped=appendEncounterTerminal(ledger.history,{receipt,bosses:ordinal-4});
  if(dropped)ledger.compacted=dropped;
  const checked=encounterReceiptWatermark(ledger,schedule,4,id,new Set());
  expect(checked).toEqual({last:id-1,complete:ordinal});
 }
 expect(ledger.history.map(x=>x.receipt.ordinal)).toEqual([8,9,10,11,12,13,14,15]);
 expect(ledger.compacted?.ordinal).toBe(7);
 expect(encounterReceiptWatermark(ledger,schedule,4,id,new Set([ledger.compacted!.highActorId]))).toBeUndefined();
});
