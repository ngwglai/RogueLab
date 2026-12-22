import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {chapterShortHeight,CHAPTER_COMPLETE_SHORT_QUERY} from "../src/ui/chapterShortViewport";
const html=readFileSync(new URL("../chapters-qa.html",import.meta.url),"utf8");
it("compact edition has an explicit, safe-height battle grid and keeps all five actions and four skill targets in normal flow",()=>{
 expect(CHAPTER_COMPLETE_SHORT_QUERY).toContain("orientation: landscape");
 expect(chapterShortHeight(false,844)).toBeUndefined(); // 390x844 and normal edition unaffected
 expect(chapterShortHeight(true,239.7)).toBe(239);
 expect(chapterShortHeight(true,NaN)).toBeUndefined();
 const css=html.slice(html.indexOf("/* Complete edition only"));
 expect(css).toMatch(/height:max\(0px,calc\(var\(--chapter-short-height,100svh\) - var\(--battle-notice\) - var\(--battle-top\) - var\(--battle-bottom\)\)\)/);
 expect(css).toContain('grid-template-areas:"runtime runtime" "field toolbar" "field skills"');
 expect(css).toContain("grid-template-columns:repeat(5,minmax(0,1fr))");
 expect(css).toContain("grid-template-rows:repeat(2,minmax(0,1fr))");
 expect(css).not.toMatch(/#chapter-skills[^{}]*\{[^{}]*(display:none|visibility:hidden)/);
 const root=16, estimated=240-1*root-2*.4*root; // 568×240, without platform physical cutouts
 const skillBudget=estimated-1*root-5.7*root-3*.2*root;
 expect(skillBudget/2).toBeGreaterThanOrEqual(44);
 const actionWidth=(.42*568-4*.15*root)/5;
 expect(actionWidth).toBeGreaterThanOrEqual(44);
});
