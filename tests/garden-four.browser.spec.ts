import {expect,test} from "@playwright/test";
const entries=[[5,"糖果魔女·蜜蜜","mimi"],[10,"贪食公主·布丁","pudding"],
 [15,"发条兔少女·妮可","nicole"],[20,"人偶师·爱莉","aili"]] as const;
for(const [wave,name,key] of entries)test(`garden native scene and slot: wave ${wave}`,async({page},info)=>{
 const errors:string[]=[];
 page.on("pageerror",e=>errors.push(e.message));
 const image=page.waitForResponse(r=>r.ok()&&r.url().includes("garden_"+key+"_battle_base.webp"),{timeout:65000});
 await page.goto("/garden-qa.html");
 const open=page.getByRole("button",{name:`第 ${wave} 波前`});
 await expect(open).toBeEnabled({timeout:65000});
 await image;
 await expect(page.locator("#startup")).toHaveCount(0);
 expect(await page.evaluate(()=>performance.getEntriesByName("startup-ready").length)).toBeGreaterThan(0);
 await open.click();
 await expect(page.locator("#status")).toContainText(name,{timeout:18000});
 await page.getByRole("button",{name:"保存 QA"}).click();
 await expect(page.locator("#status")).toContainText("已保存隔离档");
 await page.locator("canvas").screenshot({path:info.outputPath(`garden-${wave}.png`)});
 await page.reload();
 await page.getByRole("button",{name:"继续 QA"}).click({timeout:65000});
 await expect(page.locator("#status")).toContainText(name);
 expect(errors).toEqual([]);
});
