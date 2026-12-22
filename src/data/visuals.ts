import { V04_TWIN_ART_IDS, v04TwinArtEnabled } from "../render/v04TwinPose";
import { CHAPTER_V2_BUILD_MODE } from "../core/chapterCardEdition";
import { resourceUrl } from "../services/resourceUrl";
import { EFFECT_VISUALS } from "./effects";
import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID } from "./characters";
import { CHARACTER_SHEETS } from "./characterAnimations";
import { WORLD_VISUALS } from "./worldVisuals";
/** Original generated art, independent of all collision and rule data. */
export const VISUALS: Record<string, string> = {
  ...WORLD_VISUALS,
  ...EFFECT_VISUALS,
  ...CHARACTER_SHEETS,
  "forest.player.ranger.hurt": "forest-sample-v1/characters/ranger_hurt.webp",
  "forest.player.warrior.hurt": "forest-sample-v1/characters/warrior_hurt.webp",
  "forest.player.ranger.defeat": "forest-sample-v1/characters/ranger_defeat.webp",
  "forest.player.warrior.defeat": "forest-sample-v1/characters/warrior_defeat.webp",
  "forest.portrait.ranger": "forest-sample-v1/characters/liv_portrait.webp",
  "forest.player.ranger": "forest-sample-v1/characters/liv_battle_base.webp",
  "forest.portrait.warrior": "forest-sample-v1/characters/eileen_portrait.webp",
  "forest.player.warrior": "forest-sample-v1/characters/eileen_battle_base.webp",
  "forest.player.ranger.prepare": "forest-sample-v1/characters/liv_draw.webp",
  "forest.player.ranger.release": "forest-sample-v1/characters/liv_release.webp",
  "forest.player.warrior.prepare": "forest-sample-v1/characters/eileen_windup.webp",
  "forest.player.warrior.release": "forest-sample-v1/characters/eileen_release.webp",
  "forest.enemy.crawler": "forest-sample-v1/enemies/forest_moss_blob_battle_base.webp",
  "forest.enemy.runner": "forest-sample-v1/enemies/forest_thorn_wolf_battle_base.webp",
  "forest.enemy.warden": "forest-sample-v1/enemies/forest_treant_battle_base.webp",
  "forest.enemy.wolfKing": "forest-sample-v1/enemies/forest_wolf_king_battle_base.webp",
  "forest.enemy.witch": "forest-sample-v1/enemies/forest_tina_battle_base.webp",
  "forest.enemy.flora": "forest-sample-v1/enemies/forest_flora_battle_base.webp",
  "player.warrior": "forest-sample-v1/characters/eileen_battle_base.webp",
  "portrait.warrior": "forest-sample-v1/characters/eileen_portrait.webp",
  "enemy.wolfKing": "forest-sample-v1/enemies/forest_wolf_king_battle_base.webp",
  "enemy.flora": "forest-sample-v1/enemies/forest_flora_battle_base.webp",
  "avatar.warrior": "forest-sample-v1/characters/eileen_avatar.webp",
  "portrait.ranger": "v1.6/characters/ranger/portrait.webp",
  "player.ranger": "v1.6/characters/ranger/fallback.webp",
  "avatar.ranger": "v1.6/characters/ranger/avatar.webp",
  "enemy.crawler": "enemies/crawler.webp",
  "portrait.knight": "v1.6/characters/knight/portrait.webp",
  "player.knight": "v1.6/characters/knight/fallback.webp",
  "avatar.knight": "v1.6/characters/knight/avatar.webp",
  "portrait.mage": "v1.6/characters/mage/portrait.webp",
  "player.mage": "v1.6/characters/mage/fallback.webp",
  "avatar.mage": "v1.6/characters/mage/avatar.webp",
  "enemy.runner": "enemies/runner.webp",
  "enemy.archer": "enemies/archer.webp",
  "enemy.seer": "enemies/seer.webp",
  "enemy.shaman": "enemies/shaman.webp",
  "enemy.guard": "enemies/guard.webp",
  "enemy.bomber": "enemies/bomber.webp",
  "enemy.warden": "enemies/warden.webp",
  "enemy.witch": "enemies/witch.webp",
  "enemy.titan": "enemies/titan.webp",
  "weapon.bow": "weapons/bow.webp",
  "weapon.blade": "weapons/blade.webp",
  "weapon.ember": "weapons/ember.webp",
  "weapon.orbit": "weapons/orbit.webp",
  "weapon.drone": "weapons/drone.webp",
  "skill.fire": "effects/fire.webp",
  "skill.ice": "effects/ice.webp",
  "skill.lance": "effects/lance.webp",
  "skill.ward": "effects/ward.webp",
  "skill.bloom": "effects/bloom.webp",
  "skill.storm": "effects/storm.webp",
  "card.shuffle": "cards/shuffle.webp",
  "card.treasure": "cards/treasure.webp",
  "card.negative": "cards/negative.webp",
  "card.lucky": "cards/lucky.webp",
  "ui.gem": "ui/gem.webp",
  "map.rock": "maps/rock.webp",
  "map.flower": "maps/flower.webp",
  "map.tree": "maps/tree.webp",
  "map.obelisk": "maps/obelisk.webp",
  "projectile.bow": "effects/bow.webp",
  "projectile.ember": "effects/ember.webp",
  "projectile.drone": "effects/drone.webp",
  "projectile.enemy": "effects/enemy.webp",
  "effect.bloom": "effects/bloom.webp",
  "effect.ward": "effects/ward.webp",
  "projectile.lance": "effects/enemy.webp",
  "projectile.blade": "effects/bow.webp",
  "projectile.orbit": "effects/enemy.webp",
  "card.common": "cards/lucky.webp",
  "card.rare": "effects/ice.webp",
  "card.epic": "effects/storm.webp",
  "card.mechanism": "effects/lance.webp",
  "map.ground": "maps/grass.webp",
  "ui.world": "ui/world.webp",
};
// These are opt-in development assets, not normal-entry artTasks.
const lunaDir="experimental-roles/luna/";
export const LUNA_VISUALS: Record<string,string> = {
  ["forest.player."+FOREST_LUNA_ID]:lunaDir+"base.webp",
  ["forest.player."+FOREST_LUNA_ID+".prepare"]:lunaDir+"prepare.webp",
  ["forest.player."+FOREST_LUNA_ID+".release"]:lunaDir+"release.webp",
  ["forest.portrait."+FOREST_LUNA_ID]:lunaDir+"portrait.webp",
  ["avatar."+FOREST_LUNA_ID]:lunaDir+"avatar.webp",
  ["player."+FOREST_LUNA_ID]:lunaDir+"base.webp",
  ["portrait."+FOREST_LUNA_ID]:lunaDir+"portrait.webp",
  "skill.forest.luna.q":lunaDir+"q.svg",
  "skill.forest.luna.e":lunaDir+"e.svg",
  "skill.forest.luna.r":lunaDir+"r.svg",
};
const meiluDir="experimental-roles/meilu/";
export const MEILU_VISUALS:Record<string,string> = {
  ["forest.player."+FOREST_MEILU_ID]:meiluDir+"base.webp",
  ["forest.player."+FOREST_MEILU_ID+".prepare"]:meiluDir+"prepare.webp",
  ["forest.player."+FOREST_MEILU_ID+".release"]:meiluDir+"release.webp",
  ["forest.player."+FOREST_MEILU_ID+".bloom"]:meiluDir+"bloom.webp",
  ["forest.portrait."+FOREST_MEILU_ID]:meiluDir+"portrait.webp",
  ["player."+FOREST_MEILU_ID]:meiluDir+"base.webp",
  ["portrait."+FOREST_MEILU_ID]:meiluDir+"portrait.webp",
  ["avatar."+FOREST_MEILU_ID]:meiluDir+"avatar.webp",
  "skill.forest.meilu.q":meiluDir+"q.svg",
  "skill.forest.meilu.e":meiluDir+"e.svg",
  "skill.forest.meilu.r":meiluDir+"r.svg",
};
const feiyeDir="experimental-roles/feiye/";
export const FEIYE_VISUALS:Record<string,string> = {
  ["forest.player."+FOREST_FEIYE_ID]:feiyeDir+"base.webp",
  ["forest.player."+FOREST_FEIYE_ID+".prepare"]:feiyeDir+"prepare.webp",
  ["forest.player."+FOREST_FEIYE_ID+".release"]:feiyeDir+"release.webp",
  ["forest.portrait."+FOREST_FEIYE_ID]:feiyeDir+"portrait.webp",
  ["player."+FOREST_FEIYE_ID]:feiyeDir+"base.webp",
  ["portrait."+FOREST_FEIYE_ID]:feiyeDir+"portrait.webp",
  ["avatar."+FOREST_FEIYE_ID]:feiyeDir+"avatar.webp",
  "skill.forest.feiye.q":feiyeDir+"q.svg",
  "skill.forest.feiye.e":feiyeDir+"e.svg",
  "skill.forest.feiye.r":feiyeDir+"r.svg",
};
export const EXPERIMENTAL_VISUALS:Record<string,string>={...LUNA_VISUALS,...MEILU_VISUALS,...FEIYE_VISUALS};
export const CAVERN_QA_VISUALS: Record<string, string> = {
  ...(v04TwinArtEnabled()?{[V04_TWIN_ART_IDS[0]]:"v04-twins/narlie.webp",[V04_TWIN_ART_IDS[1]]:"v04-twins/noya.webp"}:{}),
  "cavern.enemy.noya": "cavern-qa/enemies/cavern_noya_battle_base.webp",
  "cavern.enemy.narlie": "cavern-qa/enemies/cavern_narlie_battle_base.webp",
  "cavern.enemy.crystalQueen": "cavern-qa/enemies/cavern_crystal_queen_battle_base.webp",
  "cavern.enemy.crystalQueen.kaleidoscope": "cavern-qa/enemies/cavern_crystal_queen_kaleidoscope.webp",
  "cavern.enemy.titan": "cavern-qa/enemies/cavern_titan_battle_base.webp",
  "cavern.enemy.alice": "cavern-qa/enemies/cavern_alice_battle_base.webp",
  "cavern.enemy.alice.broken": "cavern-qa/enemies/cavern_alice_broken_battle_base.webp",
};

