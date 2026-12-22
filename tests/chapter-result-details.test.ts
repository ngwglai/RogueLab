import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {createChapterRun, type ChapterResult} from "../src/core/chapterProgress";
import {CASTLE_MULTI_STOP, CAVERN_MULTI_STOP, GARDEN_MULTI_STOP} from "../src/core/chapterRules";
import {chapterResultDetails,chapterStarReasons} from "../src/ui/chapterResultDetails";
import {decodeChapterSlot,emptyChapterSlot,nextChapterSlot} from "../src/services/chapterQaStorage";

const lane="chapters-v2" as const;
const id=(n:number)=>n.toString(16).padStart(32,"0");
const row=(n:number,props:Partial<ChapterResult>={}):ChapterResult=>({
  id:id(n),chapter:"forest",hero:"ranger",mode:"standard",victory:true,stars:3,bosses:4,deaths:0,seconds:796.5,...props,
});
const stored=(...results:ChapterResult[])=>decodeChapterSlot({version:1,revision:7,progress:{version:1,results}},lane);
const details=(...results:ChapterResult[])=>chapterResultDetails(stored(...results),undefined)!;

describe("explain only four-chapter results that the same-version save confirms",()=>{
  it.each([
    [true,3,1,1,[true,false,false]],
    [true,4,1,2,[true,true,false]],
    [true,3,0,2,[true,false,true]],
    [true,4,0,3,[true,true,true]],
    [false,4,1,0,[false,false,false]],
  ] as const)("reconciles victory %s, bosses %s and deaths %s into the existing %s stars",
  (victory,bosses,deaths,stars,want)=>{
    const result=row(1,{victory,bosses,deaths,stars,seconds:victory?796.5:770});
    const out=details(result);
    expect(out.stars).toBe(stars);
    expect(out.conditions.map(x=>x.earned)).toEqual(want);
    expect(out.conditions.filter(x=>x.earned)).toHaveLength(stars);
    if(!victory){
      expect(out.conditions[1].reason).toContain("4 名首领");
      expect(out.conditions[1].reason).toContain("未完成第20波");
      expect(out.conditions[2].reason).toContain("1 次");
      expect(out.unlocks[0].detail).toContain("未解锁");
    }
  });

  it("separates a worse present result from the true old high and already-open paths",()=>{
    const first=row(1), more=row(2,{victory:false,bosses:1,stars:0,deaths:2,seconds:340});
    const s=stored(first,more), before=JSON.stringify(s);
    const recent=chapterResultDetails(s,undefined)!;
    expect(recent).toMatchObject({recordId:more.id,stars:0,previousBest:3,best:3});
    expect(recent.unlocks.slice(0,2).map(x=>x.detail)).toEqual(["已解锁，回营可选。","已解锁，回营可选。"]);
    expect(chapterResultDetails(s,undefined)).toEqual(recent);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("uses core route order, reports first unlock only once and never promises another map's same-run continuation",()=>{
    const forest=row(1,{stars:1,bosses:3,deaths:1});
    expect(details(forest).unlocks[0].detail).toContain("本局解锁");
    expect(details(forest).unlocks[1].detail).toContain("未解锁");
    const cavern=row(2,{chapter:"cavern"});
    const out=details(forest,cavern);
    expect(out.unlocks.map(x=>x.key)).toEqual(["next","endless"]);
    expect(out.unlocks.every(x=>x.detail.includes("本局解锁"))).toBe(true);
    const garden=row(3,{chapter:"garden"}), castle=row(4,{chapter:"castle"});
    expect(details(forest,cavern,garden,castle).unlocks[0].detail).toContain("最后一关");
  });

  it("does not let a mere star row, an ongoing match, or an unrecorded terminal claim settlement",()=>{
    const s=stored(row(1));
    const empty=emptyChapterSlot();
    const running=createChapterRun(empty.progress,"forest","ranger","standard",27,id(1));
    expect(chapterResultDetails(empty,undefined)).toBeUndefined();
    expect(chapterResultDetails(s,undefined,running)).toBeUndefined();
    expect(details(row(1)).unlocks.at(-1)?.detail).toContain("当前这场不能同局接续");
    const started=nextChapterSlot(empty,0,{kind:"start",chapter:"forest",hero:"ranger",mode:"standard",seed:3,id:id(2)},lane);
    const dead=structuredClone(started.current!);dead.phase="dead";dead.player.hp=0;dead.revival!.deaths=1;
    expect(chapterResultDetails(started,undefined,dead)).toBeUndefined();
  });

  it.each([[CAVERN_MULTI_STOP,"cavern",70],[GARDEN_MULTI_STOP,"garden",70],[CASTLE_MULTI_STOP,"castle",35]] as const)(
  "%s preserves the actual cap and never mislabels zero stars as a finite loss or re-unlock",
  (supportedStop,chapter,wave)=>{
    const routes=[row(1),row(2,{chapter:"cavern"}),row(3,{chapter:"garden"}),row(4,{chapter:"castle"})];
    const stop=row(5,{mode:"endless",victory:false,stars:0,bosses:wave/5,seconds:1800,deaths:0,chapter,supportedStop});
    const end=details(...routes,stop);
    expect(end.conditions).toEqual([]);
    expect(end.headline).toContain("挑战已完成");
    expect(end.detail).toContain("第"+wave+"波");
    expect(end).toMatchObject({stars:0,previousBest:3,best:3});
    expect(end.unlocks[1].detail).toBe("已解锁，回营可选。");
  });

  it("labels same-run endless separately when its real ledger has closed, leaving the source record untouched",()=>{
    const s=stored(row(1));
    // Presentation-only structural arm. The same-version codec and existing Forest
    // integration tests own validation/credit for the actual continued World.
    const carried={recordId:id(1),phase:"dead"} as NonNullable<Parameters<typeof chapterResultDetails>[1]>["current"];
    const history={version:1 as const,eligible:id(1),current:carried,standard:[],
      endless:[{id:id(1),kills:2116,bosses:4,dust:0,starGain:0}]};
    const view=chapterResultDetails(s,history)!;
    expect(view.headline).toBe("森林同局无尽已结束");
    expect(view).toMatchObject({stars:0,previousBest:3,best:3,conditions:[]});
    expect(view.unlocks.at(-1)?.detail).toContain("不能重复接续");
    expect(s.progress.results[0].stars).toBe(3);
    expect(chapterStarReasons(row(2,{victory:false,mode:"endless",stars:0}))).toEqual([]);
  });
});


it("mounts the stored and live details in the actual chapter page without replacing the old buttons",()=>{
  const html=readFileSync(new URL("../chapters-qa.html",import.meta.url),"utf8");
  const camp=html.indexOf('<section id="chapter-camp"'), play=html.indexOf('<section id="chapter-play"');
  expect(camp).toBeGreaterThan(-1);
  expect(play).toBeGreaterThan(camp);
  for(const id of ["chapter-camp-result","chapter-camp-result-body","chapter-live-result"]){
    const marker='id="'+id+'"';
    const at=html.indexOf(marker);
    expect(at).toBeGreaterThan(camp);
    expect(html.indexOf(marker,at+marker.length)).toBe(-1);
    if(id==="chapter-live-result") expect(at).toBeGreaterThan(play);
    else expect(at).toBeLessThan(play);
  }
  expect(html.slice(play)).toContain('id="chapter-home"');
});
