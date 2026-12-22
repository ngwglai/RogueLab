import {expect,test} from "vitest";
import {V04_PLAYER_VISUALS, V04_PLAYER_ROLES,neutralV04PlayerArt,liveV04PlayerFrame,v04PlayerSheet,v04PlayerArtId} from "../src/render/v04PlayerArt";
const fixtures=V04_PLAYER_ROLES.map(character=>({character,chapterTerrain04:"chapter-terrain-04-v1" as const,phase:"playing" as const}));
test("only defined, decoded, gated idle masters can switch to the v04 artwork",()=>{
  expect(Object.keys(V04_PLAYER_VISUALS)).toHaveLength(5);
  for(const s of fixtures) {
    expect(neutralV04PlayerArt(s,"idle","",true,k=>k in V04_PLAYER_VISUALS)).toBe("forest.player."+s.character+".v04-motion");
    expect(neutralV04PlayerArt(s,"idle","",true,()=>false)).toBeUndefined();
    expect(neutralV04PlayerArt(s,"idle","",false,()=>true)).toBeUndefined();
    expect(neutralV04PlayerArt({...s,chapterTerrain04:undefined},"idle","",true,()=>true)).toBeUndefined();
    expect(neutralV04PlayerArt(s,"idle","prepare",true,()=>true)).toBeUndefined();
    for(const action of ["run","cast","dash","hurt","defeat","revive"])
      expect(neutralV04PlayerArt(s,action,"",true,()=>true)).toBeUndefined();
  }
});

test("every selected live character key prepares privately without a generic catalog row",async()=>{
 const {vi}=await import("vitest");
 vi.stubEnv("MODE","chapter-complete");vi.stubEnv("VITE_CHAPTER_CHARACTER_ART","1");
 try{
  const {artTasks}=await import("../src/render/prepareArt");
  const manager={exists:()=>false} as never;
  for(const role of V04_PLAYER_ROLES){
    const id="forest.player."+role+".v04-motion";
    expect(artTasks(manager,false,false,false,new Set([id])).map(a=>[a.group,a.name])).toEqual([["04角色样稿","v04-players/"+role+".webp"]]);
  }
 }finally{vi.unstubAllEnvs();}
});

test("draws only genuine authored pose transitions with an approved frame index, never forcing timing or substituting a spell",()=>{
 const ready=()=>true, ranger=fixtures[0],warrior=fixtures[1],meilu=fixtures[3];
 expect(liveV04PlayerFrame(ranger,"run","prepare",true,ready,false)?.frame).toBe(1);
 expect(liveV04PlayerFrame(ranger,"cast","release",true,ready,false)?.frame).toBe(2);
 expect(liveV04PlayerFrame(ranger,"hurt","release",true,ready,false)).toMatchObject({frame:3});
 expect(liveV04PlayerFrame(warrior,"cast","release",true,ready,false)?.frame).toBe(2);
 expect(v04PlayerSheet(v04PlayerArtId(warrior.character)!)?.frames).toBe(7);
 expect(liveV04PlayerFrame(meilu,"cast","prepare",true,ready,true)?.frame).toBe(2);
 expect(liveV04PlayerFrame(meilu,"cast","release",true,ready,false)).toBeUndefined();
 expect(liveV04PlayerFrame(meilu,"cast","bloom",true,ready,false)).toBeUndefined();
 expect(liveV04PlayerFrame(meilu,"run","",true,ready,false)).toBeUndefined();
});

test("defeat art follows dying/dead/revive prompts, not actual revival action",()=>{
 const run={chapterTerrain04:"chapter-terrain-04-v1",character:"ranger"} as const;
 for(const phase of ["dying","dead","revive"] as const)
   expect(liveV04PlayerFrame({...run,phase},"defeat","",true,()=>true,false)?.frame).toBe(5);
 expect(liveV04PlayerFrame({...run,phase:"reviving"},"revive","",true,()=>true,false)).toBeUndefined();
});
test("keeps all five live action frame indices legal without changing the run",()=>{
 for(const run of fixtures){
  const id=v04PlayerArtId(run.character)!;
  expect(v04PlayerSheet(id)).toEqual({frameWidth:384,frameHeight:256,frames:7});
  expect(liveV04PlayerFrame(run,"hurt","release",true,()=>true,false)).toEqual({id,frame:3});
  expect(liveV04PlayerFrame(run,"dash","prepare",true,()=>true,false)).toEqual({id,frame:4});
  expect(liveV04PlayerFrame({...run,phase:"dying"},"defeat","",true,()=>true,false)).toEqual({id,frame:5});
  expect(liveV04PlayerFrame({...run,phase:"reviving"},"revive","",true,()=>true,false)).toBeUndefined();
  expect(liveV04PlayerFrame(run,"hurt","",true,()=>false,false)).toBeUndefined();
 }
});

test("each eye blink consumes only slot 6 during a small genuine idle period",()=>{
 for(const [index,run] of fixtures.entries()){
  const ready=()=>true,id=v04PlayerArtId(run.character)!;
  const during={...run,time:3.67-index*.37},after={...during,time:during.time+.12};
  expect(liveV04PlayerFrame(during,"idle","",true,ready,false)).toEqual({id,frame:6});
  expect(liveV04PlayerFrame(after,"idle","",true,ready,false)).toEqual({id,frame:0});
  expect(liveV04PlayerFrame(during,"idle","prepare",true,ready,false)?.frame).toBe(1);
  expect(liveV04PlayerFrame(during,"hurt","",true,ready,false)?.frame).toBe(3);
  expect(liveV04PlayerFrame(during,"dash","",true,ready,false)?.frame).toBe(4);
 }
});
