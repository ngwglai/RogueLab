import type { Run,Vec } from "./types";
import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";

export type WeaponEffectTag="orb"|"satellite"|"sword"|"meteor"|"smite"|"curtain"|"hammer"|"wind";
export type Strike={raw:number;id:number;kind:"attack"|"skill"};
export type WeaponEffect={weapon:UniversalWeaponId;tag:WeaponEffectTag; origin:Vec;point:Vec;direction:Vec;radius:number;wait:number;life:number;length:number;traveled:number;attack:Strike; target?:number;hits:number[];resolved:boolean;};
export type WeaponClock={left:number;angle:number;cycle:number;cycleAction?:{id:number;factor:1|2};contacts:{target:number;orb:number;left:number}[]};
export type UniversalRuntime={schema:1;clocks:Partial<Record<UniversalWeaponId,WeaponClock>>;effects:WeaponEffect[]};
const honest=(v:unknown,m=1e12)=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=m;
const integer=(v:unknown,m=1e12)=>honest(v,m)&&Number.isSafeInteger(v)&&Number(v)>0;
const point=(p:Vec)=>!!p&&honest(p.x,1e6)&&honest(p.y,1e6);
export function validUniversalRuntime(s:Run,r:UniversalRuntime){
  const g=s.journey?.growth, tags:Record<UniversalWeaponId,WeaponEffectTag>={orbGuard:"orb",orbitalSatellite:"satellite",swordArray:"sword",meteorRain:"meteor",smite:"smite",skyCurtain:"curtain",ironHammer:"hammer",windTome:"wind"};
  return !!g&&!!r&&r.schema===1&&!!r.clocks&&typeof r.clocks==="object"&&!Array.isArray(r.clocks)
    &&Object.entries(r.clocks).every(([key,c])=>{
      const id=key as UniversalWeaponId;
      return Object.hasOwn(FOREST_WEAPONS,id)&&g.universals[id]?.enabled===true&&!!c&&honest(c.left,30)&&c.left>=0&&honest(c.angle,7)&&(c.cycle===0||integer(c.cycle,s.nextId-1))
        &&(c.cycleAction===undefined||id==="orbGuard"&&c.cycle>0&&!!g.attackCards&&!!c.cycleAction&&
          typeof c.cycleAction==="object"&&!Array.isArray(c.cycleAction)&&Object.keys(c.cycleAction).length===2&&
          (c.cycleAction.id===0&&c.cycleAction.factor===1||
            integer(c.cycleAction.id,g.attackCards.lastAction)&&c.cycleAction.id>c.cycle&&
            (c.cycleAction.factor===1||c.cycleAction.factor===2&&s.player.upgrades.triple_beat===1)))
        &&Array.isArray(c.contacts)&&c.contacts.length<=240&&c.contacts.every(t=>!!t&&integer(t.target,s.nextId-1)&&[0,1,2].includes(t.orb)&&honest(t.left,1)&&t.left>=0);
    })
    &&Array.isArray(r.effects)&&r.effects.length<=100&&r.effects.every(e=>
      !!e&&Object.hasOwn(FOREST_WEAPONS,e.weapon)&&g.universals[e.weapon]?.enabled===true&&tags[e.weapon]===e.tag
      &&point(e.origin)&&point(e.point)&&point(e.direction)&&[e.radius,e.wait,e.life,e.length,e.traveled].every(n=>honest(n,10_000)&&n>=0)
      &&!!e.attack&&honest(e.attack.raw)&&e.attack.raw>0&&integer(e.attack.id,s.nextId-1)&&e.attack.kind===FOREST_WEAPONS[e.weapon].damageType
      &&(e.tag==="smite"?integer(e.target,s.nextId-1):e.target===undefined)&&typeof e.resolved==="boolean"
      &&Array.isArray(e.hits)&&e.hits.length<=1200&&new Set(e.hits).size===e.hits.length&&e.hits.every(i=>integer(i,s.nextId-1))
    );
}
