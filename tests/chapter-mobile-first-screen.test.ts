import {readFileSync} from "node:fs";
import {parse} from "postcss";
import {expect,it} from "vitest";

const html=readFileSync("chapters-qa.html","utf8");
const css=parse(html.match(/<style>([\s\S]*?)<\/style>/)![1]);
function rulesWith(selector:string,property:string,exact=false){
 const results:string[]=[];
 css.walkRules(r=>{
  if(exact?r.selector!==selector:!r.selector.includes(selector))return;
  r.walkDecls(property,d=>{results.push(d.value);});
 });
 return results;
}
it("scopes the one-screen grid and settings reordering to active narrow touch play",()=>{
 expect(rulesWith("#chapter-play:not([hidden])","grid-template-areas")).toEqual([
  '"runtime" "toolbar" "field" "skills" "hint"',
  '"runtime runtime" "field toolbar" "field skills" "field hint"',
 ]);
 expect(rulesWith("#chapter-play:not([hidden])","height").some(v=>v.startsWith("calc(100svh"))).toBe(true);
 css.walkAtRules("media",a=>a.walkRules(r=>{
  expect(r.selector.startsWith("html.touch-controls ")).toBe(true);
  expect(r.selector).toContain("#chapter-play:not([hidden])");
 }));
 for(const edge of ["top","right","bottom","left"])expect(html).toContain("env(safe-area-inset-"+edge);
 expect(rulesWith("#chapter-mobile-back","display")).toContain("inline-flex");
 expect(rulesWith("main:has(> #chapter-play:not([hidden]))","position")).toContain("fixed");
});
it("keeps World input targets, at least 44px menu and skill hit boxes and native audio navigation",()=>{
 expect(html).toContain('<button type="button" id="chapter-joy" data-joystick');
 expect(rulesWith("#chapter-joy","width",true)).toEqual(["76px"]);
 expect(rulesWith("#chapter-joy","height",true)).toEqual(["76px"]);
 expect(rulesWith("#chapter-skills button","min-height")).toContain("48px");
 expect(rulesWith("> #chapter-skills","grid-template-columns")[0]).toBe("repeat(2,minmax(0,1fr))");
 expect(rulesWith(".row button","min-height")).toContain("44px");
 expect(rulesWith("#chapter-game","touch-action")).toEqual(["none"]);
 expect(rulesWith("#chapter-game","height")).toContain("100%");
 for(const id of ["chapter-pause","chapter-save","chapter-shop-toggle","chapter-home","chapter-cast"])expect(html).toContain('id="'+id+'"');
 for(const id of ["chapter-mobile-settings","chapter-notice"]){
  expect(html).toContain('href="#'+id+'"');
  expect(html).toContain('id="'+id+'"');
 }
 expect(html).toContain('<script type="module" src="./src/chapterQaMain.ts"></script>');
});
it("contains long status, cards and shop in scrolling modules rather than clipping battle controls",()=>{
 expect(rulesWith("#chapter-runtime","overflow")).toContain("auto");
 expect(rulesWith("#chapter-notice","overflow")).toContain("auto");
 expect(rulesWith(":is(#chapter-choice,#chapter-shop)","grid-area")).toContain("field");
 expect(rulesWith(":is(#chapter-choice,#chapter-shop)","overflow")).toContain("auto");
 expect(rulesWith("body:has","overflow")).toEqual([]);
 expect(html).toContain("orientation:landscape");
});

it("mirrors the live wave and HP only as a non-blocking, menu-aware extreme landscape overlay",()=>{
 const rules:string[]=[];
 css.walkAtRules("media",a=>{
  if(a.params.includes("max-height:260px"))a.walkRules(r=>{rules.push(r.selector);});
 });
 expect(rules).toHaveLength(2);
 expect(rules.every(r=>r.includes("#chapter-short-hud"))).toBe(true);
 expect(rules[1]).toContain("#chapter-shop:not([hidden])");
 expect(rules[1]).toContain("#chapter-choice:not(:empty)");
 expect(rulesWith("#chapter-short-hud","display")).toEqual(["none","block","none"]);
 expect(rulesWith("#chapter-short-hud","position")).toEqual(["absolute"]);
 expect(rulesWith("#chapter-short-hud","pointer-events")).toEqual(["none"]);
 expect(rulesWith("#chapter-short-hud","grid-area")).toEqual([]);
 expect(html).toContain('<section id="chapter-field"><div id="chapter-game"></div><span id="chapter-short-hud" aria-hidden="true">');
 const code=readFileSync("src/chapterQaMain.ts","utf8");
 expect(code).toContain("const wave=s.wave?.number??1, hp=Math.ceil(s.player.hp)");
 expect(code).toContain('shortHud.textContent="第 "+wave+" 波 · HP "+hp');
});
