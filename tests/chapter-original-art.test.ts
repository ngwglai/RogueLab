import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {expect,test,vi} from "vitest";
import {CHAPTER_ORIGINAL_ART} from "../src/data/chapterOriginalArt";
import {CHARACTER_SHEETS,FOREST_MOTION_SHEETS} from "../src/data/characterAnimations";
import {EFFECT_SHEETS} from "../src/data/effects";
import {preparedArt,VISUALS} from "../src/data/visuals";
import {artTasks} from "../src/render/prepareArt";

const calls:string[]=[],decoded:string[]=[];
vi.mock("../src/services/resourceUrl",async load=>{
  const real=await load<typeof import("../src/services/resourceUrl")>();
  return {...real,localResourceUrl:async(path:string)=>{calls.push(path);return real.resourceUrl(path);}};
});
vi.mock("../src/services/assets",async load=>{
  const real=await load<typeof import("../src/services/assets")>();
  return {...real,decodeImage:async(url:string)=>{
    decoded.push(url);return {width:128,height:128}; // real WebP decode is in the build/asset test
  }};
});

const cases=[
  ["effects/bloom.webp","skill.bloom","effect.bloom"],
  ["effects/ward.webp","skill.ward","effect.ward"],
  ["weapons/drone.webp","weapon.drone"],
] as const;
test("only the private source overlay contains the new assets; same five immutable static aliases",()=>{
  expect(Object.keys(CHAPTER_ORIGINAL_ART)).toEqual(cases.map(x=>x[0]));
  expect(VISUALS["projectile.drone"]).toBe("effects/drone.webp");
  expect(VISUALS["vfx.spirit"]).toBeDefined();
  for(const [path,...ids] of cases){
    const meta=CHAPTER_ORIGINAL_ART[path];
    const normal=readFileSync("public/assets/"+path),candidate=readFileSync("qa/original-feedback/art/"+path);
    expect(createHash("sha256").update(normal).digest("hex")).toBe(meta.ordinarySha256);
    expect(createHash("sha256").update(candidate).digest("hex")).toBe(meta.sha256);
    expect(candidate.length).toBe(meta.bytes);expect(normal.equals(candidate)).toBe(false);
    for(const id of ids){
      expect(VISUALS[id]).toBe(path);
      expect(EFFECT_SHEETS[id]||CHARACTER_SHEETS[id]||FOREST_MOTION_SHEETS[id]).toBeUndefined();
    }
  }
});

test("actual artTasks resolve each alias group once and use regular keys, not a new effect or projectile",async()=>{
  const keys=new Set<string>();
  const textures={
    exists:(key:string)=>keys.has(key),addImage:(key:string,image:{width:number;height:number})=>{
      keys.add(key);expect([image.width,image.height]).toEqual([128,128]);return {};
    },
    addSpriteSheet(){throw Error("Static artwork became an animation");},get:()=>({}),remove:()=>{},
  };
  const available=artTasks(textures as Parameters<typeof artTasks>[0]);
  try{
    for(const [path,...ids] of cases){
      const group=available.filter(task=>task.name===path);
      expect(group.length).toBe(1);await group[0].prepare(0);
      expect(calls.filter(r=>r==="assets/"+path)).toHaveLength(1);
      const oldIntegrity=Buffer.from(CHAPTER_ORIGINAL_ART[path].ordinarySha256,"hex").toString("base64");
      expect(decoded.at(-1)).toContain("?v="+encodeURIComponent(oldIntegrity));
      for(const id of ids){expect(keys.has("builtin:"+id)).toBe(true);expect(preparedArt.get(id)).toBe(decoded.at(-1));}
    }
  }finally{for(const [, ...ids] of cases)for(const id of ids)preparedArt.delete(id);}
});
