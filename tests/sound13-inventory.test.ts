import {expect,test} from "vitest";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import manifest from "../docs/audio-v1.13.1-sha256.json";
test("the V1.13.1 library has all 200 original PCM effects",()=>{
  const files=readdirSync("media/sfx").sort();
  expect(files).toEqual(Object.keys(manifest).sort());
  expect(files).toHaveLength(200);
  for(const file of files){
    const b=readFileSync("media/sfx/"+file);
    expect(createHash("sha256").update(b).digest("hex")).toBe(manifest[file as keyof typeof manifest]);
    expect(b.toString("ascii",0,4)).toBe("RIFF");
    expect(b.readUInt32LE(24)).toBe(24000);
    expect(b.readUInt16LE(34)).toBe(16);
    expect([1,2]).toContain(b.readUInt16LE(22));
    expect(b.toString("ascii",36,40)).toBe("data");
  }
});
