import { describe, expect, it } from "vitest";
import { encounterPool } from "../src/data/endlessEncounterRoster";
import {
  closeEncounter, decodeEncounterSchedule, newEncounterSchedule,
  pendingEncounter, recordEncounter, selectEncounter,
} from "../src/core/endlessEncounterSchedule";

const EXPECTED = [
  "warden","wolfKing","witch","flora","titan","alice","twins","crystalQueen",
  "mimi","pudding","nicole","aili","eina","shion","mia","selena",
] as const;

describe("Castle's bounded private cross-map encounter", () => {
  it("the signed pool is exactly 16 encounters, 17 bodies, and four source chapters", () => {
    const rows=encounterPool("castle");
    expect(rows.map(r=>r.id)).toEqual(EXPECTED);
    expect(rows.flatMap(r=>r.members)).toHaveLength(17);
    expect(rows.filter(r=>r.members.length===2)).toEqual([{id:"twins",home:"cavern",members:["narlie","noya"]}]);
    expect(rows.filter(r=>r.home==="castle").map(r=>r.id)).toEqual(EXPECTED.slice(-4));
    expect(encounterPool("garden").map(r=>r.id)).toEqual(EXPECTED.slice(0,12));
  });

  it("keeps the authored first four bosses and never falls through Standard to #5", () => {
    for (const seed of [0,5,25,4027,0xffff_ffff]) {
      for (const [index,id] of EXPECTED.slice(-4).entries()) {
        for (const mode of ["standard","endless"] as const)
          expect(selectEncounter("castle",mode,seed,index+1)?.encounter.id).toBe(id);
      }
      expect(selectEncounter("castle","standard",seed,5)).toBeUndefined();
    }
  });

  it("each fifth outcome is reachable without drawing again after a refusal or copy", () => {
    const seen=new Set<string>();
    for (let seed=0;seed<512;seed++) {
      const base={...newEncounterSchedule(seed,"castle","endless"),admitted:4};
      expect(pendingEncounter(base,24)).toBeUndefined();
      const fifth=pendingEncounter(base,25)!;
      const reloaded=decodeEncounterSchedule(JSON.parse(JSON.stringify(base)),25)!;
      expect(pendingEncounter(reloaded,25)).toEqual(fifth);
      seen.add(fifth.encounter.id);
      const actors=fifth.encounter.members.map((kind,i)=>({id:700+i,kind}));
      expect(recordEncounter(base,25,{ordinal:5,encounter:fifth.encounter.id,actors:[]})).toBeUndefined();
      const admitted=recordEncounter(base,25,{ordinal:5,encounter:fifth.encounter.id,actors})!;
      expect(admitted.active?.actors).toEqual(actors);
      expect(pendingEncounter(admitted,25)).toBeUndefined();
    }
    expect([...seen].sort()).toEqual([...EXPECTED].sort());
  });

  it("does not treat only one twin, a provenance mismatch or duplicate IDs as the pair's defeat",()=>{
    const seed=Array.from({length:512},(_,i)=>i).find(i=>selectEncounter("castle","endless",i,5)?.encounter.id==="twins")!;
    const base={...newEncounterSchedule(seed,"castle","endless"),admitted:4};
    const actors=[{id:700,kind:"narlie"},{id:701,kind:"noya"}] as const;
    expect(recordEncounter(base,25,{ordinal:5,encounter:"twins",actors:[...actors].reverse()})).toBeUndefined();
    expect(recordEncounter(base,25,{ordinal:5,encounter:"twins",actors:[actors[0],{...actors[1],id:700}]})).toBeUndefined();
    const recorded=recordEncounter(base,25,{ordinal:5,encounter:"twins",actors:[...actors]})!;
    expect(closeEncounter(recorded,5,[700])).toBeUndefined();
    expect(closeEncounter(recorded,5,[700,700])).toBeUndefined();
    expect(closeEncounter(recorded,5,[700,702])).toBeUndefined();
    expect(closeEncounter(recorded,5,[701,700])).toEqual({...base,admitted:5});
  });
});
