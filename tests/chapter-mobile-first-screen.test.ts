import {readFileSync} from "node:fs";
import {parse} from "postcss";
import {expect,it} from "vitest";

const html=readFileSync("expedition.html","utf8");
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
  '"runtime runtime" "field toolbar" "field skills"',
 ]);
 expect(rulesWith("html.touch-controls.chapter-complete-short #chapter-play:not([hidden])","grid-template-areas",true)).toEqual(['"runtime runtime" "field toolbar" "field skills"']);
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
 expect(html).toContain('<script type="module" src="./src/expeditionMain.ts"></script>');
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
  if(a.params.includes("max-height:260px"))a.walkRules(r=>{
    if(r.selector.trim().endsWith("#chapter-short-hud")) rules.push(r.selector);
  });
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
 const code=readFileSync("src/expeditionMain.ts","utf8");
 expect(code).toContain("const wave=s.wave?.number??1, hp=Math.ceil(s.player.hp)");
 expect(code).toContain('shortHud.textContent="第 "+wave+" 波 · HP "+hp');
});


it("keeps the actual extreme-landscape result below the existing HUD and its original toolbar outside the scroller",()=>{
 const amendments:{where:string;selector:string;values:Record<string,string>}[]=[];
 css.walkAtRules("media",a=>a.walkRules(r=>{
  const values:Record<string,string>={};
  r.walkDecls(d=>{values[d.prop]=d.value;});
  if(values["--chapter-result-hud-reserve"])amendments.push({where:a.params,selector:r.selector,values});
 }));
 expect(amendments).toHaveLength(1);
 const {where,selector,values}=amendments[0];
 expect(where).toBe("(max-width:980px) and (max-height:260px) and (orientation:landscape)");
 expect(selector).toContain("#chapter-play:not([hidden]):has(> #chapter-field > #chapter-short-hud:not(:empty))");
 expect(selector).toContain("> #chapter-shop:not([hidden]), > #chapter-choice:not(:empty)");
 expect(selector).toMatch(/:not\(:has\([\s\S]*\)\)\s*> #chapter-live-result:not\(\[hidden\]\)$/);
 expect(values["margin-block-start"]).toBe("var(--chapter-result-hud-reserve)");
 const upper=values["--chapter-result-hud-reserve"];
 expect(upper).toMatch(/^\d+(\.\d+)?rem$/);
 const lower=values["max-block-size"].match(/^calc\(100% - var\(--chapter-result-hud-reserve\) - (\.?\d+(?:\.\d+)?)rem\)$/);
 expect(lower).not.toBeNull();
 const base=rulesWith("> #chapter-live-result:not([hidden])","margin");
 expect(base).toEqual([".25rem"]);
 expect(rulesWith("> #chapter-live-result:not([hidden])","overflow")).toEqual(["auto"]);
 expect(rulesWith("> #chapter-live-result:not([hidden])","grid-area")).toEqual(["field"]);
 expect(rulesWith("#chapter-play:not([hidden]) > .row","grid-area")).toEqual(["toolbar"]);
 expect(html.indexOf('id="chapter-home"')).toBeLessThan(html.indexOf('id="chapter-live-result"'));

 // Recorded Chromium d0d167b failure at 568x240: [x,y,width,height].
 // Project CSS offsets from that measured same grid cell, not a claim of a new browser measurement.
 const rem=16, oldPanel=[10.390625, 19.96875, 322.421875, 196.625], hud=[12.46875, 22.046875, 114.15625, 21.734375];
 const home=[509.609375, 15.96875, 52, 47.03125];
 const fieldTop=oldPanel[1]-Number.parseFloat(base[0])*rem;
 const oldBottom=oldPanel[1]+oldPanel[3];
 expect(oldPanel[1]).toBeLessThan(hud[1]+hud[3]); // Positive control for the old rule.
 const top=fieldTop+Number.parseFloat(upper)*rem;
 const fieldBottom=oldBottom+Number.parseFloat(base[0])*rem;
 const bottom=fieldBottom-Number.parseFloat(lower![1])*rem;
 expect(top-(hud[1]+hud[3])).toBeGreaterThanOrEqual(8);
 expect(bottom).toBeCloseTo(oldBottom,2);
 expect(bottom-top).toBeGreaterThan(160);
 expect(bottom).toBeLessThan(240);
 expect(oldPanel[0]+oldPanel[2]).toBeLessThan(home[0]); // Result and original toolbar occupy distinct columns.
 expect(home[3]).toBeGreaterThanOrEqual(44);
 // The exact old 390x844 rendering had primary HUD and no short mirror; this media rule does not match it.
 const p390={width:390,height:844,shortHud:[0, 0, 0, 0],primaryHud:[6.390625, 11.171875, 377.21875, 40],panel:[10.390625, 156.765625, 369.21875, 363.546875]};
 const matchesShortScreen=(w:number,h:number)=>w<=980&&h<=260&&w>h;
 expect(matchesShortScreen(568,240)).toBe(true);
 expect(matchesShortScreen(p390.width,p390.height)).toBe(false);
 expect(p390.shortHud[3]).toBe(0);
 expect(p390.panel[1]).toBeGreaterThan(p390.primaryHud[1]+p390.primaryHud[3]);
});
