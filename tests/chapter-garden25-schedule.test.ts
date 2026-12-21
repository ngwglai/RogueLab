import { expect,it } from "vitest";
import {encounterPool} from "../src/data/endlessEncounterRoster";
import {closeEncounter,decodeEncounterSchedule,newEncounterSchedule,pendingEncounter,recordEncounter,selectEncounter} from "../src/core/endlessEncounterSchedule";

it("Garden's one bounded cross-stage draws twelve encounters, not thirteen bodies or Castle candidates",()=>{
  const pool=encounterPool("garden");
  expect(pool).toHaveLength(12);
  expect(pool.flatMap(x=>x.members)).toHaveLength(13);
  expect(pool.filter(x=>x.home==="castle")).toEqual([]);
  expect(pool.filter(x=>x.home==="garden").map(x=>x.id)).toEqual(["mimi","pudding","nicole","aili"]);
  const reached=new Set(Array.from({length:300},(_,i)=>selectEncounter("garden","endless",i,5)!.encounter.id));
  expect([...reached].sort()).toEqual(pool.map(x=>x.id).sort());
  for(const seed of [0,5,25,4027,0xffffffff])
    expect(selectEncounter("garden","standard",seed,5)).toBeUndefined();
});

it("reconstructs the exact two isolated E4 witnesses without reading or rerolling combat RNG",()=>{
  for(const [seed,expected] of [[5,"crystalQueen"],[25,"warden"]] as const){
    const schedule={...newEncounterSchedule(seed,"garden","endless"),admitted:4};
    expect(pendingEncounter(schedule,24)).toBeUndefined();
    const before=pendingEncounter(schedule,25)!;
    expect(before.encounter.id).toBe(expected);
    const loaded=decodeEncounterSchedule(JSON.parse(JSON.stringify(schedule)),25)!;
    expect(pendingEncounter(loaded,25)).toEqual(before);
    const changed=recordEncounter(loaded,25,{ordinal:5,encounter:expected,actors:[{id:700,kind:expected}]})!;
    expect(pendingEncounter(changed,25)).toBeUndefined();
    expect(closeEncounter(changed,5,[701])).toBeUndefined();
    expect(closeEncounter(changed,5,[700])?.active).toBeUndefined();
  }
});

it("the shared scheduler will not consider split mirror twins two encounters",()=>{
  const seed=Array.from({length:200},(_,i)=>i).find(i=>selectEncounter("garden","endless",i,5)?.encounter.id==="twins")!;
  const schedule={...newEncounterSchedule(seed,"garden","endless"),admitted:4};
  const actors=[{id:700,kind:"narlie"},{id:701,kind:"noya"}] as const;
  expect(recordEncounter(schedule,25,{ordinal:5,encounter:"twins",actors:[...actors].reverse()})).toBeUndefined();
  const admitted=recordEncounter(schedule,25,{ordinal:5,encounter:"twins",actors:[...actors]})!;
  expect(closeEncounter(admitted,5,[700])).toBeUndefined();
  const saved=decodeEncounterSchedule(JSON.parse(JSON.stringify(admitted)),25)!;
  expect(closeEncounter(saved,5,[700,701])).toEqual({...schedule,admitted:5});
});
