import {expect,it,vi} from "vitest";
import {CHAPTER_C22_CARD_POOL} from "../src/core/chapterCardEdition";
import {World} from "../src/core/world";
import {grantForestCard} from "../src/core/forestRewards";
import {ROGUELAB_DB_NAME} from "../src/services/saveNamespace";
import {
  CHAPTER_C22_DATABASE,CHAPTER_QA_DATABASE,emptyChapterSlot,nextChapterSlot,
  readChapterSlot,updateChapterSlot,
} from "../src/services/chapterQaStorage";

it("uses a physically separate DB name for C22; ordinary/98/fixture databases are never opened by the candidate",async()=>{
  const id=(n:number)=>n.toString(16).padStart(32,"0");
  const old=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:50,id:id(1)});
  const oldWithBoth=nextChapterSlot(old,old.revision,{kind:"start",chapter:"forest",hero:"warrior",mode:"standard",seed:51,id:id(2)});
  const dbs=new Map<string,Map<string,unknown>>();
  dbs.set(CHAPTER_QA_DATABASE,new Map([["campaign",structuredClone(oldWithBoth)]]));
  dbs.set(ROGUELAB_DB_NAME,new Map([["run",{protected:"ordinary fake data"}]]));
  const fixture="roguelab-cavern-qa-v1";
  dbs.set(fixture,new Map([["run",{protected:"other QA fake data"}]]));
  const opens:string[]=[];
  vi.stubGlobal("indexedDB",{open(name:string,version:number){
    expect(version).toBe(1);opens.push(name);
    let bytes=dbs.get(name),newlyCreated=false;
    if(!bytes){bytes=new Map();dbs.set(name,bytes);newlyCreated=true;}
    const db={
      close(){},
      createObjectStore(store:string){expect(store).toBe("chapters");},
      transaction(store:string,_mode:string){
        expect(store).toBe("chapters");
        const tx={
          oncomplete:undefined as (()=>void)|undefined,
          onabort:undefined as (()=>void)|undefined,
          abort(){queueMicrotask(()=>tx.onabort?.());},
          objectStore(actual:string){
            expect(actual).toBe("chapters");
            return {
              get(key:string){
                const request={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};
                queueMicrotask(()=>{request.result=structuredClone(bytes!.get(key));request.onsuccess?.();});
                return request;
              },
              put(value:unknown,key:string){bytes!.set(key,structuredClone(value));queueMicrotask(()=>tx.oncomplete?.());},
            };
          },
        };
        return tx;
      },
    };
    const req={result:db,onsuccess:undefined as (()=>void)|undefined,onupgradeneeded:undefined as (()=>void)|undefined};
    queueMicrotask(()=>{if(newlyCreated)req.onupgradeneeded?.();req.onsuccess?.();});
    return req;
  }});
  try{
    const lane="chapters-c22";
    expect(await readChapterSlot(lane)).toEqual(emptyChapterSlot()); // no auto-read or migration
    expect(opens).toEqual([CHAPTER_C22_DATABASE]);
    const start=await updateChapterSlot(0,{kind:"start",chapter:"forest",hero:"warrior",mode:"standard",seed:706,id:id(3),
      cardPool:CHAPTER_C22_CARD_POOL},lane);
    const w=new World(start.current!);
    expect(grantForestCard(w.s,"life_overflow","positive")).toBe(true);
    w.heal(90);
    const saved=await updateChapterSlot(start.revision,{kind:"save",run:w.s},lane);
    expect(saved.current?.journey?.growth?.overflowShield).toBe(90);
    expect(saved.backup?.journey?.growth?.overflowShield).toBeUndefined();
    const reopened=await readChapterSlot(lane);
    expect(reopened).toEqual(saved);
    const restored=await updateChapterSlot(saved.revision,{kind:"restore-backup"},lane);
    expect(restored.current?.recordId).toBe(id(3));
    expect(restored.current?.chapterCardPool).toBe(CHAPTER_C22_CARD_POOL);
    expect(restored.current?.journey?.growth?.overflowShield).toBeUndefined();
    expect(restored.backup?.journey?.growth?.overflowShield).toBe(90);
    expect(opens).toEqual([CHAPTER_C22_DATABASE]);
    expect(await readChapterSlot()).toEqual(oldWithBoth);
    expect(opens).toEqual([CHAPTER_C22_DATABASE,CHAPTER_QA_DATABASE]);
    expect(dbs.get(CHAPTER_QA_DATABASE)?.get("campaign")).toEqual(oldWithBoth);
    expect(dbs.get(ROGUELAB_DB_NAME)?.get("run")).toEqual({protected:"ordinary fake data"});
    expect(dbs.get(fixture)?.get("run")).toEqual({protected:"other QA fake data"});
  }finally{vi.unstubAllGlobals();}
});
