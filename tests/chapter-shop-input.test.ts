import {expect,it} from "vitest";
import {chapterShopCanToggle,chapterShopKey} from "../src/ui/chapterShopInput";
import type {Run} from "../src/core/types";

it("accepts a single plain gameplay B, ignores typing, IME, modified keys, and dialogs",()=>{
  const b={code:"KeyB",repeat:false,isComposing:false,altKey:false,ctrlKey:false,metaKey:false,shiftKey:false,defaultPrevented:false,target:null};
  expect(chapterShopKey(b)).toBe(true);
  for(const key of ["repeat","isComposing","altKey","ctrlKey","metaKey","shiftKey","defaultPrevented"] as const)
    expect(chapterShopKey({...b,[key]:true})).toBe(false);
  expect(chapterShopKey({...b,target:{closest:()=>({})} as unknown as EventTarget})).toBe(false);
});
it("shares the live-state, pause and overlay gate for button and shortcut",()=>{
  const active={phase:"playing"} as Run;
  expect(chapterShopCanToggle(active,false,false,false,false)).toBe(true);
  expect(chapterShopCanToggle(active,false,true,true,false)).toBe(true);
  expect(chapterShopCanToggle(active,false,true,false,false)).toBe(false);
  expect(chapterShopCanToggle(active,true,false,false,false)).toBe(false);
  expect(chapterShopCanToggle(active,false,false,false,true)).toBe(false);
  expect(chapterShopCanToggle(undefined,false,false,false,false)).toBe(false);
  for(const phase of ["upgrade","revive","dead","victory"] as const)
    expect(chapterShopCanToggle({...active,phase},false,false,false,false)).toBe(false);
});
