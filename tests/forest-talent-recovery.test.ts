import {it,expect} from "vitest";
import {blank,branches,cost,migrateTree,paths,talents,train,validProgress,validRanks} from "../src/core/campaign";
it("tree is exact 27/79/6210, shortest independent reroll route 480",()=>{
 const p=blank();p.dust=9999;
 expect(Object.keys(talents)).toHaveLength(27);
 expect(Object.values(talents).reduce((n,t)=>n+t[1],0)).toBe(79);
 for(const lane of branches)for(const key of lane)for(let i=0;i<talents[key][1];i++)expect(train(p,key)).toBe(true);
 expect(p.spent).toBe(6210);expect(p.ranks.arsenalSlots).toBe(1);
 const other=blank();other.dust=480;
 for(const k of [...paths.远征.trunk,...paths.远征.right])expect(train(other,k)).toBe(true);
 expect(other.ranks.rewrite).toBe(1);expect(other.dust).toBe(0);
},25000);
it("one-time old v2 full refund preserves stamps and existing run rank validation",()=>{
 const p=blank();p.treeVersion=2;p.dust=15;p.spent=75;p.ranks={affinity:2,ritual:1};
 p.stars.forest=3;p.claimed=["record1"];const frozen=structuredClone(p.ranks);
 expect(validProgress(p)).toBe(true);migrateTree(p);
 expect(p.dust).toBe(90);expect(p.spent).toBe(0);expect(p.treeVersion).toBe(3);
 expect(train(p,"power")).toBe(true);migrateTree(p);expect(p.dust).toBe(60);expect(p.ranks.power).toBe(1);
 expect(p.stars.forest).toBe(3);expect(p.claimed).toEqual(["record1"]);expect(validRanks(frozen)).toBe(true);
 expect(validProgress({...p,ranks:{affinity:1}})).toBe(false);
});
