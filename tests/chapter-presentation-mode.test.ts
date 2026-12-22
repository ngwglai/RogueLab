import {afterEach,expect,it,vi} from "vitest";
import {chapterPresentationMode} from "../src/core/chapterEdition";
import {ChapterDesktopKeys,readChapterKeyBindings} from "../src/input/chapterDesktopKeys";
import {defaultChapterDisplayPrefs,chapterPlayerAlpha,shouldPauseChapterOnBlur} from "../src/input/chapterDisplayPrefs";
import {GameScene} from "../src/render/scene";

vi.mock("phaser",()=>({default:{Scene:class Scene {}}}));
afterEach(()=>vi.unstubAllEnvs());

it.each([["chapter-forest-v2","",true],["chapter-complete","chapters-complete-v1",true],
  ["chapter-complete","",false],["production","chapters-complete-v1",false],["private-qa","chapters-complete-v1",false]] as const)(
  "%s uses only the authorized chapter input and optional presentation routes", (mode,edition,active)=>{
    vi.stubEnv("MODE",mode);vi.stubEnv("VITE_CHAPTER_EDITION",edition);
    expect(chapterPresentationMode()).toBe(active);
    const desktop=new ChapterDesktopKeys(readChapterKeyBindings());
    expect(desktop.assign("right","ArrowRight")).toBe(true);
    const scene=new GameScene();
    scene.chapterDesktop=desktop;
    scene.chapterDisplay={...defaultChapterDisplayPrefs(),ownOpacity:.35,damageNumbers:false,flash:false,autoPause:true};
    Object.assign(scene,{keys:Object.fromEntries(["A","D","W","S","Q","E","R","SPACE"].map(key=>[key,{isDown:key==="A"}])),
      input:{mousePointer:{x:0,y:0,isDown:false}},scale:{width:375,height:531}});
    desktop.down("ArrowRight");
    expect(scene.inputState().x).toBe(active?1:-1);
    scene.clearQueuedInput(); // The existing blur/dialog/pause handler calls this endpoint.
    expect(desktop.movement().x).toBe(active?0:1);
    const prefs=scene["activeChapterDisplay"];
    expect(prefs?.ownOpacity??1).toBe(active?.35:1);
    expect(prefs?.damageNumbers??true).toBe(!active);
    expect(chapterPlayerAlpha(true,.055,prefs?.flash)).toBe(active?.78:.55);
    expect(shouldPauseChapterOnBlur(prefs??defaultChapterDisplayPrefs(),"playing",false,false,false)).toBe(active);
    expect(prefs?.flash).toBe(active?false:undefined);
  },
);
