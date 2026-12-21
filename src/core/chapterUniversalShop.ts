import { FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";
import { isPrivateChapterRun } from "./chapterRules";
import { FOREST_IMPLEMENTED_WEAPONS } from "./forestCards";
import { activeUniversalWeapons, type UniversalTier } from "./forestGrowthState";
import { buy, price } from "./market";
import type { Run } from "./types";

export type ChapterWeaponQuote = Readonly<{
  runId: string; id: UniversalWeaponId; name: string;
  tier: UniversalTier; cost: number | null; affordable: boolean;
}>;

/** Show only an active, legitimately held universal; a catalogue entry alone cannot be bought. */
export function chapterWeaponQuotes(s: Run): ChapterWeaponQuote[] {
  const runId=s.recordId, j=s.journey;
  if (!runId || !j || !isPrivateChapterRun(s)) return [];
  return activeUniversalWeapons(s).flatMap(({id,tier})=>{
    const spec=FOREST_WEAPONS[id];
    if (!FOREST_IMPLEMENTED_WEAPONS.has(id) || s.player.upgrades[spec.card]!==1 || ![1,2,3].includes(tier)) return [];
    const cost=price(s,id);
    return [{runId,id,name:spec.name,tier,cost:Number.isFinite(cost)?cost:null,
      affordable:s.phase==="playing"&&Number.isFinite(cost)&&j.gold>=cost}];
  });
}

/** A quote is for one real tier, in one run. The existing Market owns pricing and debit. */
export function buyChapterWeapon(s: Run, quote: ChapterWeaponQuote): boolean {
  if (s.recordId!==quote.runId || s.phase!=="playing" || quote.cost===null) return false;
  const current=chapterWeaponQuotes(s).find(x=>x.id===quote.id);
  return !!current&&current.tier===quote.tier&&current.cost===quote.cost&&current.affordable&&buy(s,quote.id);
}

/** Only accidental rapid repeats of the same weapon are ignored. No persisted/game clock. */
export function chapterWeaponClickGuard() {
  const windowMs=420;
  const used=new WeakMap<Run,Map<UniversalWeaponId,number>>();
  return (s:Run,quote:ChapterWeaponQuote,now:number):boolean=>{
    if(!Number.isFinite(now)||now<0)return false;
    const map=used.get(s),last=map?.get(quote.id);
    if(last!==undefined&&now-last<windowMs)return false;
    if(!buyChapterWeapon(s,quote))return false;
    if(map)map.set(quote.id,now);
    else used.set(s,new Map([[quote.id,now]]));
    return true;
  };
}
