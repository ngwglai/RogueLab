import {expect,it} from "vitest";
import {createCavernQaRun} from "../src/core/cavernWorld";
import {World} from "../src/core/world";
import {newWave} from "../src/core/waves";
import {validateRun} from "../src/services/storage";
function start(){
 const s=createCavernQaRun(123);s.wave=newWave(14,0);s.time=s.wave.duration-.01;s.bossIndex=2;
 const w=new World(s);w.step(.03,{x:0,y:0,aim:{x:2100,y:1800}});
 return {s,w,a:s.enemies.find(e=>e.kind==="narlie")!,b:s.enemies.find(e=>e.kind==="noya")!};
}
it("spawns two reciprocal bodies on real 15th wave; no completion until both die",()=>{
 const {s,w,a,b}=start();expect(a.cavernTwin?.partner).toBe(b.id);
 expect(b.cavernTwin?.partner).toBe(a.id);
 expect(validateRun(structuredClone(s), "cavern").enemies.filter(e=>e.bossOrdinal===3)).toHaveLength(2);
 a.hp=0;w.settleDeaths();expect(s.stats.bosses).toBe(0);
 w.step(.033,{x:0,y:0,aim:{x:2000,y:1800}});
 expect(b.cavernTwin?.phase).toBe("solo");
 b.hp=0;w.settleDeaths();expect(s.stats.bosses).toBe(1);
});
it("simultaneous twin defeat pays exactly one boss encounter",()=>{
 const {s,w,a,b}=start();a.hp=b.hp=0;w.settleDeaths();expect(s.stats.bosses).toBe(1);
 w.settleDeaths();expect(s.stats.bosses).toBe(1);
});

it("solo Noya conjures a dedicated spear zone with no immediate hit and a real late line hit",()=>{
 const {s,w,a,b}=start();a.hp=0;w.settleDeaths();
 const p=s.player;
 b.x=p.x-145;b.y=p.y;
 b.cavernTwin!.index=2;b.cavernTwin!.cool=0;
 w.step(.016,{x:0,y:0,aim:{x:2000,y:1800}});
 expect(b.cavernTwin?.tell?.kind).toBe("phantom");
 b.cavernTwin!.tell!.seconds=0;
 w.step(.016,{x:0,y:0,aim:{x:2000,y:1800}});
 const z=s.zones.find(z=>z.kind==="cavernPhantomSpear")!;
 expect(z.delay).toBeGreaterThan(0);
 expect(z.shape?.owner).toBe(b.id);
 s.enemies=s.enemies.filter(e=>e.id===b.id);s.bullets=[];
 s.player.x=z.x;s.player.y=z.y;s.player.invincible=0;
 const hp=s.player.hp;
 w.projectiles(.2);expect(s.player.hp).toBe(hp);
 w.projectiles(.5);w.projectiles(.01);expect(s.player.hp).toBeLessThan(hp);
});
