import {expect,it} from "vitest";
import {ENDLESS_CHAPTERS,ENDLESS_ROSTER,encounterPool} from "../src/data/endlessEncounterRoster";
import {closeEncounter,decodeEncounterSchedule,newEncounterSchedule,offerEncounter,pendingEncounter,recordEncounter,selectEncounter} from "../src/core/endlessEncounterSchedule";
import {createRun} from "../src/core/create";
import {random} from "../src/core/math";
const reopen=(s:unknown,wave?:number)=>decodeEncounterSchedule(JSON.parse(JSON.stringify(s)),wave)!;

it("uses the exact original four in each mode and distinct 4/8/12/16 prefixes from wave 25",()=>{
  for(const [i,chapter] of ENDLESS_CHAPTERS.entries()){
    const pool=encounterPool(chapter);
    expect(pool).toHaveLength(4*(i+1));
    for(const mode of ["standard","endless"] as const)for(let j=1;j<=4;j++){
      const seen=selectEncounter(chapter,mode,196,j);
      expect(seen).toEqual({chapter,ordinal:j,wave:j*5,encounter:{...ENDLESS_ROSTER[chapter][j-1],home:chapter}});
    }
    expect(selectEncounter(chapter,"standard",196,5)).toBeUndefined();
    const actual=new Set(Array.from({length:256},(_,seed)=>selectEncounter(chapter,"endless",seed,5)?.encounter.id));
    expect([...actual].sort()).toEqual(pool.map(x=>x.id).sort());
    expect([...actual]).not.toContain("mirrorMaiden");expect([...actual]).not.toContain("eclipseSaint");
  }
});

it("retains the fixed seed across reload, unrelated live RNG, and capacity/adapter retries",()=>{
  const start=newEncounterSchedule(0x9cf41200,"castle","endless");
  const world=createRun("endless","ranger",start.seed);
  let current=start;
  const seen:string[]=[];
  for(let ordinal=1;ordinal<=64;ordinal++){
    const wave=ordinal*5;
    expect(pendingEncounter(current,wave-1)).toBeUndefined();
    const selected=pendingEncounter(current,wave)!;
    expect(selected.wave).toBe(wave);
    for(let i=0;i<9;i++){
      random(world);
      expect(offerEncounter(current,wave+i,()=>false)).toEqual({kind:"unsupported",selection:selected});
      expect(reopen(current,wave+i)).toEqual(current);
    }
    const actors=selected.encounter.members.map((kind,i)=>({id:ordinal*4+i+1,kind}));
    const receipt={ordinal,encounter:selected.encounter.id,actors};
    current=recordEncounter(current,wave,receipt)!;
    expect(current.admitted).toBe(ordinal);
    const active=reopen(current,wave+4);
    expect(pendingEncounter(active,wave+10)).toBeUndefined();
    expect(recordEncounter(active,wave+10,receipt)).toBeUndefined();
    current=closeEncounter(active,ordinal,actors.map(x=>x.id))!;
    expect(closeEncounter(current,ordinal,actors.map(x=>x.id))).toBeUndefined();
    seen.push(selected.encounter.id);
  }
  expect(world.rng).not.toBe(start.seed);
  expect(seen).toEqual(Array.from({length:64},(_,i)=>selectEncounter("castle","endless",start.seed,i+1)!.encounter.id));
  expect(seen.slice(0,12)).toEqual(["eina","shion","mia","selena","witch","warden","titan","crystalQueen","shion","nicole","alice","wolfKing"]);
});

it("twins require both distinct actual actor receipts and close only once after both defeat IDs",()=>{
  const s={...newEncounterSchedule(4027,"cavern","endless"),admitted:2};
  expect(pendingEncounter(s,15)?.encounter.members).toEqual(["narlie","noya"]);
  const left={id:101,kind:"narlie"} as const,right={id:102,kind:"noya"} as const;
  const record={ordinal:3,encounter:"twins"} as const;
  for(const actors of [[left],[left,{...right,id:101}],[right,left]])expect(recordEncounter(s,15,{...record,actors})).toBeUndefined();
  const saved=recordEncounter(s,15,{...record,actors:[left,right]})!;
  expect(decodeEncounterSchedule(saved,14)).toBeUndefined();
  const round=reopen(saved,26);
  for(const actors of [[101],[101,101],[101,200]])expect(closeEncounter(round,3,actors)).toBeUndefined();
  expect(closeEncounter(round,2,[101,102])).toBeUndefined();
  const next=closeEncounter(round,3,[102,101])!;
  expect(pendingEncounter(next,26)?.encounter.id).toBe("crystalQueen");
  expect(pendingEncounter(next,26)?.wave).toBe(20);
});

it("rejects corrupted cursor, foreign identity and unavailable adapters rather than admitting old kinds",()=>{
  const s={...newEncounterSchedule(17,"castle","endless"),admitted:4};
  const e=pendingEncounter(s,25)!;
  expect(offerEncounter(s,25,(x,arena)=>x.home===arena).kind).toBe(e.encounter.home==="castle"?"ready":"unsupported");
  expect(offerEncounter(s,26,()=>true)).toEqual({kind:"ready",selection:e});
  expect(recordEncounter(s,25,{ordinal:5,encounter:e.encounter.id,actors:[{id:900,kind:"mirrorMaiden"}]})).toBeUndefined();
  for(const f of [{seed:1.5},{chapter:"eclipse"},{rng:5},{active:undefined},{admitted:-1},{mode:"survival"}])
    expect(decodeEncounterSchedule({...s,...f})).toBeUndefined();
});
