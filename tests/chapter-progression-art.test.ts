import {describe,expect,it} from "vitest";
import {FOREST_CARDS,FOREST_WEAPONS,universalIds} from "../src/data/cards/starlight";
import {chapterTalentPath,type ChapterForestTrack} from "../src/core/chapterForestTalents";
import {progressionArt} from "../src/ui/chapterProgressArt";

const tracks=["expedition","armament","guardian"] as const satisfies readonly ChapterForestTrack[];

describe("shared semantic progression artwork",()=>{
  it("maps every actual card ID explicitly, including gated and experimental entries without granting them",()=>{
    const rows=[...FOREST_CARDS.values()];
    const missing=rows.filter(x=>!progressionArt(x.id).mapped);
    expect(missing.map(x=>x.id)).toEqual([]);
    for(const c of rows){
      const a=progressionArt(c.id,c.category==="forge"?"forge":"card");
      expect(a.id).toBe(c.id);expect(a.label).toBe(c.name);
      expect(a.family).toBe(c.universal?"weapon":c.category);
      expect(a.svg).toMatch(/^<svg viewBox="0 0 64 64"/);
    }
    for(const c of ["ghost","__proto__","constructor","toString"]){
      expect(progressionArt(c).mapped).toBe(false);
      expect(progressionArt(c).atlas).toBeUndefined();
    }
    expect(new Set(rows.filter(x=>x.category==="negative").map(x=>progressionArt(x.id).svg)).size).toBe(8);
    expect(new Set(rows.filter(x=>x.category.startsWith("mastery")).map(x=>progressionArt(x.id).svg)).size).toBe(12);
  });
  it("uses the exact same SVG and alpha atlas for the eight weapons on either stable ID",()=>{
    for(const id of universalIds){
      expect(progressionArt(id,"weapon")).toEqual(progressionArt(FOREST_WEAPONS[id].card));
    }
    expect(new Set(universalIds.map(x=>progressionArt(x,"weapon").svg)).size).toBe(8);
  });
  it("assigns one descriptive, visibly distinct emblem to each actual talent node",()=>{
    const rows=tracks.flatMap(x=>chapterTalentPath({},0,x));
    expect(rows).toHaveLength(27);
    const art=rows.map(x=>progressionArt(x.key,"talent"));
    expect(art.filter(x=>x.mapped)).toHaveLength(27);
    expect(art.map(x=>x.label)).toEqual(rows.map(x=>x.name));
    expect(new Set(art.map(x=>x.svg)).size).toBe(27);
  });
});