export const GARDEN_QA_VISUALS: Record<string, string> = {
  "garden.enemy.pudding": "garden-qa/enemies/garden_pudding_battle_base.webp",
  "garden.enemy.aili": "garden-qa/enemies/garden_aili_battle_base.webp",
  "garden.enemy.nicole": "garden-qa/enemies/garden_nicole_battle_base.webp",
  "garden.enemy.mimi": "garden-qa/enemies/garden_mimi_battle_base.webp",
};

export const CASTLE_QA_VISUALS: Record<string, string> = {
  "castle.enemy.shion": "castle-boss-qa/enemies/castle_shion_battle_base.webp",
  "castle.enemy.mia": "castle-boss-qa/enemies/castle_mia_battle_base.webp",
  "castle.enemy.selena": "castle-boss-qa/enemies/castle_selena_battle_base.webp",
  "castle.enemy.selena.pursuit": "castle-boss-qa/enemies/castle_selena_pursuit.webp",
  "castle.enemy.selena.finale": "castle-boss-qa/enemies/castle_selena_finale.webp",
  "castle.enemy.eina": "castle-boss-qa/enemies/castle_eina_battle_base.webp",
};
export const preparedArt = new Map<string, string>();
export const artUrl = (id:string)=>{
  const mode = import.meta.env?.MODE;
  const chapterArt=mode==="chapter-complete"||mode==="private-qa"||mode==="chapter-audio-qa"||mode===CHAPTER_V2_BUILD_MODE;
  const path = VISUALS[id] ??
    (chapterArt ? EXPERIMENTAL_VISUALS[id] : undefined) ??
    (chapterArt || mode === "cavern-qa" ? CAVERN_QA_VISUALS[id] : undefined) ??
    (chapterArt || mode === "garden-qa" ? GARDEN_QA_VISUALS[id] : undefined) ??
    (chapterArt || mode === "castle-boss-qa" ? CASTLE_QA_VISUALS[id] : undefined);
  return preparedArt.get(id)??(path?resourceUrl("assets/"+path):undefined);
};
export function cardArt(u: {
  id: string;
  polarity: string;
  rarity: number;
  weapon?: string;
  maxStacks: number | null;
}) {
  const coreIcons: Record<string, string> = {
    crystal_fracture: "skill.ice",
    ember_cycle: "weapon.ember",
    blood_hunt: "skill.lance",
    orbit_resonance: "weapon.orbit",
    star_chain: "skill.fire",
    final_judgment: "skill.storm",
    star_focus: "weapon.bow",
    twin_resonance: "weapon.drone",
    frostfire: "skill.ice",
    glass_comet: "skill.ward",
    crit_damage: "skill.lance",
    boss_hunter: "enemy.titan",
    burning_judge: "weapon.ember",
  };
  return (
    coreIcons[u.id] ||
    (u.id === "shuffle"
      ? "card.shuffle"
      : u.polarity === "negative"
        ? "card.negative"
        : u.id.startsWith("chest_")
          ? "card.treasure"
          : u.weapon
            ? "weapon." + u.weapon
            : u.id === "reroll"
              ? "card.lucky"
              : u.maxStacks !== null
                ? "card.mechanism"
                : "card." +
                  (["common", "rare", "epic", "epic"][u.rarity] || "common"))
  );
}
