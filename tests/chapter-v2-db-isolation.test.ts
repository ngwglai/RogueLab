import {expect,it,vi} from "vitest";
import {CHAPTER_V2_CARD_POOL} from "../src/core/chapterCardEdition";
import {World} from "../src/core/world";
import {grantForestCard} from "../src/core/forestRewards";
import {ROGUELAB_DB_NAME} from "../src/services/saveNamespace";
import {
  CHAPTER_V2_DATABASE,CHAPTER_QA_DATABASE,emptyChapterSlot,nextChapterSlot,
  readChapterSlot,updateChapterSlot,
} from "../src/services/expeditionStorage";

it("opens only the v2 database; previous editions, ordinary and fixtures are not opened or written",async()=>{
  const id=(n:number)=>n.toString(16).padStart(32,"0");
  const old=nextChapterSlot(emptyChapterSlot(),0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:50,id:id(1)});
  const oldWithBoth=nextChapterSlot(old,old.revision,{kind:"start",chapter:"forest",hero:"warrior",mode:"standard",seed:51,id:id(2)});
  const dbs=new Map<string,Map<string,unknown>>();
  dbs.set(CHAPTER_QA_DATABASE,new Map([["campaign",structuredClone(oldWithBoth)]]));
  dbs.set(ROGUELAB_DB_NAME,new Map([["run",{protected:"ordinary fake data"}]]));
  const previous="roguelab-private-four-chapters-c22-v1";
  const detached="roguelab-private-four-chapters-c23b-v1";
  dbs.set(previous,new Map([["campaign",{prior:"C22 sentinel"}],["forest-continuation-v1",{prior:"F4 sentinel"}]]));
  dbs.set(detached,new Map([["campaign",{prior:"C23b sentinel"}]]));
  const oldSealed=structuredClone(dbs.get(previous));
  const detachedSealed=structuredClone(dbs.get(detached));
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
        const commands:(()=>void)[]=[];
        const pending=new Map<string,unknown>();
        let aborted=false;
        const tx={
          oncomplete:undefined as (()=>void)|undefined,
          onabort:undefined as (()=>void)|undefined,
          abort(){aborted=true;},
          objectStore(actual:string){
            expect(actual).toBe("chapters");
            return {
              get(key:string){
                const request={result:undefined as unknown,onsuccess:undefined as (()=>void)|undefined};
                commands.push(()=>{request.result=structuredClone(bytes!.get(key));request.onsuccess?.();});
                return request;
              },
              put(value:unknown,key:string){pending.set(key,structuredClone(value));},
            };
          },
        };
        queueMicrotask(()=>{
          for(const apply of commands)apply();
          if(aborted){tx.onabort?.();return;}
          for(const [k,v] of pending)bytes!.set(k,v);
          tx.oncomplete?.();
        });
        return tx;
      },
    };
    const req={result:db,onsuccess:undefined as (()=>void)|undefined,onupgradeneeded:undefined as (()=>void)|undefined};
    queueMicrotask(()=>{if(newlyCreated)req.onupgradeneeded?.();req.onsuccess?.();});
    return req;
  }});
  try{
    const lane="chapters-v2";
    expect(await readChapterSlot(lane)).toEqual(emptyChapterSlot()); // no auto-read or migration
    expect(opens).toEqual([CHAPTER_V2_DATABASE]);
    const start=await updateChapterSlot(0,{kind:"start",chapter:"forest",hero:"warrior",mode:"standard",seed:706,id:id(3)},lane);
    expect(start.current?.chapterCardPool).toBe(CHAPTER_V2_CARD_POOL);
    expect([...dbs.get(CHAPTER_V2_DATABASE)!.keys()].sort()).toEqual(["campaign","forest-continuation-v1"]);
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
    expect(restored.current?.chapterCardPool).toBe(CHAPTER_V2_CARD_POOL);
    expect(restored.current?.journey?.growth?.overflowShield).toBeUndefined();
    expect(restored.backup?.journey?.growth?.overflowShield).toBe(90);
    expect(opens).toEqual([CHAPTER_V2_DATABASE]);
    expect(await readChapterSlot()).toEqual(oldWithBoth);
    expect(opens).toEqual([CHAPTER_V2_DATABASE,CHAPTER_QA_DATABASE]);
    expect(dbs.get(CHAPTER_QA_DATABASE)?.get("campaign")).toEqual(oldWithBoth);
    expect(dbs.get(previous)).toEqual(oldSealed);
    expect(dbs.get(detached)).toEqual(detachedSealed);
    expect(dbs.get(ROGUELAB_DB_NAME)?.get("run")).toEqual({protected:"ordinary fake data"});
    expect(dbs.get(fixture)?.get("run")).toEqual({protected:"other QA fake data"});
  }finally{vi.unstubAllGlobals();}
});
