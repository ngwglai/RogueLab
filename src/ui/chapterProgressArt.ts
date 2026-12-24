import {icon05} from "./icons05";
import {completeChapterEdition} from "../core/chapterEdition";
import {chapterRelicArt} from "./chapterArtRelics";
import { FOREST_CARDS, FOREST_WEAPONS, type UniversalWeaponId } from "../data/cards/starlight";
import { talents } from "../core/campaign";
import atlasUrl from "./chapterProgressMotifs.webp";

// Original vector engravings: uniform 64px plate, two stroke weights, deliberately
// different silhouettes. The object named by an icon is legible without its colour.
const engravings = {
  boot: '<path d="M16 9h21l-3 23 17 7c5 2 7 8 6 13H9V40l7-7Z"/><path d="M10 47h46M17 18h19m-18 7h17m-18 7 13 3M22 42h18m-2-8 4 8"/>',
  shears: '<path d="M27 31 15 8c11 0 20 11 24 21L51 9c2 12-3 22-14 28M28 31l-6 9m15-3 5 5"/><ellipse cx="19" cy="47" rx="9" ry="7" transform="rotate(-29 19 47)"/><ellipse cx="45" cy="47" rx="9" ry="7" transform="rotate(29 45 47)"/><circle cx="32" cy="33" r="3"/>',
  crack: '<path d="m8 21 12-11 28 3 8 13-9 25-28 3-9-13Z"/><path d="m37 14-9 10 7 5-13 9 5 14m8-23 11 4 9-7M19 16l-6 7m32 18-3 5"/>',
  chain: '<path d="M26 21 35 12a11 11 0 0 1 16 16l-8 8a11 11 0 0 1-14 1M37 42l-8 9a11 11 0 0 1-16-16l8-8a11 11 0 0 1 14-1m-13 16 20-20"/><path d="m38 16 6-2m-28 24-2 6"/>',
  chest: '<path d="M8 25q2-13 14-15h20q12 2 14 15v22l-8 7H15l-7-7Zm0 3h48m-38-16v41m28-41v41m-20-23h12v13H26Z"/><path d="M29 35h6m-3 0v4M11 46h6m30 0h6"/>',
  skull: '<path d="M13 32c-2-12 7-22 19-22s21 10 19 22c-1 8-8 11-12 13v8H25v-8c-4-2-11-5-12-13Z"/><circle cx="24" cy="30" r="4"/><circle cx="40" cy="30" r="4"/><path d="m32 35 3 6h-6Zm-3 14h6"/>',
  music: '<path d="M26 47V17l22-6v28M26 24l22-6"/><ellipse cx="19" cy="48" rx="8" ry="6" transform="rotate(-19 19 48)"/><ellipse cx="41" cy="40" rx="8" ry="6" transform="rotate(-19 41 40)"/><path d="M9 26q4-6 9 0m-7-8 5-3"/>',
  clock: '<circle cx="32" cy="32" r="21"/><path d="M32 17v15l9 6m-9-27v4m21 17h-4m-17 21v-4m-21-17h4M25 7h14"/>',
  satellite: '<path d="m29 25 8 8-7 8-8-8Zm10 10 6-6 12 11-7 7ZM21 29l-6 6L5 24l7-7Zm7-7 4-13 13 13-15 3m12-13 5-5"/><path d="m8 21 10 11m28 1 9 9M25 47l3 7m4-9 6 5"/>',
  bolt: '<path d="M33 5 14 36h15l-4 23 26-33H36l5-21Z"/><path d="m35 13-12 19h13l-4 12M7 22l5 4m39 18 6 2"/>',
  curtain: '<path d="M8 12h48M13 52h38M13 13c6 18 5 25 0 38m11-38c2 17 3 28 0 38m16-38c-2 17-3 28 0 38m11-38c-6 18-5 25 0 38"/><path d="M32 15v34M8 30h48m-8-6 8 6-8 6"/>',
  staff: '<path d="m13 54 24-26m-3-6 2-12 12-3 9 9-3 12-12 2Zm3 0 10-9 6 6-9 8m1-30 1 5m-26 5 7 4m19 26 5-3"/>',
  ring: '<ellipse cx="32" cy="32" rx="24" ry="12" transform="rotate(-35 32 32)"/><path d="m32 22 4 7 7 3-7 3-4 7-4-7-7-3 7-3Z"/><circle cx="13" cy="44" r="4"/><circle cx="51" cy="19" r="4"/>',
  dice: '<path d="m32 7 20 12v24L32 55 12 43V19Zm0 24 20-12M32 31 12 19m20 12v24"/><circle cx="32" cy="17" r="2"/><circle cx="23" cy="35" r="2"/><circle cx="42" cy="36" r="2"/><circle cx="39" cy="43" r="2"/>',
  hourbreak: '<path d="M12 9h37M12 55h37M16 10c0 10 4 15 12 20m-2 6c-6 5-10 11-10 18m29-44c0 8-4 13-8 16m-2 12c6 4 10 9 10 16M13 37h16l-4-7 14 1-5-7 19 1"/><path d="m23 47 6-5m9 5-2-4"/>',
  wing: '<path d="M12 50c12-4 15-20 17-30C40 17 45 10 52 6c-1 12-4 19-8 23l9-4c-3 9-10 16-17 18l10-2c-5 10-17 16-28 16Z"/><path d="M23 47c9-7 15-18 20-30m-13 22 11-6"/>',
  door: '<path d="M12 53V11h35v42M19 53V17l18 4v32Zm23-24h13m-5-5 5 5-5 5M7 53h48"/><circle cx="30" cy="37" r="1.8"/>',
  rack: '<path d="M10 54V13h44v41m-44-28h44m-44 19h44M7 54h50M22 11v35m20-35v35"/><path d="m16 37 6-7 5 7m10-17 5-6 5 6"/>',
  thorn: '<path d="m12 51 39-38M21 43l-6-16 14 7m6-5-3-16 11 8m-6 8 16 3-12 6m-15 1 12 10-16-3"/><path d="m13 49-1 7m5-8 6 7M48 16l7-2"/>',
  scale: '<path d="M31 9v44m-12 2h24M11 20h42m-38 0-7 18h14Zm34 0-7 18h14ZM8 40c4 7 10 7 14 0m20 0c4 7 10 7 14 0"/><path d="m28 15 3-4 3 4"/>',
  arrow: '<path d="M11 48 46 13m-9-1 11-1v11M11 48l2-11 8 2 2 8Z"/><path d="M17 14c23-5 38 10 33 33M17 14l33 33M19 17c5 8 6 19 2 25"/>',
  star: '<path d="m32 7 5 17 16 7-16 5-5 20-6-20-15-5 15-7Z"/><path d="M32 7v49M11 31h42m-34-14 4 4m18 20 4 4m0-28-4 4M23 41l-4 4"/>',
  ram: '<path d="M42 14c11 0 12 13 7 20-5 7-14 11-21 13l-9 9 2-11-10-1 12-6c-1-8 3-16 10-18"/><path d="M35 26c-6-3-4-11 2-13 8-3 12 7 7 12-3 3-8 4-11 2l-4 7 8-1m-16 8 7-2"/>',
  prism: '<path d="m32 8 18 21-10 23H24L14 29Z"/><path d="M32 8 26 29l6 23 7-23Zm-18 0 6 8M5 19l9 3m36-6 6-7m-3 16 7-2M14 29h36"/>',
  moon: '<path d="M45 45c-15 8-33-2-34-19-1-8 4-14 10-18-3 11 0 17 5 22 6 5 16 6 25 0-1 7-3 11-6 15Z"/><path d="m43 10 1 5 5 1-5 2-1 5-2-5-5-2 5-1Zm-21 32c6 4 10 4 16 3"/>',
  sun: '<circle cx="32" cy="31" r="14"/><path d="M32 6v7m0 36v8M7 31h7m36 0h7M14 13l5 5m25 25 6 6m-36 0 6-6m24-25 6-5M25 30c1-4 4-7 8-7"/>',
  feather: '<path d="M12 51c4-6 9-12 15-21m-7 14c-3-10 1-16 7-21 8-7 14-10 25-12-1 12-6 24-13 30-5 5-12 7-19 3Z"/><path d="M20 44c8-7 17-16 26-26m-21 21 14-3m-5-7 13-4m-18 8 3-12"/>',
  shield: '<path d="M32 8c5 5 12 6 19 6v16c0 9-6 16-19 25-13-9-19-16-19-25V14c7 0 14-1 19-6Z"/><path d="M32 15v31m-10-19h20M19 17v13c0 5 4 11 8 14m18-27v13c0 5-4 11-8 14"/>',
  flying: '<path d="M30 40c-9-3-20-6-24-23 8 2 14 6 21 11l5 4 5-4c7-5 13-9 21-11-4 17-15 20-24 23l-2 9Z"/><path d="m26 32-13-6m26 6 12-6m-31 9 8 1m16-1-8 1m-4-19v6"/>',
  hourglass: '<path d="M17 9h30m-30 46h30M20 10v5c0 8 5 12 12 17-7 5-12 10-12 17v5m24-44v5c0 8-5 12-12 17 7 5 12 10 12 17v5"/><path d="M24 18h16m-14 31 6-6 6 6Zm6-23v8m-17 12-4 3m36-3 4 3"/>',
  anvil: '<path d="M7 22h26l9-5 16 2c-4 9-11 14-22 16l-2 8 8 7v4H17v-4l8-7v-8H13Z"/><path d="M14 25h20l10-5m-15 17-2 8m-7 5h18m4-42 5 5m5-7v7"/>',
  hammer: '<path d="M12 22l8-12 27 13-6 12-9-4-13 22-7-4 13-22Z"/><path d="m18 14 22 11-4 9m-8-3 5 2m-15 8 5 3M48 11l5-4m-1 12 7-1"/>',
  blade: '<path d="m13 51 10-10m-4-10 14 14m-10-7L41 12l12-3-3 13-25 19Z"/><path d="M43 19 27 35m-14 5 10 10m-10 1-4 4m31-10 10-10"/>',
  quiver: '<path d="m17 34 11-16 22 16-14 19Z"/><path d="m27 21 7-15m1 19 11-12m-6 15 13-7m-23 9 13 10m-22-5 13 9m12-31 1 6 6-1"/>',
  coin: '<ellipse cx="30" cy="18" rx="17" ry="7"/><path d="M13 18v21c0 4 7 7 17 7s17-3 17-7V18M13 26c0 4 7 7 17 7s17-3 17-7M13 33c0 4 7 7 17 7s17-3 17-7m0 7 7 3v6l-10 5h-7l-8-5"/><path d="m27 16 4-3 4 3-4 3Z"/>',
  crown: '<path d="m11 19 13 8 8-16 8 16 13-8-6 24H17Z"/><path d="M18 47h28m-22-9 8-7 8 7m-5 0-3 2-3-2M30 10l2-5 2 5"/>',
  bottle: '<path d="M25 10h14v9l-3 3v9c8 5 10 9 10 14 0 7-6 11-14 11s-14-4-14-11c0-5 2-9 10-14v-9l-3-3Z"/><path d="M20 41c8-5 16 6 24 1M27 15h10m-5 19 4 4m-12 8 1 3"/>',
  book: '<path d="M8 19c8-1 17 1 24 8 7-7 16-9 24-8v30c-8-1-17 1-24 6-7-5-16-7-24-6Zm24 8v28"/><path d="M12 25c7 0 12 2 16 5m-16 1c7 0 12 2 16 5m-16 1c5 0 8 1 12 3m18-5 4-8 4 8-4 7Z"/>',
  heart: '<path d="M32 51C26 45 9 36 10 25c1-10 13-15 22-5 9-10 21-5 22 5 1 11-16 20-22 26Z"/><path d="M15 31h8l5-7 6 13 4-7h10m-30 7c4 4 8 7 14 12"/>',
  eye: '<path d="M7 31c7-12 15-16 25-16s18 4 25 16c-7 12-15 17-25 17S14 43 7 31Z"/><circle cx="32" cy="31" r="10"/><path d="m32 25 4 6-4 6-4-6Zm-16-9-4-5m36 5 4-5m-20 4V8"/>',
  comet: '<path d="M41 13c8 0 14 6 14 13s-6 14-14 14-14-6-14-14 6-13 14-13Z"/><path d="M30 17C20 19 12 29 7 43c7-4 12-5 19-6-6 5-8 11-8 17 7-6 10-8 19-12m0-22c7-3 14 2 12 8m-34-8 4 2"/>',
  lantern: '<path d="M25 16c2-8 12-8 14 0m-18 0h22l6 30-17 8-17-8Zm7 6-3 21 7 5 7-5-3-21Zm-13 24h34"/><path d="M32 29c3 5 4 8 0 12-4-4-3-7 0-12Z"/>',
  compass: '<circle cx="32" cy="32" r="21"/><path d="m42 21-6 15-14 7 6-15Zm-20 22 14-7-8-8Zm10-35v8m0 32v8M8 32h8m32 0h8"/>',
  knot: '<path d="M29 16c-8-6-19-1-20 8-2 9 8 18 22 22 14-4 24-13 22-22-1-9-12-14-20-8l-4 3m10-1-8 14-10-9m5 23 8 10 7-10"/><circle cx="31" cy="32" r="3"/>',
  magnet: '<path d="M17 14h10v21a5 5 0 0 0 10 0V14h10v21a15 15 0 0 1-30 0Zm0 10h10m10 0h10"/><path d="m11 9 4-4m34 4 4-4M10 30l4-2m37 2 4 2"/>',
  veil: '<path d="M10 17c12-5 17-4 22 0 5-4 10-5 22 0v15c0 11-10 18-22 23-12-5-22-12-22-23Z"/><path d="M15 28c7-2 11-1 14 5-5 3-9 3-14-5Zm34 0c-7-2-11-1-14 5 5 3 9 3 14-5ZM27 44h10"/>',
  leaf: '<path d="M8 46H53M31 46c-14-3-19-11-18-21 8-1 15 2 18 13 0-15 6-24 19-27 2 15-4 25-19 29v15"/><path d="m17 30 12 12m5-4 10-17m-11 15 9-2m3 15 7 5"/>',
  tower: '<path d="M16 48h32l-3-19 4-6V12h-7v7h-7v-7h-6v7h-7v-7h-7v11l4 6Zm-3 0h38v6H13Zm8-18h22m-16 8h10m-5-4v12"/><path d="m25 24 3 2m8-2 3 2"/>',
  mirror: '<path d="M31 10c11 0 18 8 18 19s-7 19-18 19-18-8-18-19 7-19 18-19Zm0 38v8m-7 1h14"/><path d="M31 15c8 0 13 6 13 14s-5 14-13 14-13-6-13-14 5-14 13-14Zm-6 11 7-7m-4 14 10-10"/>',
  ribbon: '<path d="M32 12c4 0 14 4 16 16s-3 20-16 25c-13-5-18-13-16-25 2-12 12-16 16-16Z"/><path d="M19 41 8 54l11-1 2 7 12-15m12-4 11 13-11-1-2 7-12-15m0-30-5 9 5 8 6-8Z"/>',
  web: '<path d="m10 14 19-6 20 7 6 20-14 20-20-2L9 35Zm19-6 4 25 22 2m-6-20L33 33l8 22m-20-2 12-20L10 14m-1 21 24-2m-16-16 13-4 15 6 3 14-10 16-13-2-10-12Z"/>',
  hand: '<path d="M21 29V15a4 4 0 0 1 8 0v12l2-16a4 4 0 0 1 8 1l-1 16 4-12a4 4 0 0 1 7 2l-5 18c3-4 10-3 8 2-2 8-13 12-20 16-9-2-16-9-19-17l-4-9a5 5 0 0 1 8-4Z"/><path d="M24 34c5 0 8 3 9 7m3-11 3 4"/>',
} as const;
type Sigil=keyof typeof engravings;
const talentGlyphs:Readonly<Record<string,Sigil>>={
  capital:"coin",bounty:"arrow",interest:"hourglass",trophy:"crown",discount:"anvil",fortune:"compass",study:"book",
  draw:"quiver",magnet:"magnet",rewrite:"mirror",power:"blade",rapid:"comet",smith:"hammer",arsenal:"tower",salvage:"knot",
  omen:"moon",crit:"eye",speed:"feather",haste:"sun",precision:"prism",renew:"leaf",body:"heart",shield:"veil",aegis:"shield",
  breath:"bottle",rescue:"lantern",arsenalSlots:"ribbon",
};
const cardGlyphs:Readonly<Record<string,Sigil>>={
  haste:"hourglass",vitality:"heart",speed:"feather",critical:"eye",regen:"leaf",pickup:"magnet",aspect_power:"prism",
  power:"sun",attack_radius:"compass",weapon_frequency:"comet",reduction:"shield",experience:"book",crit_damage:"arrow",
  boss_damage:"crown",last_stars:"star",life_harvest:"leaf",blood_hunt:"arrow",final_verdict:"crown",focus_stars:"eye",
  silver_chest:"tower",gold_chest:"coin",forbidden_book:"book",cleanse_light:"sun",star_baptism:"prism",star_cut:"ribbon",
  spell_crit:"prism",reflection:"mirror",duet:"knot",taboo_chant:"lantern",final_overture:"moon",golden_rule:"coin",
  shadowstep:"flying",time_walker:"hourglass",starfall:"comet",starlight_pull:"magnet",windfall:"coin",barrage:"quiver",
  healthy_power:"heart",controlled_prey:"web",blood_opportunity:"bottle",death_refusal:"lantern",life_overflow:"bottle",
  life_barrier:"shield",one_life:"ram",grit:"ram",wither:"leaf",lead_foot:"anvil",fragile:"prism",silence:"veil",
  erosion:"mirror",dark_light:"moon",heavy_armor:"tower",glass_cannon:"prism",annihilation:"hand",rack_expansion:"ribbon",
};
const talentPairs:Readonly<Record<string,readonly [Sigil,Sigil]>>={
  interest:["coin","clock"],fortune:["dice","compass"],draw:["staff","bolt"],haste:["hourglass","bolt"],
  precision:["eye","blade"],arsenal:["rack","hammer"],salvage:["anvil","coin"],
  shield:["shield","clock"],arsenalSlots:["rack","ribbon"],breath:["anvil","heart"],
};
const weaponGlyphs:Record<UniversalWeaponId,readonly [Sigil,Sigil]> = {
  orbGuard:["ring","shield"],orbitalSatellite:["satellite","bolt"],swordArray:["blade","quiver"],
  meteorRain:["comet","star"],smite:["bolt","crown"],skyCurtain:["curtain","sun"],
  ironHammer:["hammer","prism"],windTome:["book","wing"],
};
// Deliberate semantic pairs, never seeded fallback or rarity-based colour-only replacements.
const pairs:Readonly<Record<string,readonly [Sigil,Sigil]>>={
  vitality:["leaf","heart"],boss_damage:["crown","crack"],last_stars:["star","blade"],life_harvest:["shears","heart"],
  blood_hunt:["quiver","bottle"],final_verdict:["scale","blade"],focus_stars:["eye","star"],
  silver_chest:["chest","moon"],gold_chest:["chest","sun"],forbidden_book:["book","skull"],cleanse_light:["sun","shield"],
  star_baptism:["star","bottle"],star_cut:["shears","ring"],duet:["music","mirror"],triple_beat:["music","clock"],
  close_combat:["blade","hand"],barrage:["quiver","bolt"],mana_return:["bottle","clock"],echo_q:["music","ring"],
  extreme_focus:["eye","hourglass"],final_overture:["music","moon"],taboo_chant:["music","skull"],critical_ripple:["ring","eye"],
  life_overflow:["shield","bottle"],grit:["ram","heart"],low_hp_fury:["heart","bolt"],shadowstep:["boot","veil"],
  perfect_dodge:["boot","shield"],star_dash:["wing","star"],time_walker:["boot","hourglass"],golden_rule:["coin","scale"],
  lucky_forge:["anvil","dice"],fate_favor:["dice","star"],starfall:["comet","hammer"],annihilation:["hand","eye"],
  starlight_pull:["magnet","star"],spell_crit:["staff","eye"],ultimate_hunter:["quiver","crown"],
  unhurt:["shield","clock"],boss_dominion:["crown","tower"],blood_opportunity:["bottle","heart"],life_barrier:["shield","heart"],
  immortal:["tower","shield"],soul_return:["lantern","heart"],death_refusal:["skull","door"],midas:["hand","coin"],
  lucky_merchant:["scale","dice"],collector:["rack","ribbon"],rack_expansion:["rack","wing"],
  time_stop:["hourbreak","clock"],repulsion:["ring","hand"],reflection:["mirror","bolt"],
  delayed_gratification:["hourglass","ribbon"],fate_exchange:["scale","coin"],glass_cannon:["crack","comet"],
  heavy_armor:["tower","boot"],one_life:["shield","skull"],storm_freq:["bolt","wing"],bully:["ram","prism"],elite_hunter:["arrow","crown"],
  healthy_power:["heart","sun"],steady_fight:["tower","clock"],lone_army:["blade","rack"],after_battle_rest:["bottle","moon"],
  light_kit:["wing","boot"],hard_shield:["shield","hammer"],emergency_exit:["door","boot"],after_e:["heart","feather"],
  dodge_response:["boot","bolt"],windfall:["coin","comet"],loot_bonus:["chest","crown"],dual_arms:["arrow","mirror"],
  fully_armed:["rack","blade"],controlled_prey:["web","eye"],healthy_regen:["heart","leaf"],strong_body:["heart","ram"],
  debuff_resistance:["chain","shield"],talisman:["ribbon","lantern"],long_dash:["boot","wing"],
  economy_wave:["coin","ring"],distant_pickup:["magnet","boot"],silver_lining:["coin","thorn"],
  wither:["thorn","leaf"],lead_foot:["boot","anvil"],fragile:["crack","shield"],silence:["chain","music"],
  dim_light:["veil","sun"],barren:["crack","leaf"],perplexity:["compass","dice"],erosion:["moon","crack"],
};
const masteryPart:Readonly<Record<string,Sigil>>={power:"prism",frequency:"comet",speed:"boot",radius:"ring",haste:"hourglass"};
const tiles:Readonly<Record<string,readonly [number,number]>>={
  speed:[0,0],reflection:[1,0],gold_chest:[2,0],universal_sword_array:[0,1],haste:[1,1],life_barrier:[2,1],
};
const hash=(key:string)=>Array.from(key).reduce((h,x)=>(Math.imul(h,31)+x.charCodeAt(0))>>>0,5381);
type ArtKind="card"|"talent"|"weapon"|"forge";
export type ProgressionArt=Readonly<{
  id:string;label:string;family:string;silhouette:Sigil;accent?:Sigil;svg:string;
  atlas?:Readonly<{url:string;tile:readonly [number,number]}>;mapped:boolean;
}>;
export function progressionArt(input:string,kind:ArtKind="card"):ProgressionArt{
  const isWeapon=Object.hasOwn(FOREST_WEAPONS,input);
  const id=isWeapon&&kind==="weapon"?FOREST_WEAPONS[input as UniversalWeaponId].card:input;
  const card=kind==="talent"?undefined:FOREST_CARDS.get(id);
  const mastery=/^mastery_(warrior|mage)(?:_(power|frequency|speed|radius|haste))?$/.exec(id);
  const registry=kind==="talent"?talentGlyphs:cardGlyphs;
  const configured=Object.hasOwn(registry,id)?registry[id]:undefined;
  const pair=card?.universal?weaponGlyphs[card.universal]:
    mastery?([mastery[1]==="warrior"?"blade":"staff",mastery[2]?masteryPart[mastery[2]]:mastery[1]==="warrior"?"wing":"door"] as const):
    kind==="talent"?(Object.hasOwn(talentPairs,id)?talentPairs[id]:undefined):
    !Object.hasOwn(pairs,id)?undefined:pairs[id];
  const subject=pair?.[0]??configured??"ribbon", accent=pair?.[1];
  const family=kind==="talent"?"talent":card?.universal?"weapon":card?.category??"utility";
  const tile=kind==="talent"||!Object.hasOwn(tiles,id)?undefined:tiles[id];
  const deco=family==="negative"?'<path d="M7 22 3 15l9 2m42 21 6 4-3 8" stroke-dasharray="2 2"/>':
    family.startsWith("mastery")?'<path d="M7 18 20 5m-5 0h5v5m22 44 10-7 5 4" />':"";
  const paths=engravings[subject];
  const main=accent?'<g transform="translate(-1 0) scale(.87)">'+paths+"</g>":paths;
  const seal=accent?'<circle cx="49" cy="48" r="13" fill="#182238" stroke-width="1.25"/><g transform="translate(34 33) scale(.46)" stroke-width="3">'+engravings[accent]+"</g>":"";
  const illustration=completeChapterEdition()?icon05(kind==="talent"?"talent:"+id:id):undefined;
  const svg=illustration??chapterRelicArt(kind==="talent"?"talent:"+id:id)??'<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><g stroke-width="4.3" opacity=".20">'+main+'</g><g stroke-width="2.05">'+main+'</g><g stroke-width="1.45">'+deco+seal+'</g></g></svg>';
  const label=card?.name??(kind==="talent"&&Object.hasOwn(talents,id)?talents[id as keyof typeof talents][0]:input);
  return {id,label,family,silhouette:subject,accent,svg,
    atlas:tile&&!illustration?{url:atlasUrl,tile}:undefined,mapped:!!(illustration||pair||configured)};
}
export function glyph(key:string,kind:"card"|"talent"="card"){return progressionArt(key,kind).svg;}
/** Few static paths, generated only once per real card draw—not every paint. */
export function etching(key:string,negative:boolean){
  const h=hash(key);
  const stones=Array.from({length:5},(_,i)=>{
    const x=13+((h>>>(i*5))%74), y=9+(((h+i*11)>>>(i*2))%50), r=i===2?2.5:1.2;
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
  }).join("");
  const paths=negative
    ?'M2 57c21-1 19-28 40-35m-18 20-8-3 4 8m13-15-7-2 3 7M98 57C76 59 83 31 65 21m12 22 5-11-8 3'
    :'M4 46C19 11 75 4 97 25S53 63 9 42m3 15C36 61 84 46 86 16M7 28h8m-4-4v8m77 14h10m-5-5v10';
  return '<svg class="cp-etch" aria-hidden="true" viewBox="0 0 100 68" xmlns="http://www.w3.org/2000/svg"><path d="'+paths+'" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="3 2"/><g fill="currentColor">'+stones+'</g></svg>';
}
