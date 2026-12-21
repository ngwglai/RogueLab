import {it,expect} from "vitest";
import {World} from "../src/core/world";
import {createRun} from "../src/core/create";
import {begin} from "../src/core/market";
import {FOREST_SAMPLE_RULESET} from "../src/core/rulesets";
import {receiveForgeLayers,addForestNegative} from "../src/core/forestRewards";
import {DEFAULT_PROFILE} from "../src/services/storage";
const make=(role:"ranger"|"warrior"="ranger")=>new World(begin(createRun("standard",role,4027,undefined,"ward","forest",FOREST_SAMPLE_RULESET),DEFAULT_PROFILE));
function lose(w:World,damage:number){const p=w.s.player;p.hp=400;p.shield=0;p.invincible=0;const prior=p.hp;w.hurt(damage);return prior-p.hp;}
it("sample applies the actual baseline 4%, forge 10%, and independent fragile multiplication before shield",()=>{
 const w=make();
 expect(lose(w,100)).toBeCloseTo(96,10);
 expect(receiveForgeLayers(w.s,"reduction",1)).toBe(true);
 expect(lose(w,100)).toBeCloseTo(86,10);
 expect(addForestNegative(w.s,"fragile")).toBe(true);
 expect(lose(w,100)).toBeCloseTo(98.9,10);
 const p=w.s.player;p.hp=400;p.shield=50;p.invincible=0;
 w.hurt(100);expect(p.shield).toBe(0);expect(400-p.hp).toBeCloseTo(48.9,10);
});
it("Warrior storm and native 10% defense both survive and old mode damage is untouched",()=>{
 const w=make("warrior");
 expect(lose(w,100)).toBeCloseTo(90,10);
 expect(w.cast(2,{x:2100,y:1800})).toBe(true);
 expect(lose(w,100)).toBeCloseTo(70,10);
 const old=new World(begin(createRun("standard","ranger",4027),DEFAULT_PROFILE));
 old.s.player.invincible=0;old.hurt(100);
 expect(old.s.player.hp).toBe(10);
});
