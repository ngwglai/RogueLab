import {describe,test,expect} from "vitest";
import {decode,encode,edition,reconcile,endlessScore} from "../src/toy/codec";
import {toyAudioPath} from "../src/toy/fingerprint";
describe("Toy独立适配",()=>{
 test("fresh local/cloud, independent branches, divergent edits, unchanged, remote deletion",()=>{
   expect(reconcile(undefined,"a",null)).toBe("pull");expect(reconcile("a",undefined,null)).toBe("push");expect(reconcile("b","a","a")).toBe("push");
   expect(reconcile("a","b","a")).toBe("pull");expect(reconcile("c","b","a")).toBe("conflict");expect(reconcile("a","b",null)).toBe("conflict");
   expect(reconcile("a","a","z")).toBe("equal");expect(reconcile("a",undefined,"a")).toBe("conflict");
 });
 test("compressed & uncompressed roundtrip, wrong checksum, version and payload fail closed",async()=>{
   for(const d of [[],Array(380).fill("小小的星夜星光")]){const body={format:1 as const,edition,records:{test:"q"},discoveries:d};
     const a=await encode(body);expect((await decode(a.wire)).body).toEqual(body);
     await expect(decode(JSON.stringify({...JSON.parse(a.wire),id:"0".repeat(64)}))).rejects.toThrow();
   }
   await expect(decode((await encode({format:1,edition:"future",records:{},discoveries:[]})).wire)).rejects.toThrow();
   await expect(decode("not JSON")).rejects.toThrow();
 });
 test("wave dominates kills, never fails official signed 24 bit constraint",()=>{
   expect(endlessScore(20,2300)).toBe(202300);expect(endlessScore(7,99999)).toBeLessThan(endlessScore(8,0)!);
   expect(endlessScore(-1,0)).toBeUndefined();expect(endlessScore(1,NaN)).toBeUndefined();expect(endlessScore(2000,88888)).toBe(16777215);
 });
 test("only two known logical audio roots use stable per-content physical name",()=>{
   const b=btoa("0123456789abcdef");expect(toyAudioPath("ost/1.mp3",b)).toBe("ost/1.3031323334353637.mp3");
   expect(toyAudioPath("sfx/boss/hello.wav",b)).toBe("sfx/boss/hello.3031323334353637.wav");
   expect(toyAudioPath("assets/test.webp",b)).toBe("assets/test.webp");
 });
});
