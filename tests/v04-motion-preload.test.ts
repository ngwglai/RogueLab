import {expect,it,vi} from "vitest";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {artTasks} from "../src/render/prepareArt";
import {liveV04PlayerFrame,V04_PLAYER_ROLES,v04PlayerArtId} from "../src/render/v04PlayerArt";
import {rangerWalkFrame04,RangerGait04,v04WalkId} from "../src/render/v04RangerGait";
import {preparedArt} from "../src/data/visuals";

vi.mock("../src/services/resourceUrl",()=>({localResourceUrl:async(path:string)=>path,resourceUrl:(p:string)=>p}));
const parseSpriteSheet = createRequire(import.meta.url)("phaser/src/textures/parsers/SpriteSheet.js");

// Read lossless WebP dimensions from the shipped header. The production decoder
// and Phaser parser still run; only the native HTMLImageElement is substituted.
function geometry(path:string):[number,number]{
 const bytes=readFileSync("qa/"+path);
 for(let i=12;i+8<=bytes.length;){
  const chunk=bytes.toString("ascii",i,i+4),len=bytes.readUInt32LE(i+4);
  if(chunk==="VP8X")return [bytes.readUIntLE(i+12,3)+1,bytes.readUIntLE(i+15,3)+1];
  if(chunk==="VP8L"){
   const bits=bytes.readUInt32LE(i+9);
   return [(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1];
  }
  i+=8+len+(len&1);
 }
 throw Error("No lossless dimensions: "+path);
}

it("registers native parser frames after the actual dimension guard for all five role motion and motion-driven walk sheets",async()=>{
 class TestImage {
  width=0;height=0;onload?:()=>void;
  set src(path:string){[this.width,this.height]=geometry(path);queueMicrotask(()=>this.onload?.());}
  decode(){return Promise.resolve();}
  removeAttribute(){}
 }
 vi.stubGlobal("Image",TestImage);
 vi.stubEnv("MODE","chapter-complete");
 vi.stubEnv("VITE_PROGRESS_MODE","preview");
 vi.stubEnv("VITE_CHAPTER_CHARACTER_ART","1");
 vi.stubEnv("VITE_RANGER_GAIT_04","1");
 const frames=new Map<string,Map<string,number[]>>();
 const texture={
  exists:(id:string)=>frames.has(id),
  remove:(id:string)=>frames.delete(id),
  addSpriteSheet(id:string,img:TestImage,config:object){
   const cells=new Map<string,number[]>();frames.set(id,cells);
   const tex={source:[img],add:(name:string|number,_index:number,...rect:number[])=>cells.set(String(name),rect),has:(name:string)=>cells.has(name)};
   parseSpriteSheet(tex,0,0,0,img.width,img.height,config);
   return tex;
  },
 };
 const keys=new Set(V04_PLAYER_ROLES.flatMap(h=>[v04PlayerArtId(h)!,v04WalkId(h)!]));
 const ready=(id:string)=>texture.exists("builtin:"+id);
 try{
  const tasks=artTasks(texture as never,false,false,false,keys);
  expect(tasks).toHaveLength(10);
  await Promise.all(tasks.map(t=>t.prepare(0)));
  for(const character of V04_PLAYER_ROLES){
   const id=v04PlayerArtId(character)!, cells=frames.get("builtin:"+id)!;
   expect(cells.get("3")).toEqual([0,256,384,256]);
   expect(cells.get("4")).toEqual([384,256,384,256]);
   expect(cells.get("5")).toEqual([768,256,384,256]);
   expect(cells.get("6")).toEqual([0,512,384,256]);
   expect(cells.has("7")).toBe(false);
   expect(cells.has("8")).toBe(false);
   const s={chapterTerrain04:"chapter-terrain-04-v1",character,phase:"playing"} as const;
   expect(liveV04PlayerFrame(s,"hurt","",true,ready,false)).toEqual({id,frame:3});
   expect(liveV04PlayerFrame(s,"dash","",true,ready,false)).toEqual({id,frame:4});
   expect(liveV04PlayerFrame({...s,phase:"dying"},"defeat","",true,ready,false)).toEqual({id,frame:5});
  }
  for(const hero of V04_PLAYER_ROLES){
   const id=v04WalkId(hero)!;
   expect(frames.get("builtin:"+id)?.get("15")).toEqual([1152,768,384,256]);
   const gait=new RangerGait04();gait.observe(3,0);gait.observe(3,0);
   expect(rangerWalkFrame04(gait,"run",hero,true,ready)?.id).toBe(id);
   vi.stubEnv("VITE_PROGRESS_MODE","release");
   expect(rangerWalkFrame04(gait,"run",hero,true,ready)?.id).toBe(id);
   gait.observe(0,3);
   expect(rangerWalkFrame04(gait,"run",hero,true,ready)).toBeUndefined();
   expect(rangerWalkFrame04(gait,"run",hero,true,ready,undefined,true)?.id).toBe(id);
   expect(rangerWalkFrame04(gait,"hurt",hero,true,ready,undefined,true)).toBeUndefined();
  }
  vi.stubEnv("MODE","chapter-forest-v2");
  expect(artTasks(texture as never,false,false,false,keys)).toHaveLength(0);
 }finally{
  for(const id of keys)preparedArt.delete(id);
  vi.unstubAllEnvs();vi.unstubAllGlobals();
 }
});

it("selects one of the actual approved files in each native full chapter outcome",async()=>{
 const {createCampaignResultArt}=await import("../src/ui/campaignResultArt");
 const mk=(tagName:string)=>({tagName,dataset:{},children:[] as unknown[],append(n:unknown){this.children.push(n)}});
 const doc={baseURI:"https://example.test/RogueLab/chapters/chapters-qa.html",createElement:mk} as unknown as Document;
 for(const hero of V04_PLAYER_ROLES)for(const outcome of ["victory","defeat"] as const){
  const path="v04-portraits/result-"+outcome+"/"+hero+".webp";
  const frame=createCampaignResultArt(doc,{hero,outcome},()=>({path,pose:outcome}));
  expect(frame.dataset.pose).toBe(outcome);
  expect((frame.children[0] as HTMLImageElement).src).toContain(path);
 }
});
