import "./forestGrowth.css";
import {FOREST_WEAPONS,type UniversalWeaponId} from "../data/cards/starlight";
const stroke:Record<UniversalWeaponId,string>={
 orbGuard:'<ellipse cx="20" cy="20" rx="15" ry="11"/><path d="m20 7 4 6-4 6-4-6Z"/><circle cx="8" cy="26" r="4"/><circle cx="32" cy="27" r="4"/>',
 orbitalSatellite:'<path d="M20 20 35 5m-29 21 5 5 17-17-5-5ZM8 32l-3 4m20-27 7-4m-5 13 10-6"/><circle cx="20" cy="20" r="5"/>',
 swordArray:'<path d="m7 11 5-4 18 18-4 5Zm2 19 4-4 7 7-4 4M32 5l4 4-18 18-4-4M28 29l4-4 5 5-4 4"/>',
 meteorRain:'<path d="M25 6 11 20m20-7L19 24m13-4-7 10m-7-7a5 5 0 1 0 4 8m-10-8a4 4 0 1 0 0 8m19-3a4 4 0 1 0 0 8"/>',
 smite:'<path d="M21 4 11 21h9l-1 15 12-19h-9l4-13Z"/><circle cx="20" cy="24" r="16" stroke-dasharray="3 5"/>',
 skyCurtain:'<path d="M6 9q6 7 0 22m7-24q8 7 0 26m7-28q9 11 0 30m8-32q9 11 0 34m8-29v20"/>',
 ironHammer:'<path d="M10 9l4-4 18 11-4 7-7-4-11 16-6-4 11-17Zm7-2-3 7m13-1-3 7"/>',
 windTome:'<path d="M5 9c6-3 10-2 15 2 5-4 9-5 15-2v24c-6-3-10-2-15 2-5-4-9-5-15-2Zm15 2v24M8 18c6-4 8 5 13 2s10-5 14-2M8 26c7-4 11 4 17-1"/>',
};
export function forestWeaponIcon(id:UniversalWeaponId,cls=""){
 const spec=FOREST_WEAPONS[id];
 return '<svg class="forest-weapon-icon '+cls+'" viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="'+spec.name+'" style="color:'+(spec.damageType==="attack"?"#9afbe9":"#f9b0dd")+'" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19" fill="#201d44" stroke="currentColor" stroke-opacity=".36"/><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+stroke[id]+'</g></svg>';
}
