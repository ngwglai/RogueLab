import {masteryQaMode} from "./privateMasteryMode";
import {naturalMasteryRun} from "./forestMasteryPrivate";
// Private domain proposal only. Not called by the issued card window or public save dispatch.
import { FOREST_WEAPONS, universalIds, type UniversalWeaponId } from "../data/cards/starlight";
import { forestGrowth, activeUniversalWeapons, universalCapacity } from "./forestGrowthState";
import { clearUniversalInFlight } from "./forestRewards";
import { syncForestGrowth } from "./forestGrowth";
import { ownsChapterForestPool } from "./chapterRules";
import type { Run } from "./types";

const qa=()=>masteryQaMode() || import.meta.env?.DEV&&import.meta.env?.MODE==="test";
type Cut = Readonly<{kind:"weapon";id:UniversalWeaponId;card:string;layers:number;tier:number;enabled:boolean}>
 | Readonly<{kind:"rack";card:"rack_expansion";layers:number;before:number;after:number;choose:readonly UniversalWeaponId[];tiers:Readonly<Partial<Record<UniversalWeaponId,number>>>}>;
export function quotePrivateUniversalCut(s:Run,card:string):Cut|undefined {
 if(!qa()||!(naturalMasteryRun(s)||ownsChapterForestPool(s)&&s.mode==="standard")||!s.player.upgrades||s.player.hp<=0||
    (s.phase!=="upgrade"&&s.phase!=="playing"))return;
 const g=forestGrowth(s);if(!g)return;
 const layers=s.player.upgrades[card];
 if(layers!==1 || !Object.hasOwn(s.player.upgrades,card))return;
 const active=activeUniversalWeapons(s);
 const capacity=universalCapacity(s);
 if(active.length>capacity)return;
 if(card==="rack_expansion"){
   const after=capacity-1;
   return Object.freeze({kind:"rack",card,layers,before:capacity,after,choose:Object.freeze(
     active.length>after?active.map(w=>w.id):[]),tiers:Object.freeze(Object.fromEntries(active.map(w=>[w.id,w.tier])))});
 }
 const id=universalIds.find(id=>FOREST_WEAPONS[id].card===card);
 const w=id&&g.universals[id];
 if(!id||!w)return;
 return Object.freeze({kind:"weapon",id,card,layers,tier:w.tier,enabled:w.enabled});
}
/** Clone and revalidate the exact preview; any failed selection leaves the entire source unchanged. */
export function stagePrivateUniversalCut(s:Run,shown:Cut,disable?:UniversalWeaponId):Run|undefined {
 const q=quotePrivateUniversalCut(s,shown.card);
 if(!q||JSON.stringify(q)!==JSON.stringify(shown))return;
 if(q.kind==="rack"?q.choose.length>0?!disable||!q.choose.includes(disable):disable!==undefined:disable!==undefined)return;
 const next=structuredClone(s), g=forestGrowth(next)!;
 if(q.kind==="weapon"){
   clearUniversalInFlight(next,q.id);
   delete g.universals[q.id];
 }else if(disable){
   const chosen=g.universals[disable];
   if(!chosen?.enabled)return;
   chosen.enabled=false;
   clearUniversalInFlight(next,disable);
 }
 delete next.player.upgrades[q.card];
 if(activeUniversalWeapons(next).length>universalCapacity(next))return;
 return syncForestGrowth(next)?next:undefined;
}
