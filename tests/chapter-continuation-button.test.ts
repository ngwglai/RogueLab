import {expect,it} from "vitest";
import {paintChapterContinuationButton,stageChapterContinuationButton} from "../src/ui/chapterContinuationButton";

it("never exposes an actionable continuation until paid storage has actually finished opening",()=>{
  const b={hidden:false,disabled:false,textContent:"同局满血继续"};
  stageChapterContinuationButton(b);
  expect(b).toEqual({hidden:true,disabled:true,textContent:"正在读取接续进度…"});
  // A predicted qualification alone cannot release startup.
  paintChapterContinuationButton(b,{ready:false,eligible:true,active:false,blocked:false,label:"同局满血继续"});
  expect(b.disabled).toBe(true);
  paintChapterContinuationButton(b,{ready:true,eligible:false,active:false,blocked:false,label:"同局满血继续"});
  expect(b).toMatchObject({hidden:true,disabled:true});
  paintChapterContinuationButton(b,{ready:true,eligible:true,active:false,blocked:false,label:"同局满血继续"});
  expect(b).toEqual({hidden:false,disabled:false,textContent:"同局满血继续"});
  paintChapterContinuationButton(b,{ready:true,eligible:false,active:true,blocked:true,label:"继续城堡无尽"});
  expect(b).toEqual({hidden:false,disabled:true,textContent:"继续城堡无尽"});
  paintChapterContinuationButton(b,{ready:true,eligible:false,active:true,blocked:false,label:"继续城堡无尽"});
  expect(b).toEqual({hidden:false,disabled:false,textContent:"继续城堡无尽"});
});
