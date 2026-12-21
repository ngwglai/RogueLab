import {expect,test} from "@playwright/test";
test("real QA entry mounts, runs shared startup, and enables controls",async({page})=>{
 const faults:string[]=[];
 page.on("pageerror",e=>faults.push(e.message));
 page.on("console",m=>{if(m.type()==="error" && m.text().includes("远征启动失败")) faults.push(m.text());});
 await page.goto("/cavern-qa.html");
 await expect(page.getByRole("button",{name:"新建第 1 波",exact:true})).toBeEnabled({timeout:65000});
 await expect(page.locator("#startup")).toHaveCount(0);
 expect(await page.evaluate(()=>performance.getEntriesByName("startup-ready").length)).toBeGreaterThan(0);
 expect(faults).toEqual([]);
});
const cases= [
 [5,["星骸巨像"],["cavern_titan_battle_base"]],
 [10,["晶铠骑士·艾莉丝","盾"],["cavern_alice_battle_base"]],
 [15,["双生镜灵·奈莉茜","双生镜灵·诺娅"],["cavern_narlie_battle_base","cavern_noya_battle_base"]],
 [20,["水晶女王·克莉丝缇娜"],["cavern_crystal_queen_battle_base","cavern_crystal_queen_kaleidoscope"]],
] as const;
for(const [wave,names,sprites] of cases)test(`actual cavern scene wave ${wave}`,async({page},info)=>{
 const faults:string[]=[], seen=new Set<string>();
 page.on("pageerror",e=>faults.push(e.message));
 page.on("response",r=>{if(r.ok())for(const name of sprites)if(r.url().includes(name+".webp"))seen.add(name);});
 await page.goto("/cavern-qa.html");
 const start=page.getByRole("button",{name:`第 ${wave} 波前`,exact:true});
 await expect(start).toBeEnabled({timeout:65000});
 await start.click();
 const status=page.locator("#status");
 for(const name of names)await expect(status).toContainText(name);
 expect([...seen].sort()).toEqual([...sprites].sort());
 await page.getByRole("button",{name:"保存 QA",exact:true}).click();
 await expect(status).toContainText("已保存隔离档");
 await page.locator("canvas").screenshot({path:info.outputPath(`wave-${wave}.png`)});
 await page.reload();
 await page.getByRole("button",{name:"继续 QA",exact:true}).click({timeout:65000});
 await expect(status).toContainText("独立当前档");
 for(const name of names)await expect(status).toContainText(name);
 expect(faults).toEqual([]);
});
